import { edgesOf, ringArea, type Pt } from './geometry'
import { classifyEdges, type EdgeKind, type Piece } from './pieces'

export interface Limits {
  maxHeightFt: number | null
  maxStoreys: number | null
  maxFar: number | null
  maxCoveragePct: number | null
  frontSetbackFt: number | null
  sideSetbackFt: number | null
  rearSetbackFt: number | null
  note: string | null
}

export interface Assumptions {
  usableShare: number
  avgHomeSqFt: number
}

export interface StudyNumbers {
  heightFt: number
  storeys: number
  floorAreaSqFt: number
  existingFloorAreaSqFt: number
  addedFloorAreaSqFt: number
  far: number
  coveragePct: number
  setbacksFt: { front: number; side: number; rear: number }
  estimatedHomes: number
}

export type Verdict = 'Within limit' | 'Over limit' | 'No limit on record' | 'Not tested, see note' | 'Existing condition'

export interface VerdictRow {
  key: 'height' | 'storeys' | 'far' | 'coverage' | 'front' | 'side' | 'rear'
  label: string
  yours: number
  limit: number | null
  unit: string
  verdict: Verdict
}

type RowKey = VerdictRow['key']

const TOLERANCE = 1e-6
const MISMATCH_THRESHOLD = 0.2
const EDGE_KINDS: EdgeKind[] = ['front', 'side', 'rear']

function footprintSqFt(piece: Piece): number {
  const [outer, ...holes] = piece.rings
  if (!outer) return 0
  return ringArea(outer) - holes.reduce((sum, h) => sum + ringArea(h), 0)
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0)
}

/** Smallest perpendicular distance from any piece vertex to the line of any lot edge of this kind; 0 when the lot has none. */
function setbackFor(kind: EdgeKind, pieces: Piece[], lot: Pt[], kinds: EdgeKind[]): number {
  const lines = edgesOf(lot).filter((e) => kinds[e.index] === kind && e.length > 0)
  const vertices = pieces.flatMap((p) => (p.rings[0] ?? []))
  let best = Infinity
  for (const e of lines) {
    for (const [x, y] of vertices) {
      const d = Math.abs((e.b[0] - e.a[0]) * (y - e.a[1]) - (e.b[1] - e.a[1]) * (x - e.a[0])) / e.length
      if (d < best) best = d
    }
  }
  return Number.isFinite(best) ? best : 0
}

export function studyNumbers(
  pieces: Piece[],
  lot: Pt[],
  lotAreaSqFt: number,
  frontEdges: number[],
  a: Assumptions,
): StudyNumbers {
  const floorArea = (p: Piece): number => footprintSqFt(p) * p.floors
  const lotOk = Number.isFinite(lotAreaSqFt) && lotAreaSqFt > 0
  // Coverage compares the drawn footprint with the drawn lot, like with like. FAR keeps the record figure (the legal lot size).
  const outlineArea = ringArea(lot)
  const outlineOk = Number.isFinite(outlineArea) && outlineArea > 0
  const total = sum(pieces.map(floorArea))
  const groundFootprint = sum(pieces.filter((p) => p.base === 0).map(footprintSqFt))
  const homesArea = sum(pieces.filter((p) => p.use === 'homes').map(floorArea))

  const kinds = pieces.length > 0 ? classifyEdges(lot, frontEdges) : []
  const [front, side, rear] = EDGE_KINDS.map((k) => (pieces.length > 0 ? setbackFor(k, pieces, lot, kinds) : 0))

  return {
    heightFt: pieces.length > 0 ? Math.max(...pieces.map((p) => p.top)) : 0,
    // ponytail: pieces stack in one column in this build; count distinct levels instead if side-by-side wings ever get different heights.
    storeys: sum(pieces.map((p) => p.floors)),
    floorAreaSqFt: total,
    existingFloorAreaSqFt: sum(pieces.filter((p) => p.origin === 'existing').map(floorArea)),
    addedFloorAreaSqFt: sum(pieces.filter((p) => p.origin === 'new').map(floorArea)),
    far: lotOk ? total / lotAreaSqFt : 0,
    coveragePct: outlineOk ? (groundFootprint / outlineArea) * 100 : 0,
    setbacksFt: { front, side, rear },
    estimatedHomes: a.avgHomeSqFt > 0 ? Math.floor((homesArea * a.usableShare) / a.avgHomeSqFt) : 0,
  }
}

