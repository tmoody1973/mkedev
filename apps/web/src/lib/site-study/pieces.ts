import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import { edgesOf, insetRing, ringArea, type Pt } from './geometry'

export type ShapeKind = 'full' | 'bar' | 'L' | 'U' | 'courtyard' | 'podiumTower'
export type Use = 'homes' | 'retail' | 'office'
export type StartKind = 'empty' | 'clear' | 'keep'
export type EdgeKind = 'front' | 'side' | 'rear'

export interface Piece {
  rings: Pt[][] // outer ring first, then holes; all open
  base: number
  top: number // feet above ground
  floors: number
  use: Use
  origin: 'existing' | 'new'
}

export interface Controls {
  start: StartKind
  shape: ShapeKind
  storeys: number // total, including a kept building's storeys
  groundUse: Use
  depthFt: number // bar, L, U, courtyard wing depth
  stepBack: { aboveFloor: number; distanceFt: number } | null
  groundFloorFt: number
  upperFloorFt: number
  frontEdges: number[] // indexes into the lot ring
  existing: { storeys: number; areaSqFt: number } | null // used when start === 'keep'
}

export interface Setbacks {
  front: number
  side: number
  rear: number
}

type Rings = Pt[][]

/** A lot edge's start, unit direction along it, and unit normal into the lot. */
interface EdgeFrame {
  a: Pt
  u: Pt
  n: Pt
}

const EPS = 1e-9
const MIN_PIECE_AREA_SQFT = 1
const BOX_PAD_FT = 1
const HALF_PLANE_PAD_FT = 1000
const PODIUM_FLOORS = 2
const TOWER_FRACTION = 0.6
const MAIN_EDGE_FRACTION = 0.3

function signedArea(ring: Pt[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[(i + 1) % ring.length]
    sum += x1 * y2 - x2 * y1
  }
  return sum / 2
}

function netArea(rings: Rings): number {
  const [outer, ...holes] = rings
  return ringArea(outer) - holes.reduce((s, h) => s + ringArea(h), 0)
}

function edgeFrame(lot: Pt[], index: number): EdgeFrame {
  const e = edgesOf(lot)[index]
  const u: Pt = [(e.b[0] - e.a[0]) / e.length, (e.b[1] - e.a[1]) / e.length]
  const side = signedArea(lot) > 0 ? 1 : -1
  return { a: e.a, u, n: [-u[1] * side, u[0] * side] }
}

/** s runs along the edge, t runs into the lot. */
function toST(f: EdgeFrame, p: Pt): Pt {
  const dx = p[0] - f.a[0]
  const dy = p[1] - f.a[1]
  return [dx * f.u[0] + dy * f.u[1], dx * f.n[0] + dy * f.n[1]]
}

function fromST(f: EdgeFrame, s: number, t: number): Pt {
  return [f.a[0] + f.u[0] * s + f.n[0] * t, f.a[1] + f.u[1] * s + f.n[1] * t]
}

function rect(f: EdgeFrame, s0: number, s1: number, t0: number, t1: number): Pt[] {
  return [fromST(f, s0, t0), fromST(f, s1, t0), fromST(f, s1, t1), fromST(f, s0, t1)]
}

function toPolygon(rings: Rings): Polygon {
  return rings.map((r) => r.map(([x, y]) => [x, y]))
}

function openRing(ring: Pt[]): Pt[] {
  const a = ring[0]
  const b = ring[ring.length - 1]
  const open = ring.length > 1 && a[0] === b[0] && a[1] === b[1] ? ring.slice(0, -1) : ring
  return open.map(([x, y]) => [x, y])
}

/** Keeps the largest polygon of a clip result; null when nothing is left. */
function largest(result: MultiPolygon): Rings | null {
  let best: Rings | null = null
  let bestArea = MIN_PIECE_AREA_SQFT
  for (const poly of result) {
    const rings = poly.map(openRing)
    const area = netArea(rings)
    if (area >= bestArea) {
      best = rings
      bestArea = area
    }
  }
  return best
}

/** subject ∩ (union of the template polygons). */
function clip(subject: Rings, template: Rings[]): Rings | null {
  return largest(polygonClipping.intersection(toPolygon(subject), template.map(toPolygon)))
}

function validFronts(lot: Pt[], frontEdges: number[]): number[] {
  const ok = [...new Set(frontEdges)].filter((i) => Number.isInteger(i) && i >= 0 && i < lot.length)
  return ok.length > 0 ? ok : guessFrontEdges(lot, false)
}

