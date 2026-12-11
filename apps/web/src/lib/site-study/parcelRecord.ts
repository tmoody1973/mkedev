import { MILWAUKEE_GIS_BASE_URL } from '@/components/map/layers/layer-config'
import type { LngLat, ParcelRecord } from './types'

const PARCEL_QUERY_URL = `${MILWAUKEE_GIS_BASE_URL}/property/parcels_mprop/MapServer/2/query`
const OUT_FIELDS =
  'TAXKEY,HOUSE_NR_LO,SDIR,STREET,STTYPE,ZONING,LOT_AREA,NR_STORIES,BLDG_AREA,YR_BUILT,NR_UNITS,CORNER_LOT,HIST_CODE,C_A_LAND,C_A_IMPRV'
const TAX_KEY_PATTERN = /^\d{10}$/

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

/** Number from a number or numeric string; null for missing or non-numeric. */
function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

/** Like toNumber, but a zero means "not recorded" for the city. */
function toPositive(v: unknown): number | null {
  const n = toNumber(v)
  return n !== null && n > 0 ? n : null
}

function toText(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
}

function toRing(v: unknown): LngLat[] | null {
  if (!Array.isArray(v)) return null
  const pts: LngLat[] = []
  for (const p of v) {
    if (!Array.isArray(p)) return null
    const lng = toNumber(p[0])
    const lat = toNumber(p[1])
    if (lng === null || lat === null) return null
    pts.push([lng, lat])
  }
  return pts.length >= 3 ? pts : null
}

/** Shoelace area in degrees squared; only used to rank rings against each other. */
function ringSize(ring: LngLat[]): number {
  let sum = 0
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  }
  return Math.abs(sum / 2)
}

function closeRing(ring: LngLat[]): LngLat[] {
  const first = ring[0]
  const last = ring[ring.length - 1]
  return first[0] === last[0] && first[1] === last[1] ? ring : [...ring, first]
}

function outerRing(geometry: unknown): LngLat[] | null {
  if (!isRecord(geometry) || !Array.isArray(geometry.coordinates)) return null
  const polygons: unknown[] =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : []
  const rings = polygons
    .map((poly) => (Array.isArray(poly) ? toRing(poly[0]) : null))
    .filter((r): r is LngLat[] => r !== null)
    .map(closeRing)
  if (rings.length === 0) return null
  return rings.reduce((best, r) => (ringSize(r) > ringSize(best) ? r : best))
}

export function parseParcelFeature(feature: unknown): ParcelRecord | null {
  if (!isRecord(feature) || !isRecord(feature.properties)) return null
  const p = feature.properties
  const outline = outerRing(feature.geometry)
  const taxKey = toText(p.TAXKEY)
  if (!outline || !taxKey) return null

  const address = [p.HOUSE_NR_LO, p.SDIR, p.STREET, p.STTYPE]
    .map(toText)
    .filter((s) => s !== '')
    .join(' ')

  return {
    taxKey,
    address,
    zoning: toText(p.ZONING),
    lotAreaSqFt: toPositive(p.LOT_AREA),
    outline,
    existing: {
      storeys: toPositive(p.NR_STORIES),
      buildingAreaSqFt: toPositive(p.BLDG_AREA),
      yearBuilt: toPositive(p.YR_BUILT),
      units: toPositive(p.NR_UNITS),
    },
    isCornerLot: toText(p.CORNER_LOT) !== '',
    hasHistoricCode: toText(p.HIST_CODE) !== '',
    assessedLand: toNumber(p.C_A_LAND),
    assessedImprovements: toNumber(p.C_A_IMPRV),
  }
}

const PARCEL_FETCH_TIMEOUT_MS = 15_000

export async function fetchParcelRecord(
  taxKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ParcelRecord | null> {
  if (!TAX_KEY_PATTERN.test(taxKey)) {
    console.warn('fetchParcelRecord: rejected malformed tax key')
    return null
  }
  const params = new URLSearchParams({
    where: `TAXKEY='${taxKey}'`,
    outFields: OUT_FIELDS,
    returnGeometry: 'true',
    outSR: '4326',
    f: 'geojson',
  })
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PARCEL_FETCH_TIMEOUT_MS)
  try {
    const res = await fetchImpl(`${PARCEL_QUERY_URL}?${params.toString()}`, { signal: controller.signal })
    if (!res.ok) {
      console.warn(`fetchParcelRecord: city service answered ${res.status}`)
      return null
    }
    const body: unknown = await res.json()
    const features = isRecord(body) && Array.isArray(body.features) ? body.features : []
    if (features.length === 0) {
      console.warn(`fetchParcelRecord: no parcel found for ${taxKey}`)
      return null
    }
    return parseParcelFeature(features[0])
  } catch (error) {
    console.warn('fetchParcelRecord: request failed', error)
    return null
  } finally {
    clearTimeout(timer)
  }
}
