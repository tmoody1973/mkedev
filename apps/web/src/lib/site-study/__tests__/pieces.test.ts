import { describe, it, expect } from 'vitest'
import { ringArea, type Pt } from '../geometry'
import {
  buildPieces,
  buildableRing,
  classifyEdges,
  envelopePiece,
  guessFrontEdges,
  type Controls,
  type Piece,
} from '../pieces'

const LOT: Pt[] = [[0, 0], [100, 0], [100, 200], [0, 200]]
const LOT_CW: Pt[] = [...LOT].reverse()

const BASE: Controls = {
  start: 'empty',
  shape: 'full',
  storeys: 5,
  groundUse: 'homes',
  depthFt: 60,
  stepBack: null,
  groundFloorFt: 15,
  upperFloorFt: 10,
  frontEdges: [0],
  existing: null,
}

function netArea(p: Piece): number {
  const [outer, ...holes] = p.rings
  return ringArea(outer) - holes.reduce((s, h) => s + ringArea(h), 0)
}

function totalFloorArea(pieces: Piece[]): number {
  return pieces.reduce((s, p) => s + netArea(p) * p.floors, 0)
}

function bounds(ring: Pt[]): { minX: number; minY: number; maxX: number; maxY: number } {
  const xs = ring.map((p) => p[0])
  const ys = ring.map((p) => p[1])
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
}

function isOpen(ring: Pt[]): boolean {
  const a = ring[0]
  const b = ring[ring.length - 1]
  return a[0] !== b[0] || a[1] !== b[1]
}

function rotate(ring: Pt[], deg: number): Pt[] {
  const r = (deg * Math.PI) / 180
  return ring.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)])
}

describe('classifyEdges', () => {
  it('marks front, sides and the opposite edge as rear', () => {
    expect(classifyEdges(LOT, [0])).toEqual(['front', 'side', 'rear', 'side'])
  })

  it('marks both fronts on a corner lot', () => {
    const c = classifyEdges(LOT, [0, 1])
    expect(c[0]).toBe('front')
    expect(c[1]).toBe('front')
    expect(c[2]).toBe('rear')
    expect(c[3]).toBe('side')
  })

  it('works for the opposite winding', () => {
    // LOT_CW edge 2 runs (100,0)->(0,0): the y=0 edge.
    expect(classifyEdges(LOT_CW, [2])).toEqual(['rear', 'side', 'front', 'side'])
  })
})

describe('guessFrontEdges', () => {
  const NARROW: Pt[] = [[0, 0], [40, 0], [40, 120], [0, 120]]

  it('picks the narrow street side of a 40x120 interior lot', () => {
    expect(guessFrontEdges(NARROW, false)).toEqual([0])
  })

  it('picks a 100 ft edge of a 100x200 interior lot (tie goes to the lowest index)', () => {
    expect(guessFrontEdges(LOT, false)).toEqual([0])
  })

  it('skips a clipped corner and takes the shortest main edge', () => {
    // Edges 100, 195, ~7.07, 95, 200. The 7 ft cut is not main (< 60); the 95 ft edge is the shortest main edge.
    const clipped: Pt[] = [[0, 0], [100, 0], [100, 195], [95, 200], [0, 200]]
    expect(guessFrontEdges(clipped, false)).toEqual([3])
  })

  it('corner lot: the narrow edge first, then its longer main neighbour (tie goes to the following one)', () => {
    expect(guessFrontEdges(NARROW, true)).toEqual([0, 1])
  })

  it('walks past a short edge to find the corner neighbour', () => {
    const lot: Pt[] = [[0, 0], [50, 0], [50, 200], [0, 150]] // edges 50 (not main), 200, ~70.7, 150
    expect(guessFrontEdges(lot, false)).toEqual([2])
    expect(guessFrontEdges(lot, true)).toEqual([2, 1])
  })
})