export function classifyEdges(lot: Pt[], frontEdges: number[]): EdgeKind[] {
  const fronts = validFronts(lot, frontEdges)
  const edges = edgesOf(lot)
  if (fronts.length === 0) return edges.map(() => 'side')
  const { u } = edgeFrame(lot, fronts[0])
  let rear = -1
  let best = Infinity
  for (const e of edges) {
    if (fronts.includes(e.index) || e.length < EPS) continue
    const dot = ((e.b[0] - e.a[0]) * u[0] + (e.b[1] - e.a[1]) * u[1]) / e.length
    if (dot < best - EPS || (Math.abs(dot - best) <= EPS && e.length > edges[rear].length)) {
      best = dot
      rear = e.index
    }
  }
  return edges.map((e) => (fronts.includes(e.index) ? 'front' : e.index === rear ? 'rear' : 'side'))
}

// ponytail: narrowest-main-edge guess (frontage is usually the narrow side); the panel's Street side button moves it. Replace with a nearest-street lookup if guesses are often wrong.
export function guessFrontEdges(lot: Pt[], isCornerLot: boolean): number[] {
  if (lot.length < 3) return []
  const len = edgesOf(lot).map((e) => e.length)
  const longest = Math.max(...len)
  // Main edges skip clipped corners and tiny jogs; the longest edge is always main, so this is never empty.
  const main = len.map((_, i) => i).filter((i) => len[i] >= MAIN_EDGE_FRACTION * longest)
  const front = main.reduce((best, i) => (len[i] < len[best] ? i : best))
  if (!isCornerLot) return [front]
  const k = main.indexOf(front)
  const prev = main[(k - 1 + main.length) % main.length]
  const next = main[(k + 1) % main.length]
  return [front, len[prev] > len[next] ? prev : next]
}

export function buildableRing(lot: Pt[], setbacks: Setbacks, frontEdges: number[]): Pt[] | null {
  return insetRing(lot, classifyEdges(lot, frontEdges).map((kind) => setbacks[kind]))
}

/** Footprints for the shape, built in the buildable area's bounding rectangle aligned to the first front edge. */
function shapeOutlines(buildable: Pt[], f: EdgeFrame, shape: ShapeKind, depth: number): { lower: Rings | null; upper: Rings | null } {
  const st = buildable.map((p) => toST(f, p))
  const s0 = Math.min(...st.map((p) => p[0]))
  const s1 = Math.max(...st.map((p) => p[0]))
  const t0 = Math.min(...st.map((p) => p[1]))
  const t1 = Math.max(...st.map((p) => p[1]))
  const pad = BOX_PAD_FT
  const whole = rect(f, s0 - pad, s1 + pad, t0 - pad, t1 + pad)
  const front = rect(f, s0 - pad, s1 + pad, t0 - pad, t0 + depth)
  const left = rect(f, s0 - pad, s0 + depth, t0 - pad, t1 + pad)
  const right = rect(f, s1 - depth, s1 + pad, t0 - pad, t1 + pad)
  const full = clip([buildable], [[whole]])

  switch (shape) {
    case 'full':
      return { lower: full, upper: full }
    case 'bar': {
      const bar = clip([buildable], [[front]])
      return { lower: bar, upper: bar }
    }
    case 'L': {
      const l = clip([buildable], [[front], [left]])
      return { lower: l, upper: l }
    }
    case 'U': {
      const u = clip([buildable], [[front], [left], [right]])
      return { lower: u, upper: u }
    }
    case 'courtyard': {
      const hole = insetRing(buildable, buildable.map(() => depth))
      const court = clip([buildable], [hole ? [whole, hole] : [whole]])
      return { lower: court, upper: court }
    }
    case 'podiumTower': {
      const sc = (s0 + s1) / 2
      const tc = (t0 + t1) / 2
      const hw = ((s1 - s0) * TOWER_FRACTION) / 2
      const hd = ((t1 - t0) * TOWER_FRACTION) / 2
      return { lower: full, upper: clip([buildable], [[rect(f, sc - hw, sc + hw, tc - hd, tc + hd)]]) }
    }
  }
}

/** Cuts the shape back so it sits distanceFt behind its own face nearest each front edge. */
function stepBackFrom(rings: Rings | null, lot: Pt[], fronts: number[], distanceFt: number): Rings | null {
  let out = rings
  for (const i of fronts) {
    if (!out) return null
    const f = edgeFrame(lot, i)
    const face = Math.min(...out[0].map((p) => toST(f, p)[1]))
    const reach = Math.max(...out[0].map((p) => Math.hypot(p[0] - f.a[0], p[1] - f.a[1]))) + HALF_PLANE_PAD_FT
    const off = face + distanceFt
    out = clip(out, [[rect(f, -reach, reach, off, off + reach)]])
  }
  return out
}

