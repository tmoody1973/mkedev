import { describe, it, expect } from 'vitest'
import { ZONING_LIMITS, PLANNED_DEVELOPMENT_CODES, limitsFor } from '../zoningLimits'

const REQUIRED = [
  'RT4', 'RS6', 'RT3', 'RT2', 'RS5', 'RS4', 'LB2', 'RM1', 'RS3', 'RT1',
  'IL1', 'IM', 'C9A(A)', 'LB1', 'RM7', 'RS2', 'C9G', 'RM2', 'IH', 'C9F(A)',
]
const NUMERIC = [
  'maxHeightFt', 'maxStoreys', 'maxFar', 'maxCoveragePct',
  'frontSetbackFt', 'sideSetbackFt', 'rearSetbackFt',
] as const

describe('ZONING_LIMITS', () => {
  it('has each of the 20 required codes exactly once, and nothing else', () => {
    const codes = ZONING_LIMITS.map((r) => r.code)
    expect([...codes].sort()).toEqual([...REQUIRED].sort())
  })

  it('every row names a source', () => {
    for (const r of ZONING_LIMITS) expect(r.source.trim()).not.toBe('')
  })

  it('no numeric field is negative or NaN', () => {
    for (const r of ZONING_LIMITS) {
      for (const k of NUMERIC) {
        const v = r[k]
        if (v === null) continue
        expect(Number.isNaN(v), `${r.code}.${k}`).toBe(false)
        expect(v, `${r.code}.${k}`).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('maxCoveragePct is within 0-100 when set', () => {
    for (const r of ZONING_LIMITS) {
      if (r.maxCoveragePct === null) continue
      expect(r.maxCoveragePct).toBeGreaterThanOrEqual(0)
      expect(r.maxCoveragePct).toBeLessThanOrEqual(100)
    }
  })

  it('no row is checked yet', () => {
    for (const r of ZONING_LIMITS) {
      expect(r.checkedBy).toBeNull()
      expect(r.checkedOn).toBeNull()
    }
  })
})

describe('limitsFor', () => {
  it('normalises case and whitespace', () => {
    const hit = limitsFor(' lb2 ')
    expect(hit).not.toBeNull()
    expect(typeof hit).toBe('object')
    if (hit && typeof hit === 'object') {
      const row = ZONING_LIMITS.find((r) => r.code === 'LB2')
      expect(hit.source).toBe(row?.source)
    }
  })

  it('returns planned-development for PD', () => {
    expect(PLANNED_DEVELOPMENT_CODES).toEqual(['PD'])
    expect(limitsFor('PD')).toBe('planned-development')
    expect(limitsFor(' pd ')).toBe('planned-development')
  })

  it('returns null for an unknown code', () => {
    expect(limitsFor('ZZ9')).toBeNull()
  })

  it('gives every row the provenance draft, not yet checked', () => {
    for (const r of ZONING_LIMITS) {
      const hit = limitsFor(r.code)
      expect(hit && typeof hit === 'object' ? hit.provenance : hit, r.code).toBe('draft, not yet checked')
    }
  })

  it('returns only the Limits fields, not the row bookkeeping', () => {
    const hit = limitsFor('RT4')
    if (!hit || typeof hit !== 'object') throw new Error('RT4 missing')
    expect(Object.keys(hit.limits).sort()).toEqual([...NUMERIC, 'note'].sort())
  })
})
