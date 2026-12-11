import { describe, it, expect } from 'vitest'
import {
  normalizeDistrictCode,
  buildStandardsQuestion,
  parseStandards,
  shouldRefetch,
  standardsToKeep,
} from '@convex/visualization/districtStandards'

describe('normalizeDistrictCode', () => {
  it('trims and upper-cases', () => {
    expect(normalizeDistrictCode(' lb2 ')).toBe('LB2')
    expect(normalizeDistrictCode('RS6')).toBe('RS6')
  })
  it('accepts downtown codes written with brackets', () => {
    expect(normalizeDistrictCode('C9F(A)')).toBe('C9F(A)')
    expect(normalizeDistrictCode('c9a(b)')).toBe('C9A(B)')
  })
  it('rejects anything that is not a district code', () => {
    expect(normalizeDistrictCode('')).toBeNull()
    expect(normalizeDistrictCode('x')).toBeNull()
    expect(normalizeDistrictCode('LB2; DROP')).toBeNull()
    expect(normalizeDistrictCode('A'.repeat(30))).toBeNull()
  })
})

describe('buildStandardsQuestion', () => {
  it('names the code, the chapter and the JSON keys', () => {
    const q = buildStandardsQuestion('LB2')
    expect(q).toContain('percentage')
    expect(q).toContain('formula')
    for (const s of ['LB2', 'Chapter 295', 'maxHeight', 'maxStories', 'frontSetback', 'sideSetback', 'rearSetback', 'maxFAR', 'null']) {
      expect(q).toContain(s)
    }
  })
})

describe('parseStandards', () => {
  it('reads raw JSON and drops nulls', () => {
    expect(parseStandards('{"maxHeight":45,"maxStories":null,"frontSetback":0,"sideSetback":3,"rearSetback":20,"maxFAR":null}'))
      .toEqual({ maxHeight: 45, setbacks: { front: 0, side: 3, rear: 20 } })
  })
  it('reads fenced JSON', () => {
    expect(parseStandards('```json\n{"maxHeight":35}\n```')).toEqual({ maxHeight: 35 })
  })
  it('reads JSON inside prose and numeric strings', () => {
    expect(parseStandards('Per the code: {"maxHeight":"60 ft","maxStories":4,"maxFAR":"2.5"} [1]'))
      .toEqual({ maxHeight: 60, maxStories: 4, maxFAR: 2.5 })
  })
  it('needs all three setbacks', () => {
    expect(parseStandards('{"frontSetback":5,"sideSetback":3}')).toEqual({})
  })
  it('drops out-of-range values', () => {
    expect(parseStandards('{"maxHeight":-5,"maxStories":0,"maxFAR":"abc"}')).toEqual({})
    expect(parseStandards('{"maxHeight":99999}')).toEqual({})
    expect(parseStandards('{"frontSetback":0,"sideSetback":0,"rearSetback":900}')).toEqual({})
  })
  it('drops ranges, fractions, percentages and formulas', () => {
    for (const bad of ['45-60', '1/2', '20% of lot depth', 'greater of 10 or 15', '10 to 15', 'approx 40']) {
      expect(parseStandards(JSON.stringify({ maxHeight: bad }))).toEqual({})
    }
  })
  it('keeps plain numbers with an optional foot unit', () => {
    for (const ok of [45, '45', '45 ft', '45 feet', "45'", ' 45.5 ft ']) {
      expect(parseStandards(JSON.stringify({ maxHeight: ok })).maxHeight).toBe(typeof ok === 'number' ? ok : parseFloat(ok))
    }
  })
  it('accepts only bare numbers for storeys and FAR', () => {
    expect(parseStandards('{"maxStories":"3 ft","maxFAR":"2 or so"}')).toEqual({})
    expect(parseStandards('{"maxStories":"3","maxFAR":2.5}')).toEqual({ maxStories: 3, maxFAR: 2.5 })
  })
  it('drops the whole setbacks trio when one member is a formula', () => {
    expect(parseStandards('{"frontSetback":5,"sideSetback":3,"rearSetback":"20% of lot depth"}')).toEqual({})
  })
  it('never throws on junk', () => {
    for (const t of ['I could not find this district.', '', 'null', '[1]', '{bad']) {
      expect(parseStandards(t)).toEqual({})
    }
  })
})

describe('shouldRefetch', () => {
  const now = 1_000_000_000_000
  const HOUR = 60 * 60 * 1000
  it('fetches when nothing is cached', () => expect(shouldRefetch(null, now)).toBe(true))
  it('keeps a row with numbers forever', () => {
    expect(shouldRefetch({ maxHeight: 45, fetchedAt: now - 365 * 24 * HOUR }, now)).toBe(false)
  })
  it('retries an empty row only after 24 hours', () => {
    expect(shouldRefetch({ fetchedAt: now - HOUR }, now)).toBe(false)
    expect(shouldRefetch({ fetchedAt: now - 25 * HOUR }, now)).toBe(true)
  })
})

describe('standardsToKeep', () => {
  const parsed = { maxHeight: 45, setbacks: { front: 0, side: 0, rear: 0 } }
  it('keeps numbers the documents actually backed', () => {
    expect(standardsToKeep(parsed, ['Chapter 295 - Commercial Districts'], true)).toEqual({
      standards: parsed,
      sources: ['Chapter 295 - Commercial Districts'],
    })
  })
  it('drops numbers and sources when no document backed the answer', () => {
    expect(standardsToKeep(parsed, ['Chapter 295 - General Provisions'], false)).toEqual({ standards: {}, sources: [] })
    expect(standardsToKeep(parsed, ['Chapter 295 - General Provisions'], undefined)).toEqual({ standards: {}, sources: [] })
  })
})
