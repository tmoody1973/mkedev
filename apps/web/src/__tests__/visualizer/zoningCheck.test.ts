import { describe, it, expect } from 'vitest'
import { parseZoningCheck, buildZoningCheckPrompt } from '@convex/visualization/zoningCheck'

describe('parseZoningCheck', () => {
  it('reads plain JSON', () => {
    expect(parseZoningCheck('{"estimatedStories":3,"heightFits":"yes","setbacksFit":"unclear","summary":"Looks about three storeys."}'))
      .toEqual({ estimatedStories: 3, heightFits: 'yes', setbacksFit: 'unclear', summary: 'Looks about three storeys.' })
  })
  it('reads JSON inside a code fence', () => {
    expect(parseZoningCheck('```json\n{"estimatedStories":2,"heightFits":"no","setbacksFit":"yes","summary":"s"}\n```').heightFits).toBe('no')
  })
  it('degrades on prose instead of throwing', () => {
    expect(parseZoningCheck('I cannot tell from this picture.'))
      .toEqual({ estimatedStories: null, heightFits: 'unclear', setbacksFit: 'unclear', summary: 'I cannot tell from this picture.' })
  })
  it('coerces unknown values', () => {
    const r = parseZoningCheck('{"estimatedStories":"three","heightFits":"probably","setbacksFit":"yes","summary":"x"}')
    expect(r.estimatedStories).toBeNull(); expect(r.heightFits).toBe('unclear')
  })
  it('handles empty text', () => {
    expect(parseZoningCheck('').summary).toBe('The check could not read this image.')
  })
})
describe('buildZoningCheckPrompt', () => {
  it('states the limits it was given and asks for unclear when unsure', () => {
    const p = buildZoningCheckPrompt({ zoningDistrict: 'LB2', maxHeight: 45, setbacks: { front: 0, side: 0, rear: 10 } })
    expect(p).toContain('LB2'); expect(p).toContain('45'); expect(p).toContain('unclear')
  })
})
