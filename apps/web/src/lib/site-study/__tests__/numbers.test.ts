import { describe, it, expect } from 'vitest'
import type { Pt } from '../geometry'
import { buildPieces, type Controls, type Piece } from '../pieces'
import {
  existingOnlyKeys,
  recordMismatch,
  studyNumbers,
  verdictRows,
  type Assumptions,
  type Limits,
  type StudyNumbers,
} from '../numbers'

const LOT: Pt[] = [[0, 0], [100, 0], [100, 200], [0, 200]]
const LOT_CW: Pt[] = [...LOT].reverse()
const LOT_AREA = 20000
const FRONT = [0]
const A: Assumptions = { usableShare: 0.85, avgHomeSqFt: 850 }

const BASE: Controls = {
  start: 'empty',
  shape: 'full',
  storeys: 5,
  groundUse: 'retail',
  depthFt: 60,
  stepBack: null,
  groundFloorFt: 15,
  upperFloorFt: 10,
  frontEdges: FRONT,
  existing: null,
}

const NO_LIMITS: Limits = {
  maxHeightFt: null,
  maxStoreys: null,
  maxFar: null,
  maxCoveragePct: null,
  frontSetbackFt: null,
  sideSetbackFt: null,
  rearSetbackFt: null,
  note: null,
}

function build(c: Partial<Controls>, lot: Pt[] = LOT): Piece[] {
  return buildPieces(lot, lot, { ...BASE, ...c })
}

function numbers(pieces: Piece[], lot: Pt[] = LOT, area = LOT_AREA): StudyNumbers {
  return studyNumbers(pieces, lot, area, FRONT, A)
}

const keep = (storeys: number): Partial<Controls> => ({
  start: 'keep',
  storeys,
  existing: { storeys: 6, areaSqFt: 60000 },
})

describe('studyNumbers', () => {
  it('full 5-storey block with retail at ground', () => {
    const n = numbers(build({}))
    expect(n.floorAreaSqFt).toBeCloseTo(100000)
    expect(n.far).toBeCloseTo(5)
    expect(n.coveragePct).toBeCloseTo(100)
    expect(n.heightFt).toBeCloseTo(55)
    expect(n.storeys).toBe(5)
    expect(n.estimatedHomes).toBe(80)
    expect(n.addedFloorAreaSqFt).toBeCloseTo(100000)
    expect(n.existingFloorAreaSqFt).toBe(0)
    expect(n.setbacksFt).toEqual({ front: 0, side: 0, rear: 0 })
  })

  it('gives the same answer for a clockwise lot', () => {
    const n = studyNumbers(build({}, LOT_CW), LOT_CW, LOT_AREA, [2], A) // edge 2 of the reversed ring is the y=0 edge
    expect(n.floorAreaSqFt).toBeCloseTo(100000)
    expect(n.coveragePct).toBeCloseTo(100)
  })

  it('subtracts holes from the footprint', () => {
    const ring: Pt[] = [[0, 0], [100, 0], [100, 100], [0, 100]]
    const hole: Pt[] = [[40, 40], [60, 40], [60, 60], [40, 60]]
    const piece: Piece = { rings: [ring, hole], base: 0, top: 10, floors: 2, use: 'office', origin: 'new' }
    const n = numbers([piece])
    expect(n.floorAreaSqFt).toBeCloseTo(9600 * 2)
    expect(n.coveragePct).toBeCloseTo(48)
  })

  it('measures setbacks from the piece to each class of lot edge', () => {
    const ring: Pt[] = [[10, 20], [90, 20], [90, 170], [10, 170]]
    const piece: Piece = { rings: [ring], base: 0, top: 10, floors: 1, use: 'homes', origin: 'new' }
    const n = numbers([piece])
    expect(n.setbacksFt).toEqual({ front: 20, side: 10, rear: 30 })
  })

  it('splits existing and added floor area and counts homes from both', () => {
    const pieces = build(keep(7), LOT)
    const n = numbers(pieces)
    expect(n.existingFloorAreaSqFt).toBeCloseTo(60000)
    expect(n.addedFloorAreaSqFt).toBeGreaterThan(0)
    expect(n.floorAreaSqFt).toBeCloseTo(n.existingFloorAreaSqFt + n.addedFloorAreaSqFt)
    expect(n.storeys).toBe(7)
  })

  it('counts only the base-0 footprint as coverage', () => {
    const ring: Pt[] = [[0, 0], [100, 0], [100, 100], [0, 100]]
    const low: Piece = { rings: [ring], base: 0, top: 15, floors: 1, use: 'retail', origin: 'new' }
    const high: Piece = { rings: [ring], base: 15, top: 25, floors: 1, use: 'homes', origin: 'new' }
    expect(numbers([low, high]).coveragePct).toBeCloseTo(50)
  })

  it('returns zeros for no pieces', () => {
    const n = numbers([])
    expect(n).toEqual({
      heightFt: 0,
      storeys: 0,
      floorAreaSqFt: 0,
      existingFloorAreaSqFt: 0,
      addedFloorAreaSqFt: 0,
      far: 0,
      coveragePct: 0,
      setbacksFt: { front: 0, side: 0, rear: 0 },
      estimatedHomes: 0,
    })
  })

  it('never returns NaN or Infinity when lot area is 0 or not finite', () => {
    for (const area of [0, NaN, Infinity]) {
      const n = numbers(build({}), LOT, area)
      expect(n.far).toBe(0)
      // Coverage is measured against the drawn outline, so a bad record figure no longer zeroes it.
      expect(n.coveragePct).toBeCloseTo(100)
    }
  })

  it('measures coverage against the lot outline, so a full-lot build is exactly 100% whatever the record says', () => {
    const n = numbers(build({}), LOT, 19900) // outline is 20,000 sq ft, the record says 19,900
    expect(n.coveragePct).toBe(100)
    expect(n.far).toBeCloseTo(100000 / 19900, 10) // FAR keeps the record figure: the legal lot size
  })

  it('returns 0 coverage for a degenerate outline instead of Infinity or NaN', () => {
    const flat: Pt[] = [[0, 0], [100, 0], [200, 0]]
    const piece: Piece = { rings: [[[0, 0], [10, 0], [10, 10], [0, 10]]], base: 0, top: 10, floors: 1, use: 'homes', origin: 'new' }
    expect(studyNumbers([piece], flat, 20000, FRONT, A).coveragePct).toBe(0)
  })

  it('stays finite on a triangular lot', () => {
    const tri: Pt[] = [[0, 0], [100, 0], [50, 80]]
    const ring: Pt[] = [[40, 10], [60, 10], [50, 30]]
    const piece: Piece = { rings: [ring], base: 0, top: 10, floors: 1, use: 'homes', origin: 'new' }
    const n = studyNumbers([piece], tri, 4000, FRONT, A)
    expect(Number.isFinite(n.setbacksFt.rear)).toBe(true)
    expect(Number.isFinite(n.setbacksFt.side)).toBe(true)
  })
})

