import type { LngLat } from './types'

/** Feet on a local plane: x east, y north. */
export type Pt = [number, number]

export interface LocalFrame {
  origin: LngLat
}

export interface Edge {
  index: number
  a: Pt
  b: Pt
  length: number
}

const FEET_PER_DEG_LAT = 364567
const MIN_INSET_AREA_SQFT = 100
/** A corner may slide at most this many times the inset distance (like an SVG miter limit). */
const MAX_CORNER_SLIDE = 4
const EPS = 1e-9

export function frameFor(outline: LngLat[]): LocalFrame {
  return { origin: outline[0] }
}

// ponytail: flat-earth is exact enough at lot scale; switch to proj4 (already installed) if a site spans more than a few blocks.
function feetPerDegLng(latDeg: number): number {
  return FEET_PER_DEG_LAT * Math.cos((latDeg * Math.PI) / 180)
}

export function toFeet(frame: LocalFrame, p: LngLat): Pt {
  const [lng0, lat0] = frame.origin
  return [(p[0] - lng0) * feetPerDegLng(lat0), (p[1] - lat0) * FEET_PER_DEG_LAT]
}

export function toLngLat(frame: LocalFrame, p: Pt): LngLat {
  const [lng0, lat0] = frame.origin
  return [lng0 + p[0] / feetPerDegLng(lat0), lat0 + p[1] / FEET_PER_DEG_LAT]
}

/** City outlines arrive closed (last point repeats the first); rings here are open. */
export function ringToFeet(frame: LocalFrame, outline: LngLat[]): Pt[] {
  const last = outline[outline.length - 1]
  const first = outline[0]
  const closed = outline.length > 1 && last[0] === first[0] && last[1] === first[1]
  return (closed ? outline.slice(0, -1) : outline).map((p) => toFeet(frame, p))
}

function signedArea(ring: Pt[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[(i + 1) % ring.length]
    sum += x1 * y2 - x2 * y1
  }
  return sum / 2
}

export function ringArea(ring: Pt[]): number {
  return Math.abs(signedArea(ring))
}

export function edgesOf(ring: Pt[]): Edge[] {
  return ring.map((a, index) => {
    const b = ring[(index + 1) % ring.length]
    return { index, a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) }
  })
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}

/** Proper crossing only: shared endpoints and touching do not count. */
function segmentsCross(p1: Pt, p2: Pt, p3: Pt, p4: Pt): boolean {
  const d1 = cross(p4[0] - p3[0], p4[1] - p3[1], p1[0] - p3[0], p1[1] - p3[1])
  const d2 = cross(p4[0] - p3[0], p4[1] - p3[1], p2[0] - p3[0], p2[1] - p3[1])
  const d3 = cross(p2[0] - p1[0], p2[1] - p1[1], p3[0] - p1[0], p3[1] - p1[1])
  const d4 = cross(p2[0] - p1[0], p2[1] - p1[1], p4[0] - p1[0], p4[1] - p1[1])
  return d1 * d2 < -EPS && d3 * d4 < -EPS
}

function selfCrosses(ring: Pt[]): boolean {
  const n = ring.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1)
      if (adjacent) continue
      if (segmentsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return true
    }
  }
  return false
}

// ponytail: per-edge offset without a straight-skeleton; concave lots that pinch return null and the UI says so.
export function insetRing(ring: Pt[], distancePerEdge: number[]): Pt[] | null {
  const n = ring.length
  if (n < 3 || distancePerEdge.length !== n) return null
  const area = signedArea(ring)
  if (Math.abs(area) < EPS) return null
  const edges = edgesOf(ring)
  if (edges.some((e) => e.length < EPS)) return null

  // Unit direction and inward normal of each edge. Left of travel is inward when counter-clockwise.
  const dir = edges.map((e) => [(e.b[0] - e.a[0]) / e.length, (e.b[1] - e.a[1]) / e.length] as Pt)
  const side = area > 0 ? 1 : -1
  const normal = dir.map(([dx, dy]) => [-dy * side, dx * side] as Pt)

  const out: Pt[] = []
  for (let i = 0; i < n; i++) {
    const prev = (i + n - 1) % n
    const dPrev = distancePerEdge[prev]
    const dCur = distancePerEdge[i]
    const pPrev: Pt = [ring[prev][0] + normal[prev][0] * dPrev, ring[prev][1] + normal[prev][1] * dPrev]
    const pCur: Pt = [ring[i][0] + normal[i][0] * dCur, ring[i][1] + normal[i][1] * dCur]
    const denom = cross(dir[prev][0], dir[prev][1], dir[i][0], dir[i][1])
    let v: Pt
    if (Math.abs(denom) < EPS) {
      // Collinear neighbours: slide the shared vertex along the current edge's normal.
      if (dir[prev][0] * dir[i][0] + dir[prev][1] * dir[i][1] < 0) return null
      v = [ring[i][0] + normal[i][0] * dCur, ring[i][1] + normal[i][1] * dCur]
    } else {
      const t = cross(pCur[0] - pPrev[0], pCur[1] - pPrev[1], dir[i][0], dir[i][1]) / denom
      v = [pPrev[0] + dir[prev][0] * t, pPrev[1] + dir[prev][1] * t]
    }
    if (!Number.isFinite(v[0]) || !Number.isFinite(v[1])) return null
    const slide = Math.hypot(v[0] - ring[i][0], v[1] - ring[i][1])
    if (slide > MAX_CORNER_SLIDE * Math.max(dPrev, dCur) + EPS) return null
    out.push(v)
  }

  const newArea = signedArea(out)
  if (Math.sign(newArea) !== Math.sign(area) || Math.abs(newArea) < MIN_INSET_AREA_SQFT) return null
  // An edge that reversed direction means the inset overshot, even if the total area still looks fine.
  const reversed = edgesOf(out).some(
    (e, i) => (e.b[0] - e.a[0]) * dir[i][0] + (e.b[1] - e.a[1]) * dir[i][1] < -EPS,
  )
  if (reversed || selfCrosses(out)) return null
  return out
}
