import { describe, it, expect } from 'vitest'
import {
  normalizeDistrictCode,
  buildStandardsQuestion,
  parseStandards,
  shouldRefetch,
} from '@convex/visualization/districtStandards'

describe('normalizeDistrictCode', () => {
  it('trims and upper-cases', () => {
    expect(normalizeDistrictCode(' lb2 ')).toBe('LB2')
    expect(normalizeDistrictCode('RS6')).toBe('RS6')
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