describe('verdictRows', () => {
  const full = numbers(build({}))

  it('puts every row at No limit on record when every limit is null', () => {
    const rows = verdictRows(full, { ...NO_LIMITS }, true, {})
    expect(rows.map((r) => r.key)).toEqual(['height', 'far', 'coverage', 'front', 'side', 'rear'])
    expect(rows.every((r) => r.verdict === 'No limit on record')).toBe(true)
    expect(rows.every((r) => r.limit === null)).toBe(true)
  })

  it('says Not tested, see note on blank limits when the district has a note', () => {
    const rows = verdictRows(full, { ...NO_LIMITS, maxHeightFt: 50 }, true, {}, true)
    expect(rows.find((r) => r.key === 'height')?.verdict).not.toBe('Not tested, see note')
    expect(rows.filter((r) => r.key !== 'height').every((r) => r.verdict === 'Not tested, see note')).toBe(true)
  })

  it('keeps No limit on record on blank limits when there is no note', () => {
    const rows = verdictRows(full, { ...NO_LIMITS }, true, {}, false)
    expect(rows.every((r) => r.verdict === 'No limit on record')).toBe(true)
  })

  it('includes the storeys row only when maxStoreys is set, with exact labels and units', () => {
    const rows = verdictRows(full, { ...NO_LIMITS, maxStoreys: 10 }, true, {})
    expect(rows.map((r) => r.key)).toEqual(['height', 'storeys', 'far', 'coverage', 'front', 'side', 'rear'])
    expect(rows.map((r) => r.label)).toEqual([
      'Height', 'Storeys', 'Floor area ratio', 'Lot coverage', 'Front setback', 'Side setback', 'Rear setback',
    ])
    expect(rows.map((r) => r.unit)).toEqual(['ft', 'storeys', '', '%', 'ft', 'ft', 'ft'])
    expect(rows[1].verdict).toBe('Within limit')
  })

  it('flags height over the limit', () => {
    const rows = verdictRows(full, { ...NO_LIMITS, maxHeightFt: 50 }, true, {})
    expect(rows[0]).toMatchObject({ key: 'height', yours: 55, limit: 50, verdict: 'Over limit' })
  })

  it('flags a setback below the limit and passes one at or above it', () => {
    const over = verdictRows(full, { ...NO_LIMITS, frontSetbackFt: 10 }, true, {})
    expect(over.find((r) => r.key === 'front')?.verdict).toBe('Over limit')
    const ok = verdictRows(full, { ...NO_LIMITS, frontSetbackFt: 0 }, true, {})
    expect(ok.find((r) => r.key === 'front')?.verdict).toBe('Within limit')
  })

  it('treats a block exactly at a limit as Within limit', () => {
    const limits: Limits = { ...NO_LIMITS, maxHeightFt: 55, maxFar: 5, maxCoveragePct: 100 }
    const rows = verdictRows(full, limits, true, {})
    expect(rows.find((r) => r.key === 'height')?.verdict).toBe('Within limit')
    expect(rows.find((r) => r.key === 'far')?.verdict).toBe('Within limit')
    expect(rows.find((r) => r.key === 'coverage')?.verdict).toBe('Within limit')
  })

  it('tolerates float noise at the limit', () => {
    const rows = verdictRows(full, { ...NO_LIMITS, maxHeightFt: 55 - 1e-9 }, true, {})
    expect(rows[0].verdict).toBe('Within limit')
  })

  it('reads Existing condition for a kept 6-storey building under maxStoreys 4 with no new floors', () => {
    const all = numbers(build(keep(6)))
    const existing = numbers(build(keep(6)).filter((p) => p.origin === 'existing'))
    const flags = existingOnlyKeys(all, existing)
    const rows = verdictRows(all, { ...NO_LIMITS, maxStoreys: 4 }, false, flags)
    expect(rows.find((r) => r.key === 'storeys')?.verdict).toBe('Existing condition')
  })

  it('reads Over limit once a floor is added', () => {
    const pieces = build(keep(7))
    const all = numbers(pieces)
    const existing = numbers(pieces.filter((p) => p.origin === 'existing'))
    const flags = existingOnlyKeys(all, existing)
    const rows = verdictRows(all, { ...NO_LIMITS, maxStoreys: 4 }, true, flags)
    expect(rows.find((r) => r.key === 'storeys')?.verdict).toBe('Over limit')
  })

  it('reads Existing condition for any breach when there are no new pieces', () => {
    const rows = verdictRows(full, { ...NO_LIMITS, maxHeightFt: 10 }, false, {})
    expect(rows[0].verdict).toBe('Existing condition')
  })

  it('does not turn a null limit into Existing condition', () => {
    const rows = verdictRows(full, NO_LIMITS, false, { height: true })
    expect(rows[0].verdict).toBe('No limit on record')
  })
})

