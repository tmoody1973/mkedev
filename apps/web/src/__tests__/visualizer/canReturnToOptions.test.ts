import { describe, it, expect } from 'vitest'

import { canReturnToOptions } from '@/lib/visualizer/canReturnToOptions'
import type { OptionSlot } from '@/stores/visualizerStore'

const run: OptionSlot[] = [
  { status: 'done', image: 'A' },
  { status: 'done', image: 'B' },
  { status: 'failed', message: 'x' },
]

describe('canReturnToOptions', () => {
  it('is true when the picture on screen was chosen from this run', () => {
    expect(canReturnToOptions(run, ['A'])).toBe(true)
  })

  it('stays true after refining a picture chosen from this run', () => {
    expect(canReturnToOptions(run, ['B', 'B-refined'])).toBe(true)
  })

  it('is false for a picture that did not come from this run (a saved one opened from the gallery)', () => {
    expect(canReturnToOptions(run, ['saved-from-gallery'])).toBe(false)
  })

  it('is false when fewer than two options finished', () => {
    expect(canReturnToOptions([{ status: 'done', image: 'A' }, { status: 'pending' }], ['A'])).toBe(false)
  })

  it('is false with no history', () => {
    expect(canReturnToOptions(run, [])).toBe(false)
  })
})
