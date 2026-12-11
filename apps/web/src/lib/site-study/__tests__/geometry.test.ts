import { describe, it, expect } from 'vitest'
import {
  edgesOf,
  frameFor,
  insetRing,
  ringArea,
  ringToFeet,
  toFeet,
  toLngLat,
  type Pt,
} from '../geometry'
import type { LngLat } from '../types'

const RECT: Pt[] = [[0, 0], [100, 0], [100, 200], [0, 200]]
const RECT_CW: Pt[] = [...RECT].reverse()

describe('toFeet / toLngLat', () => {
  it('round-trips within 1e-9 degrees', () => {
    const outline: LngLat[] = [[-87.9065, 43.0389], [-87.9055, 43.0389], [-87.9055, 43.0396]]
    const frame = frameFor(outline)
    for (const p of outline) {
      const back = toLngLat(frame, toFeet(frame, p))
      expect(Math.abs(back[0] - p[0])).toBeLessThan(1e-9)
      expect(Math.abs(back[1] - p[1])).toBeLessThan(1e-9)
    }
  })

  it('puts the origin at the first vertex and scales latitude to feet', () => {
    const frame = frameFor([[-87.9, 43.0], [-87.9, 43.001]])
    expect(toFeet(frame, [-87.9, 43.0])).toEqual([0, 0])
    const [x, y] = toFeet(frame, [-87.9, 43.001])
    expect(x).toBeCloseTo(0, 6)
    expect(y).toBeCloseTo(364.567, 2)
  })
})

describe('ringToFeet', () => {
  it('drops the closing duplicate of a closed city outline', () => {
    const closed: LngLat[] = [[-87.9, 43.0], [-87.899, 43.0], [-87.899, 43.001], [-87.9, 43.001], [-87.9, 43.0]]
    const frame = frameFor(closed)
    expect(ringToFeet(frame, closed)).toHaveLength(4)
    expect(ringToFeet(frame, closed.slice(0, 4))).toHaveLength(4)
  })

  it('drops a wrap-around duplicate: [A,B,C,A,A] gives 3 points', () => {
    const o: LngLat[] = [[-87.9, 43.0], [-87.899, 43.0], [-87.899, 43.001], [-87.9, 43.0], [-87.9, 43.0]]
    expect(ringToFeet(frameFor(o), o)).toHaveLength(3)
  })

  it('drops consecutive duplicate points', () => {
    const dup: LngLat[] = [[-87.9, 43.0], [-87.899, 43.0], [-87.899, 43.0], [-87.899, 43.001], [-87.9, 43.0]]
    expect(ringToFeet(frameFor(dup), dup)).toHaveLength(3)
  })
})

describe('ringArea / edgesOf', () => {
  it('is 20,000 for a 100x200 rectangle in either winding', () => {
    expect(ringArea(RECT)).toBeCloseTo(20000, 6)
    expect(ringArea(RECT_CW)).toBeCloseTo(20000, 6)
  })

  it('returns one edge per vertex, closing back to the first point', () => {
    const edges = edgesOf(RECT)
    expect(edges).toHaveLength(4)
    expect(edges.map((e) => e.length)).toEqual([100, 200, 100, 200])
    expect(edges[3].a).toEqual([0, 200])
    expect(edges[3].b).toEqual([0, 0])
    expect(edges[2].index).toBe(2)
  })
})