describe('existingOnlyKeys', () => {
  it('is empty when there is no existing-only run', () => {
    expect(existingOnlyKeys(numbers(build({})), null)).toEqual({})
  })

  it('marks unchanged figures true and changed ones false', () => {
    const pieces = build(keep(7))
    const all = numbers(pieces)
    const existing = numbers(pieces.filter((p) => p.origin === 'existing'))
    const flags = existingOnlyKeys(all, existing)
    expect(flags.storeys).toBe(false)
    expect(flags.height).toBe(false)
    expect(flags.far).toBe(false)
  })

  it('marks everything true when nothing was added', () => {
    const pieces = build(keep(6))
    const all = numbers(pieces)
    const existing = numbers(pieces.filter((p) => p.origin === 'existing'))
    const flags = existingOnlyKeys(all, existing)
    expect(flags).toEqual({
      height: true, storeys: true, far: true, coverage: true, front: true, side: true, rear: true,
    })
  })
})

describe('existingOnlyKeys with no existing building', () => {
  it('treats an empty existing-only run exactly like null', () => {
    const all = numbers(build({}))
    const empty = studyNumbers([], LOT, LOT_AREA, FRONT, A)
    expect(existingOnlyKeys(all, empty)).toEqual(existingOnlyKeys(all, null))
    const rows = verdictRows(all, { ...NO_LIMITS, frontSetbackFt: 10 }, true, existingOnlyKeys(all, empty))
    expect(rows.find((r) => r.key === 'front')?.verdict).toBe('Over limit')
  })

  it('splits a full-lot kept building plus one floor: coverage is existing, storeys is not', () => {
    const pieces = build({ start: 'keep', storeys: 7, existing: { storeys: 6, areaSqFt: 120000 } })
    const all = numbers(pieces)
    const existing = numbers(pieces.filter((p) => p.origin === 'existing'))
    expect(all.coveragePct).toBeCloseTo(100)
    const rows = verdictRows(all, { ...NO_LIMITS, maxCoveragePct: 60, maxStoreys: 6 }, true, existingOnlyKeys(all, existing))
    expect(rows.find((r) => r.key === 'coverage')?.verdict).toBe('Existing condition')
    expect(rows.find((r) => r.key === 'storeys')?.verdict).toBe('Over limit')
  })
})

describe('recordMismatch', () => {
  it('differs when the record is far from outline x storeys', () => {
    const r = recordMismatch(64890, 21600, 2)
    expect(r.differs).toBe(true)
    expect(r.ratio).toBeCloseTo(Math.abs(64890 - 43200) / 64890)
  })

  it('does not differ when close', () => {
    expect(recordMismatch(43000, 21600, 2).differs).toBe(false)
  })

  it('is safe when the record area is 0', () => {
    const r = recordMismatch(0, 1000, 2)
    expect(Number.isFinite(r.ratio)).toBe(true)
  })
})
