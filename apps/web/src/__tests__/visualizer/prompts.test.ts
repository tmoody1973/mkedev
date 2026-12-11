import { describe, it, expect } from 'vitest'
import { buildRefinePrompt, buildEnhancedPrompt } from '@convex/visualization/prompts'

describe('buildRefinePrompt', () => {
  it('carries the instruction and the keep-everything-else rule', () => {
    const p = buildRefinePrompt('make it brick')
    expect(p).toContain('make it brick')
    expect(p).toContain('Keep everything else in the image exactly as it is')
    expect(p).toContain('Match the existing perspective, lighting and scale')
  })
})
describe('buildEnhancedPrompt (moved, unchanged)', () => {
  it('still injects height and setbacks', () => {
    const p = buildEnhancedPrompt('townhomes', { maxHeight: 45, setbacks: { front: 10, side: 3, rear: 20 } }, '2140 N MLK Dr', undefined, 'street')
    expect(p).toContain('Maximum Height: 45 feet')
    expect(p).toContain('Setbacks: Front 10ft, Side 3ft, Rear 20ft')
    expect(p).toContain('2140 N MLK Dr')
  })
})