describe('insetRing', () => {
  it('insets per edge: [10,5,20,5] on 100x200 gives 90x170', () => {
    const out = insetRing(RECT, [10, 5, 20, 5])
    expect(out).not.toBeNull()
    expect(ringArea(out as Pt[])).toBeCloseTo(15300, 0)
  })

  it('returns the same area for zero distances', () => {
    const out = insetRing(RECT, [0, 0, 0, 0])
    expect(ringArea(out as Pt[])).toBeCloseTo(20000, 6)
  })

  it('works for the opposite winding and keeps that winding', () => {
    const out = insetRing(RECT_CW, [10, 5, 20, 5])
    expect(out).not.toBeNull()
    expect(ringArea(out as Pt[])).toBeCloseTo(15300, 0)
    // reversed ring: distances follow the reversed edge order, so use the symmetric case
    const sym = insetRing(RECT_CW, [10, 10, 10, 10]) as Pt[]
    expect(ringArea(sym)).toBeCloseTo(80 * 180, 0)
    const signed = (r: Pt[]): number =>
      r.reduce((s, p, i) => s + (p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1]), 0)
    expect(signed(sym)).toBeLessThan(0)
  })

  it('does not mutate its input', () => {
    const copy = RECT.map((p) => [...p] as Pt)
    insetRing(RECT, [10, 5, 20, 5])
    expect(RECT).toEqual(copy)
  })

  it('returns null when the inset swallows the lot', () => {
    expect(insetRing(RECT, [60, 60, 60, 60])).toBeNull()
  })

  it('keeps a thin triangle at inset 10 and returns null at 14 (inradius ~13.95)', () => {
    const tri: Pt[] = [[0, 0], [30, 0], [15, 200]]
    const out = insetRing(tri, [10, 10, 10])
    expect(out).not.toBeNull()
    const area = ringArea(out as Pt[])
    expect(area).toBeGreaterThan(200)
    expect(area).toBeLessThan(280)
    expect(insetRing(tri, [14, 14, 14])).toBeNull()
  })

  it('returns null for bad input', () => {
    expect(insetRing(RECT, [1, 1, 1])).toBeNull()
    expect(insetRing([[0, 0], [10, 0]], [1, 1])).toBeNull()
  })

  it('shrinks an L-shaped concave lot and keeps it positive', () => {
    const L: Pt[] = [[0, 0], [100, 0], [100, 50], [50, 50], [50, 100], [0, 100]]
    const out = insetRing(L, [5, 5, 5, 5, 5, 5])
    expect(out).not.toBeNull()
    const area = ringArea(out as Pt[])
    expect(area).toBeGreaterThan(0)
    expect(area).toBeLessThan(ringArea(L))
  })

  it('returns null when a concave lot pinches and self-crosses', () => {
    // narrow 20ft neck: insetting 12 per side crosses the neck over
    const neck: Pt[] = [[0, 0], [100, 0], [100, 100], [60, 100], [60, 130], [40, 130], [40, 100], [0, 100]]
    expect(insetRing(neck, [12, 12, 12, 12, 12, 12, 12, 12])).toBeNull()
  })

  it('keeps a lot with a short clipped corner instead of refusing it', () => {
    const clipped: Pt[] = [[0, 0], [100, 0], [100, 195], [95, 200], [0, 200]]
    const out = insetRing(clipped, [10, 10, 10, 10, 10])
    expect(out).not.toBeNull()
    const area = ringArea(out as Pt[])
    expect(area).toBeGreaterThan(14350)
    expect(area).toBeLessThan(14450)
    for (const [x, y] of out as Pt[]) {
      expect(x).toBeGreaterThanOrEqual(10 - 1e-6)
      expect(x).toBeLessThanOrEqual(90 + 1e-6)
      expect(y).toBeGreaterThanOrEqual(10 - 1e-6)
      expect(y).toBeLessThanOrEqual(190 + 1e-6)
    }
  })

  it('returns null when every edge collapses', () => {
    expect(insetRing([[0, 0], [30, 0], [15, 200]], [20, 20, 20])).toBeNull()
  })

  it('handles a collinear vertex', () => {
    const r: Pt[] = [[0, 0], [50, 0], [100, 0], [100, 200], [0, 200]]
    expect(ringArea(insetRing(r, [10, 10, 10, 10, 10]) as Pt[])).toBeCloseTo(14400, 0)
  })

  it('uses the larger distance across a collinear vertex', () => {
    const r: Pt[] = [[0, 0], [50, 0], [100, 0], [100, 200], [0, 200]]
    const out = insetRing(r, [10, 20, 10, 10, 10]) as Pt[]
    expect(out).not.toBeNull()
    expect(ringArea(out)).toBeCloseTo(80 * 170, 0)
  })
})