describe('buildableRing', () => {
  it('insets {front 10, side 5, rear 20} to the 90x170 rectangle', () => {
    const b = buildableRing(LOT, { front: 10, side: 5, rear: 20 }, [0]) as Pt[]
    expect(b).not.toBeNull()
    expect(ringArea(b)).toBeCloseTo(15300, 6)
    const bb = bounds(b)
    expect(bb.minX).toBeCloseTo(5, 6)
    expect(bb.maxX).toBeCloseTo(95, 6)
    expect(bb.minY).toBeCloseTo(10, 6)
    expect(bb.maxY).toBeCloseTo(180, 6)
  })

  it('returns null when the setbacks swallow the lot', () => {
    expect(buildableRing(LOT, { front: 100, side: 60, rear: 100 }, [0])).toBeNull()
  })
})

describe('buildPieces: shapes', () => {
  it('full, 5 storeys: 100,000 sq ft and top at 55 ft', () => {
    const pieces = buildPieces(LOT, LOT, BASE)
    expect(totalFloorArea(pieces)).toBeCloseTo(100000, 4)
    expect(Math.max(...pieces.map((p) => p.top))).toBeCloseTo(55, 9)
    expect(pieces).toHaveLength(1)
    expect(pieces[0]).toMatchObject({ base: 0, top: 55, floors: 5, use: 'homes', origin: 'new' })
  })

  it('returns open rings', () => {
    for (const p of buildPieces(LOT, LOT, { ...BASE, shape: 'courtyard', depthFt: 40 })) {
      for (const r of p.rings) expect(isOpen(r)).toBe(true)
    }
  })

  it('bar, depth 60: a 6,000 sq ft strip along the front edge', () => {
    const pieces = buildPieces(LOT, LOT, { ...BASE, shape: 'bar' })
    expect(netArea(pieces[0])).toBeCloseTo(6000, 4)
    const bb = bounds(pieces[0].rings[0])
    expect(bb.minY).toBeCloseTo(0, 6)
    expect(bb.maxY).toBeCloseTo(60, 6)
  })

  it('bar puts the strip along the front edge in either winding', () => {
    const pieces = buildPieces(LOT_CW, LOT_CW, { ...BASE, shape: 'bar', frontEdges: [2] })
    expect(netArea(pieces[0])).toBeCloseTo(6000, 4)
    expect(bounds(pieces[0].rings[0]).maxY).toBeCloseTo(60, 6)
  })

  it('bar follows a rotated front edge', () => {
    const lot = rotate(LOT, 30)
    const pieces = buildPieces(lot, lot, { ...BASE, shape: 'bar' })
    expect(netArea(pieces[0])).toBeCloseTo(6000, 3)
  })

  it('L and U, depth 30', () => {
    const L = buildPieces(LOT, LOT, { ...BASE, shape: 'L', depthFt: 30 })
    expect(netArea(L[0])).toBeCloseTo(3000 + 6000 - 900, 4)
    const U = buildPieces(LOT, LOT, { ...BASE, shape: 'U', depthFt: 30 })
    expect(netArea(U[0])).toBeCloseTo(3000 + 12000 - 1800, 4)
  })

  it('courtyard, depth 40: 20,000 minus a 20x120 hole', () => {
    const pieces = buildPieces(LOT, LOT, { ...BASE, shape: 'courtyard', depthFt: 40 })
    const [outer, hole] = pieces[0].rings
    expect(pieces[0].rings).toHaveLength(2)
    expect(ringArea(outer)).toBeCloseTo(20000, 4)
    expect(ringArea(hole)).toBeCloseTo(2400, 4)
    expect(netArea(pieces[0])).toBeCloseTo(17600, 4)
  })

  it('podiumTower, 6 storeys: two 20,000 floors, four 7,200 floors centred', () => {
    const pieces = buildPieces(LOT, LOT, { ...BASE, shape: 'podiumTower', storeys: 6 })
    expect(pieces).toHaveLength(2)
    expect(pieces[0].floors).toBe(2)
    expect(netArea(pieces[0])).toBeCloseTo(20000, 4)
    expect(pieces[1].floors).toBe(4)
    expect(netArea(pieces[1])).toBeCloseTo(7200, 4)
    expect(pieces[1].base).toBeCloseTo(25, 9)
    const bb = bounds(pieces[1].rings[0])
    expect(bb.minX).toBeCloseTo(20, 6)
    expect(bb.maxX).toBeCloseTo(80, 6)
    expect(bb.minY).toBeCloseTo(40, 6)
    expect(bb.maxY).toBeCloseTo(160, 6)
  })

  it('does not mutate its inputs', () => {
    const lot = LOT.map((p) => [...p] as Pt)
    const controls = { ...BASE, shape: 'courtyard' as const, frontEdges: [0] }
    buildPieces(lot, lot, controls)
    expect(lot).toEqual(LOT)
    expect(controls.frontEdges).toEqual([0])
  })

  it('returns no pieces for zero storeys', () => {
    expect(buildPieces(LOT, LOT, { ...BASE, storeys: 0 })).toEqual([])
  })
})

