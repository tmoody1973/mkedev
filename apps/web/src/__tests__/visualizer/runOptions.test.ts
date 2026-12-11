import { describe, it, expect, vi } from 'vitest'
import { runOptions } from '@/lib/visualizer/runOptions'
import type { OptionSlot } from '@/stores/visualizerStore'

describe('runOptions', () => {
  it('reports each slot independently and never rejects', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const slots: Record<number, OptionSlot> = {}
    await runOptions(
      3,
      async (v) => {
        if (v === 1) throw new Error('x')
        return v === 2 ? null : 'IMG'
      },
      (i, s) => {
        slots[i] = s
      },
    )
    expect(slots[0]).toEqual({ status: 'done', image: 'IMG' })
    expect(slots[1].status).toBe('failed')
    expect(slots[2]).toEqual({ status: 'failed', message: 'No image came back. Try again.' })
    expect(errSpy).toHaveBeenCalled()
    errSpy.mockRestore()
  })

  it('starts all calls before any finishes', async () => {
    let started = 0
    const gates: Array<() => void> = []
    const p = runOptions(
      3,
      () => {
        started++
        return new Promise<string>((r) => gates.push(() => r('I')))
      },
      () => {},
    )
    expect(started).toBe(3)
    gates.forEach((g) => g())
    await p
  })
})
