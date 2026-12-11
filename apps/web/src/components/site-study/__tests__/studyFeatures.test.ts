import { describe, expect, it } from 'vitest'
import { frontEdgeLines, piecesToFeatureCollection, STUDY_COLORS } from '../studyFeatures'
import type { Piece } from '@/lib/site-study/pieces'

const frame = { origin: [-87.9, 43.04] as [number, number] }
const square = [[0, 0], [100, 0], [100, 100], [0, 100]] as [number, number][]

const piece = (over: Partial<Piece> = {}): Piece => ({
  rings: [square],
  base: 0,
  top: 55,
  floors: 5,
  use: 'homes',
  origin: 'new',
  ...over,
})

describe('piecesToFeatureCollection', () => {
  it('makes one feature per piece plus one for the envelope', () => {
    const fc = piecesToFeatureCollection(frame, [piece(), piece({ use: 'retail' })], piece())
    expect(fc.features).toHaveLength(3)
    expect(fc.features.filter((f) => f.properties?.kind === 'envelope')).toHaveLength(1)
  })

  it('adds no envelope feature when the envelope is null', () => {
    const fc = piecesToFeatureCollection(frame, [piece()], null)
    expect(fc.features).toHaveLength(1)
    expect(fc.features[0].properties?.kind).toBe('block')
  })

  it('converts feet to metres', () => {
    const f = piecesToFeatureCollection(frame, [piece({ base: 10, top: 55 })], null).features[0]
    expect(f.properties?.height).toBeCloseTo(16.764, 3)
    expect(f.properties?.base).toBeCloseTo(3.048, 3)
  })

  it('closes rings and keeps holes as extra rings', () => {
    const hole = [[40, 40], [60, 40], [60, 60], [40, 60]] as [number, number][]
    const f = piecesToFeatureCollection(frame, [piece({ rings: [square, hole] })], null).features[0]
    expect(f.geometry.coordinates).toHaveLength(2)
    for (const ring of f.geometry.coordinates) expect(ring[0]).toEqual(ring[ring.length - 1])
    expect(f.geometry.coordinates[0]).toHaveLength(5)
  })

  it('colours existing pieces and each use', () => {
    const color = (p: Piece): unknown => piecesToFeatureCollection(frame, [p], null).features[0].properties?.color
    expect(color(piece({ origin: 'existing' }))).toBe(STUDY_COLORS.existing)
    expect(color(piece({ use: 'homes' }))).toBe(STUDY_COLORS.homes)
    expect(color(piece({ use: 'retail' }))).toBe(STUDY_COLORS.retail)
    expect(color(piece({ use: 'office' }))).toBe(STUDY_COLORS.office)
  })

  it('colours the envelope with the envelope colour', () => {
    const env = piecesToFeatureCollection(frame, [], piece()).features[0]
    expect(env.properties?.color).toBe(STUDY_COLORS.envelope)
  })
})

describe('frontEdgeLines', () => {
  it('has one line per front edge', () => {
    expect(frontEdgeLines(frame, square, [0, 2]).features).toHaveLength(2)
    expect(frontEdgeLines(frame, square, []).features).toHaveLength(0)
  })
  it('ignores indexes outside the lot', () => {
    expect(frontEdgeLines(frame, square, [9]).features).toHaveLength(0)
  })
})