describe('buildPieces: floors and uses', () => {
  it('a retail ground floor is its own piece', () => {
    const pieces = buildPieces(LOT, LOT, { ...BASE, groundUse: 'retail' })
    expect(pieces).toHaveLength(2)
    expect(pieces[0]).toMatchObject({ use: 'retail', floors: 1, base: 0, top: 15 })
    expect(pieces[1]).toMatchObject({ use: 'homes', floors: 4, base: 15, top: 55 })
  })

  it('step-back above floor 3 makes floors 4-5 10 ft shallower from the front', () => {
    const pieces = buildPieces(LOT, LOT, { ...BASE, stepBack: { aboveFloor: 3, distanceFt: 10 } })
    expect(pieces).toHaveLength(2)
    expect(pieces[0]).toMatchObject({ floors: 3, base: 0, top: 35 })
    expect(netArea(pieces[0])).toBeCloseTo(20000, 4)
    expect(pieces[1]).toMatchObject({ floors: 2, base: 35, top: 55 })
    expect(netArea(pieces[1])).toBeCloseTo(19000, 4)
    expect(bounds(pieces[1].rings[0]).minY).toBeCloseTo(10, 6)
  })

  it('step-back is measured from the block face, not the lot line', () => {
    const pieces = buildPieces(LOT, LOT, { ...BASE, shape: 'podiumTower', storeys: 6, stepBack: { aboveFloor: 4, distanceFt: 10 } })
    // Tower face sits 40 ft from the front; floors 5-6 step back to 50.
    const top = pieces[pieces.length - 1]
    expect(top.floors).toBe(2)
    expect(bounds(top.rings[0]).minY).toBeCloseTo(50, 6)
    expect(netArea(top)).toBeCloseTo(60 * 110, 4)
  })

  it('step-back on a corner lot steps back from both fronts', () => {
    const pieces = buildPieces(LOT, LOT, { ...BASE, frontEdges: [0, 1], stepBack: { aboveFloor: 3, distanceFt: 10 } })
    const top = pieces[pieces.length - 1]
    expect(netArea(top)).toBeCloseTo(90 * 190, 4)
    const bb = bounds(top.rings[0])
    expect(bb.minY).toBeCloseTo(10, 6)
    expect(bb.maxX).toBeCloseTo(90, 6)
  })

  it('drops floors the step-back removes entirely', () => {
    const pieces = buildPieces(LOT, LOT, { ...BASE, stepBack: { aboveFloor: 3, distanceFt: 500 } })
    expect(pieces.reduce((s, p) => s + p.floors, 0)).toBe(3)
  })
})

