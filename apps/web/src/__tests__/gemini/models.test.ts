import { describe, it, expect } from 'vitest'
import { MODELS, clampThinking } from '../../../convex/lib/models'

describe('MODELS', () => {
  it('uses Neon for reasoning and Nano Banana 3 for images', () => {
    expect(MODELS.reasoning.primary.id).toBe('deliberately-wrong')
    expect(MODELS.image.primary.id).toBe('gemini-nano-banana-3')
  })
  it('names no retired model anywhere', () => {
    const retired = ['gemini-3-pro-preview', 'gemini-2.0-flash', 'gemini-2.0-flash-exp',
      'gemini-2.5-flash-image-preview', 'gemini-2.5-flash-preview']
    const ids = Object.values(MODELS).flatMap((p) => [p.primary.id, p.fallback.id])
    expect(ids.filter((id) => retired.includes(id))).toEqual([])
  })
  it('keeps cached work off Neon, which cannot create caches', () => {
    expect(MODELS.cached.primary.id).not.toBe('gemini-4-neon')
  })
})

describe('clampThinking', () => {
  const neon = MODELS.reasoning.primary
  const flash = MODELS.bulk.primary
  const image = MODELS.image.primary
  it('raises MINIMAL to LOW on Neon', () => expect(clampThinking(neon, 'MINIMAL')).toBe('LOW'))
  it('raises NONE and garbage to the model minimum', () => {
    expect(clampThinking(neon, 'NONE')).toBe('LOW')
    expect(clampThinking(flash, 'banana')).toBe('MINIMAL')
  })
  it('passes allowed levels through', () => {
    expect(clampThinking(neon, 'HIGH')).toBe('HIGH')
    expect(clampThinking(flash, 'MINIMAL')).toBe('MINIMAL')
  })
  it('sends nothing when unrequested or unsupported', () => {
    expect(clampThinking(neon, undefined)).toBeUndefined()
    expect(clampThinking(image, 'HIGH')).toBeUndefined()
  })
})
