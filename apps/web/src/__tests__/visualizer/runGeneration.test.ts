import { describe, it, expect, vi } from 'vitest'
import { runGeneration } from '@/lib/visualizer/runGeneration'

describe('runGeneration', () => {
  it('a rejected mask analysis creates no tiles and reports the error', async () => {
    const startOptions = vi.fn(() => 1)
    const onPrepareError = vi.fn()
    const finishOptions = vi.fn()
    await runGeneration({
      count: 3,
      describeMask: () => Promise.reject(new Error('boom')),
      generate: async () => 'IMG',
      startOptions,
      setOption: vi.fn(),
      finishOptions,
      onPrepareError,
    })
    expect(startOptions).not.toHaveBeenCalled()
    expect(finishOptions).not.toHaveBeenCalled()
    expect(onPrepareError).toHaveBeenCalledOnce()
  })

  it('tags every slot with the run id and finishes that run', async () => {
    const setOption = vi.fn()
    const finishOptions = vi.fn()
    await runGeneration({
      count: 2,
      describeMask: async () => 'left',
      generate: async (v, m) => `${m}${v}`,
      startOptions: () => 7,
      setOption,
      finishOptions,
      onPrepareError: vi.fn(),
    })
    expect(setOption).toHaveBeenCalledWith(0, { status: 'done', image: 'left0' }, 7)
    expect(setOption).toHaveBeenCalledWith(1, { status: 'done', image: 'left1' }, 7)
    expect(finishOptions).toHaveBeenCalledWith(7)
  })
})