describe('buildPieces: keep the existing building', () => {
  const KEEP: Controls = { ...BASE, start: 'keep', storeys: 4, existing: { storeys: 2, areaSqFt: 30000 } }

  function floorsBy(pieces: Piece[], origin: Piece['origin']): number {
    return pieces.filter((p) => p.origin === origin).reduce((s, p) => s + p.floors, 0)
  }

  it('existing building first, two new floors on the same outline', () => {
    const pieces = buildPieces(LOT, LOT, KEEP)
    expect(pieces[0].origin).toBe('existing')
    expect(pieces[0].floors).toBe(2)
    expect(netArea(pieces[0])).toBeCloseTo(15000, 4)
    expect(floorsBy(pieces, 'existing')).toBe(2)
    expect(floorsBy(pieces, 'new')).toBe(2)
    const added = pieces.filter((p) => p.origin === 'new')
    expect(added).toHaveLength(1)
    expect(added[0].base).toBeCloseTo(25, 9)
    expect(netArea(added[0])).toBeCloseTo(15000, 4)
  })

  it('ignores the shape', () => {
    const pieces = buildPieces(LOT, LOT, { ...KEEP, shape: 'bar' })
    expect(totalFloorArea(pieces)).toBeCloseTo(60000, 3)
  })

  it('adds nothing when storeys do not exceed the existing building', () => {
    const pieces = buildPieces(LOT, LOT, { ...KEEP, storeys: 2 })
    expect(floorsBy(pieces, 'new')).toBe(0)
    expect(floorsBy(pieces, 'existing')).toBe(2)
  })

  it('applies the ground use to the existing first floor', () => {
    const pieces = buildPieces(LOT, LOT, { ...KEEP, groundUse: 'retail' })
    expect(pieces[0]).toMatchObject({ origin: 'existing', use: 'retail', floors: 1 })
    expect(pieces[1]).toMatchObject({ origin: 'existing', use: 'homes', floors: 1 })
    expect(floorsBy(pieces, 'new')).toBe(2)
  })

  it('caps the footprint at the lot area when the buildable area is the whole lot', () => {
    const pieces = buildPieces(LOT, LOT, { ...KEEP, existing: { storeys: 1, areaSqFt: 90000 } })
    expect(netArea(pieces[0])).toBeCloseTo(20000, 4)
  })

  it('caps the footprint at the buildable area, so the kept building stays inside the lot', () => {
    const buildable = buildableRing(LOT, { front: 10, side: 5, rear: 20 }, [0])
    if (!buildable) throw new Error('fixture has no buildable ring')
    const pieces = buildPieces(LOT, buildable, { ...KEEP, existing: { storeys: 1, areaSqFt: 90000 } })
    expect(netArea(pieces[0])).toBeCloseTo(ringArea(buildable), 4)
    pieces.forEach((p) => {
      const b = bounds(p.rings[0])
      expect(b.minX).toBeGreaterThanOrEqual(0 - 1e-6)
      expect(b.minY).toBeGreaterThanOrEqual(0 - 1e-6)
      expect(b.maxX).toBeLessThanOrEqual(100 + 1e-6)
      expect(b.maxY).toBeLessThanOrEqual(200 + 1e-6)
    })
  })

  it('clamps an absurd existing storey count to 40 before sizing the floor array', () => {
    const pieces = buildPieces(LOT, LOT, { ...KEEP, existing: { storeys: 1e9, areaSqFt: 30000 } })
    expect(floorsBy(pieces, 'existing')).toBe(40)
    expect(floorsBy(pieces, 'new')).toBe(0)
  })

  it('keeps the stated floor area when the storey count is clamped', () => {
    const pieces = buildPieces(LOT, LOT, { ...KEEP, existing: { storeys: 60, areaSqFt: 30000 } })
    expect(floorsBy(pieces, 'existing')).toBe(40)
    const keptArea = totalFloorArea(pieces.filter((p) => p.origin === 'existing'))
    expect(keptArea).toBeCloseTo(30000, 3)
  })

  it('behaves like empty when there is no existing building', () => {
    const keep = buildPieces(LOT, LOT, { ...BASE, start: 'keep', existing: null })
    expect(keep).toEqual(buildPieces(LOT, LOT, BASE))
  })
})

describe('envelopePiece', () => {
  it('returns null without a height limit', () => {
    expect(envelopePiece(LOT, null)).toBeNull()
  })

  it('wraps the buildable ring up to the height limit', () => {
    const env = envelopePiece(LOT, 60) as Piece
    expect(env).toMatchObject({ base: 0, top: 60 })
    expect(netArea(env)).toBeCloseTo(20000, 6)
  })
})