function figureFor(n: StudyNumbers, key: RowKey): number {
  switch (key) {
    case 'height': return n.heightFt
    case 'storeys': return n.storeys
    case 'far': return n.far
    case 'coverage': return n.coveragePct
    case 'front': return n.setbacksFt.front
    case 'side': return n.setbacksFt.side
    case 'rear': return n.setbacksFt.rear
  }
}

const ALL_KEYS: RowKey[] = ['height', 'storeys', 'far', 'coverage', 'front', 'side', 'rear']

/**
 * A key is true when the figure is the same with and without the new pieces, so a breach is the existing building's.
 * `existingOnly` with 0 storeys (no existing building) is treated exactly like `null`.
 */
export function existingOnlyKeys(
  all: StudyNumbers,
  existingOnly: StudyNumbers | null,
): Partial<Record<RowKey, boolean>> {
  if (!existingOnly || existingOnly.storeys === 0) return {}
  return Object.fromEntries(
    ALL_KEYS.map((k) => [k, Math.abs(figureFor(all, k) - figureFor(existingOnly, k)) <= TOLERANCE]),
  )
}

export function verdictRows(
  n: StudyNumbers,
  limits: Limits,
  hasNewPieces: boolean,
  existingOnly: Partial<Record<RowKey, boolean>>,
  hasNote = false,
): VerdictRow[] {
  const spec: Array<{ key: RowKey; label: string; unit: string; limit: number | null; minimum: boolean }> = [
    { key: 'height', label: 'Height', unit: 'ft', limit: limits.maxHeightFt, minimum: false },
    { key: 'storeys', label: 'Storeys', unit: 'storeys', limit: limits.maxStoreys, minimum: false },
    { key: 'far', label: 'Floor area ratio', unit: '', limit: limits.maxFar, minimum: false },
    { key: 'coverage', label: 'Lot coverage', unit: '%', limit: limits.maxCoveragePct, minimum: false },
    { key: 'front', label: 'Front setback', unit: 'ft', limit: limits.frontSetbackFt, minimum: true },
    { key: 'side', label: 'Side setback', unit: 'ft', limit: limits.sideSetbackFt, minimum: true },
    { key: 'rear', label: 'Rear setback', unit: 'ft', limit: limits.rearSetbackFt, minimum: true },
  ]
  return spec
    .filter((s) => s.key !== 'storeys' || limits.maxStoreys !== null)
    .map(({ key, label, unit, limit, minimum }) => {
      const yours = figureFor(n, key)
      const verdict = judge(yours, limit, minimum, hasNewPieces, existingOnly[key] === true, hasNote)
      return { key, label, yours, limit, unit, verdict }
    })
}

function judge(yours: number, limit: number | null, isMinimum: boolean, hasNewPieces: boolean, unchanged: boolean, hasNote: boolean): Verdict {
  if (limit === null) return hasNote ? 'Not tested, see note' : 'No limit on record'
  const breach = isMinimum ? yours < limit - TOLERANCE : yours > limit + TOLERANCE
  if (!breach) return 'Within limit'
  return !hasNewPieces || unchanged ? 'Existing condition' : 'Over limit'
}

export function recordMismatch(
  recordAreaSqFt: number,
  outlineAreaSqFt: number,
  storeys: number,
): { differs: boolean; ratio: number } {
  if (!(recordAreaSqFt > 0)) return { differs: false, ratio: 0 }
  const ratio = Math.abs(recordAreaSqFt - outlineAreaSqFt * storeys) / recordAreaSqFt
  return { differs: ratio > MISMATCH_THRESHOLD, ratio }
}