function scaleToArea(ring: Pt[], target: number): Pt[] {
  const a = signedArea(ring)
  let cx = 0
  let cy = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[(i + 1) % ring.length]
    const c = x1 * y2 - x2 * y1
    cx += (x1 + x2) * c
    cy += (y1 + y2) * c
  }
  cx /= 6 * a
  cy /= 6 * a
  const k = Math.sqrt(target / Math.abs(a))
  return ring.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k])
}

interface Floor {
  rings: Rings
  use: Use
  origin: Piece['origin']
}

/** Stacks floors bottom-up; consecutive floors with the same outline, use and origin share one piece. */
function stack(floors: Array<Floor | null>, groundFt: number, upperFt: number): Piece[] {
  const pieces: Piece[] = []
  let prevKey = ''
  let prevIndex = -2
  floors.forEach((floor, k) => {
    if (!floor) return
    const base = k === 0 ? 0 : groundFt + (k - 1) * upperFt
    const top = base + (k === 0 ? groundFt : upperFt)
    const key = JSON.stringify(floor)
    if (key === prevKey && prevIndex === k - 1) {
      const last = pieces[pieces.length - 1]
      pieces[pieces.length - 1] = { ...last, top, floors: last.floors + 1 }
    } else {
      pieces.push({ rings: floor.rings, base, top, floors: 1, use: floor.use, origin: floor.origin })
    }
    prevKey = key
    prevIndex = k
  })
  return pieces
}

/** Same ceiling the store puts on the storeys control; also bounds the floor array. */
export const MAX_STOREYS = 40

export function buildPieces(lot: Pt[], buildable: Pt[], controls: Controls): Piece[] {
  if (buildable.length < 3 || lot.length < 3) return []
  const fronts = validFronts(lot, controls.frontEdges)
  const { stepBack, groundUse } = controls
  const raw = controls.existing
  const existing = controls.start === 'keep' && raw && raw.storeys >= 1 && raw.areaSqFt > 0 ? raw : null
  const existingStoreys = existing ? Math.min(MAX_STOREYS, Math.floor(existing.storeys)) : 0
  const total = Math.min(MAX_STOREYS, Math.max(Math.floor(controls.storeys), existingStoreys))
  if (!(total >= 1)) return []

  const stepped = (k: number): boolean => stepBack !== null && k > stepBack.aboveFloor && k > existingStoreys
  const withStep = (r: Rings | null): Rings | null => (stepBack ? stepBackFrom(r, lot, fronts, stepBack.distanceFt) : r)

  let plain: (k: number) => Rings | null
  if (existing) {
    const footprint = Math.min(existing.areaSqFt / existing.storeys, ringArea(buildable))
    const kept: Rings = [scaleToArea(buildable, footprint)]
    plain = () => kept
  } else {
    const { lower, upper } = shapeOutlines(buildable, edgeFrame(lot, fronts[0]), controls.shape, controls.depthFt)
    plain = (k) => (controls.shape === 'podiumTower' && k <= PODIUM_FLOORS ? lower : upper)
  }
  const steppedCache = new Map<Rings | null, Rings | null>()
  const outline = (k: number): Rings | null => {
    const p = plain(k)
    if (!stepped(k)) return p
    if (!steppedCache.has(p)) steppedCache.set(p, withStep(p))
    return steppedCache.get(p) ?? null
  }

  const floors = Array.from({ length: total }, (_, i): Floor | null => {
    const k = i + 1
    const rings = outline(k)
    return rings ? { rings, use: k === 1 ? groundUse : 'homes', origin: k <= existingStoreys ? 'existing' : 'new' } : null
  })
  return stack(floors, controls.groundFloorFt, controls.upperFloorFt)
}

/** The zoning envelope as a ghost volume: floors 0 so it never counts toward floor area. */
export function envelopePiece(buildable: Pt[], maxHeightFt: number | null): Piece | null {
  if (maxHeightFt === null || !(maxHeightFt > 0) || buildable.length < 3) return null
  return { rings: [buildable.map(([x, y]) => [x, y])], base: 0, top: maxHeightFt, floors: 0, use: 'homes', origin: 'new' }
}
