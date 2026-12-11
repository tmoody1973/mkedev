import { describe, it, expect, vi } from 'vitest'
import { parseParcelFeature, fetchParcelRecord } from '../parcelRecord'

const RING = [
  [-87.9, 43.0],
  [-87.9, 43.001],
  [-87.899, 43.001],
  [-87.899, 43.0],
  [-87.9, 43.0],
]

function feature(props: Record<string, unknown> = {}, geometry: unknown = { type: 'Polygon', coordinates: [RING] }) {
  return {
    type: 'Feature',
    geometry,
    properties: {
      TAXKEY: '3920714110',
      HOUSE_NR_LO: 1234,
      SDIR: 'N',
      STREET: 'WATER',
      STTYPE: 'ST',
      ZONING: 'RM6',
      LOT_AREA: 21600,
      NR_STORIES: '2.0',
      BLDG_AREA: 64890,
      YR_BUILT: 1925,
      NR_UNITS: 12,
      CORNER_LOT: null,
      HIST_CODE: null,
      C_A_LAND: '1296000',
      C_A_IMPRV: '2000000',
      ...props,
    },
  }
}

describe('parseParcelFeature', () => {
  it('parses the real record shape', () => {
    const r = parseParcelFeature(feature())
    expect(r).toMatchObject({
      taxKey: '3920714110',
      address: '1234 N WATER ST',
      zoning: 'RM6',
      lotAreaSqFt: 21600,
      isCornerLot: false,
      hasHistoricCode: false,
      assessedLand: 1296000,
      assessedImprovements: 2000000,
      existing: { storeys: 2, buildingAreaSqFt: 64890, yearBuilt: 1925, units: 12 },
    })
    expect(r?.outline).toHaveLength(5)
    expect(r?.outline[0]).toEqual(r?.outline[4])
  })

  it('treats a zero building area as unknown', () => {
    expect(parseParcelFeature(feature({ BLDG_AREA: 0 }))?.existing.buildingAreaSqFt).toBeNull()
  })

  it('uses the largest ring of a MultiPolygon', () => {
    const small = [[-87.0, 43.0], [-87.0, 43.0001], [-86.9999, 43.0001], [-87.0, 43.0]]
    const r = parseParcelFeature(
      feature({}, { type: 'MultiPolygon', coordinates: [[small], [RING]] }),
    )
    expect(r?.outline).toEqual(RING)
  })

  it('closes an open ring', () => {
    const open = RING.slice(0, 4)
    const r = parseParcelFeature(feature({}, { type: 'Polygon', coordinates: [open] }))
    expect(r?.outline).toHaveLength(5)
    expect(r?.outline[4]).toEqual(r?.outline[0])
  })

  it('returns null with no geometry', () => {
    expect(parseParcelFeature(feature({}, null))).toBeNull()
    expect(parseParcelFeature('nope')).toBeNull()
  })
})

describe('fetchParcelRecord', () => {
  it('rejects a malformed tax key before any request', async () => {
    const f = vi.fn()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await fetchParcelRecord("3920714110'", f as unknown as typeof fetch)).toBeNull()
    expect(f).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('returns null on a non-200 response', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const f = vi.fn().mockResolvedValue({ ok: false, status: 500 })
    expect(await fetchParcelRecord('3920714110', f as unknown as typeof fetch)).toBeNull()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('gives up after 15 seconds of silence and returns null', async () => {
    vi.useFakeTimers()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const f = vi.fn((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }),
    )
    const pending = fetchParcelRecord('3920714110', f as unknown as typeof fetch)
    await vi.advanceTimersByTimeAsync(15_000)
    expect(await pending).toBeNull()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
    vi.useRealTimers()
  })

  it('returns the parsed record on success', async () => {
    const f = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ type: 'FeatureCollection', features: [feature()] }),
    })
    const r = await fetchParcelRecord('3920714110', f as unknown as typeof fetch)
    expect(r?.taxKey).toBe('3920714110')
    expect(String(f.mock.calls[0][0])).toContain('MapServer/2/query')
  })
})
