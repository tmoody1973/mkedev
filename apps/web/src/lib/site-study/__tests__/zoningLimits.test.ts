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

describe('transcribed values', () => {
  const row = (code: string) => {
    const r = ZONING_LIMITS.find((x) => x.code === code)
    if (!r) throw new Error(`${code} missing`)
    return r
  }

  it('pins residential values', () => {
    expect(row('RT4').maxHeightFt).toBe(48)
    expect(row('RS2').maxCoveragePct).toBeNull()
    expect(row('RS2').note).toContain('additional 15%')
    expect(row('RS2').note).not.toContain('45%')
    expect(row('RM7').maxCoveragePct).toBe(85)
    expect(row('RM7').rearSetbackFt).toBe(10)
  })

  it('pins commercial and downtown values', () => {
    expect(row('LB2').maxHeightFt).toBe(60)
    for (const code of ['C9F(A)', 'C9G']) {
      const r = row(code)
      expect([r.frontSetbackFt, r.sideSetbackFt, r.rearSetbackFt], code).toEqual([0, 0, 0])
    }
    expect(row('C9A(A)').rearSetbackFt).toBe(10)
  })

  it('leaves industrial rows blank, with the across-the-street buffer in the note', () => {
    for (const code of ['IL1', 'IM', 'IH']) {
      const r = row(code)
      for (const k of NUMERIC) expect(r[k], `${code}.${k}`).toBeNull()
      expect(r.note).toContain('across a street or alley')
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
