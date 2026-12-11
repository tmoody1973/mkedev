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

/** City outlines arrive closed (last point repeats the first); rings here are open. Consecutive duplicate points are dropped. */
export function ringToFeet(frame: LocalFrame, outline: LngLat[]): Pt[] {
  const deduped = outline.filter((p, i) => i === 0 || p[0] !== outline[i - 1][0] || p[1] !== outline[i - 1][1])
  const first = deduped[0]
  const last = deduped[deduped.length - 1]
  const open = deduped.length > 1 && last[0] === first[0] && last[1] === first[1] ? deduped.slice(0, -1) : deduped
  return open.map((p) => toFeet(frame, p))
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

interface Line {
  a: Pt
  dir: Pt
  normal: Pt
  d: number
}

/** Collinear same-direction neighbours must share one distance, or the join would be a slanted line. */
function levelCollinear(lines: Line[]): Line[] {
  const out = lines.map((l) => ({ ...l }))
  for (let pass = 0; pass < out.length; pass++) {
    let changed = false
    for (let i = 0; i < out.length; i++) {
      const p = out[(i + out.length - 1) % out.length]
      const c = out[i]
      const parallel = Math.abs(cross(p.dir[0], p.dir[1], c.dir[0], c.dir[1])) < EPS
      if (parallel && p.dir[0] * c.dir[0] + p.dir[1] * c.dir[1] > 0 && p.d !== c.d) {
        p.d = c.d = Math.max(p.d, c.d)
        changed = true
      }
    }
    if (!changed) break
  }
  return out
}

/** Where each pair of neighbouring offset lines meets; null if neighbours are antiparallel. */
function joinLines(lines: Line[]): Pt[] | null {
  const n = lines.length
  const out: Pt[] = []
  for (let i = 0; i < n; i++) {
    const p = lines[(i + n - 1) % n]
    const c = lines[i]
    const pp: Pt = [p.a[0] + p.normal[0] * p.d, p.a[1] + p.normal[1] * p.d]
    const pc: Pt = [c.a[0] + c.normal[0] * c.d, c.a[1] + c.normal[1] * c.d]
    const denom = cross(p.dir[0], p.dir[1], c.dir[0], c.dir[1])
    let v: Pt
    if (Math.abs(denom) < EPS) {
      if (p.dir[0] * c.dir[0] + p.dir[1] * c.dir[1] < 0) return null
      v = pc
    } else {
      const t = cross(pc[0] - pp[0], pc[1] - pp[1], c.dir[0], c.dir[1]) / denom
      v = [pp[0] + p.dir[0] * t, pp[1] + p.dir[1] * t]
    }
    if (!Number.isFinite(v[0]) || !Number.isFinite(v[1])) return null
    out.push(v)
  }
  return out
}

// ponytail: per-edge offset without a straight-skeleton; edges that collapse are dropped, lots that pinch in the middle return null and the UI says so.
export function insetRing(ring: Pt[], distancePerEdge: number[]): Pt[] | null {
  const n = ring.length
  if (n < 3 || distancePerEdge.length !== n) return null
  const area = signedArea(ring)
  if (Math.abs(area) < EPS) return null
  const edges = edgesOf(ring)
  if (edges.some((e) => e.length < EPS)) return null

  // Left of travel is inward when counter-clockwise.
  const side = area > 0 ? 1 : -1
  let lines: Line[] = edges.map((e, i) => {
    const dir: Pt = [(e.b[0] - e.a[0]) / e.length, (e.b[1] - e.a[1]) / e.length]
    return { a: e.a, dir, normal: [-dir[1] * side, dir[0] * side], d: distancePerEdge[i] }
  })

  // Drop the most-reversed edge until none reverse; its neighbours then join directly.
  let out: Pt[] = []
  for (;;) {
    if (lines.length < 3) return null
    lines = levelCollinear(lines)
    const joined = joinLines(lines)
    if (!joined) return null
    out = joined
    let worst = -1
    let worstDot = -EPS
    for (let i = 0; i < lines.length; i++) {
      const b = out[(i + 1) % out.length]
      const dot = (b[0] - out[i][0]) * lines[i].dir[0] + (b[1] - out[i][1]) * lines[i].dir[1]
      if (dot < worstDot) {
        worstDot = dot
        worst = i
      }
    }
    if (worst < 0) break
    lines = lines.filter((_, i) => i !== worst)
  }

  const newArea = signedArea(out)
  if (Math.sign(newArea) !== Math.sign(area) || Math.abs(newArea) < MIN_INSET_AREA_SQFT) return null
  return selfCrosses(out) ? null : out
}
