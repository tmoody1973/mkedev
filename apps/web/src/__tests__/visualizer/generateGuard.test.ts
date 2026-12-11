import { describe, it, expect, vi } from 'vitest'
import { ConvexError } from 'convex/values'
import { runCapped } from '@convex/visualization/generate'

const ok = { ok: true } as const
describe('runCapped', () => {
  it('refuses a signed-out caller before reserving or calling', async () => {
    const reserve = vi.fn(), call = vi.fn(), release = vi.fn()
    await expect(runCapped({ userId: null, reserve, release, call })).rejects.toBeInstanceOf(ConvexError)
    expect(reserve).not.toHaveBeenCalled(); expect(call).not.toHaveBeenCalled()
  })
  it('does not call the model when the cap refuses, and shows the cap message', async () => {
    const call = vi.fn()
    const p = runCapped({ userId: 'u1', reserve: async () => ({ ok: false, reason: 'user', message: 'LIMIT' }), release: vi.fn(), call })
    await expect(p).rejects.toMatchObject({ data: { message: 'LIMIT' } })
    expect(call).not.toHaveBeenCalled()
  })
  it('releases the slot when the model call fails', async () => {
    const release = vi.fn(async () => {})
    await expect(runCapped({ userId: 'u1', reserve: async () => ok, release, call: async () => { throw new Error('boom') } })).rejects.toThrow('boom')
    expect(release).toHaveBeenCalledTimes(1)
  })
  it('rethrows the original error when releasing the slot also fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const E = new Error('model failed')
    const release = vi.fn(async () => { throw new Error('release failed') })
    await expect(runCapped({ userId: 'u1', reserve: async () => ok, release, call: async () => { throw E } })).rejects.toBe(E)
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
  it('keeps the slot on success', async () => {
    const release = vi.fn(async () => {})
    await expect(runCapped({ userId: 'u1', reserve: async () => ok, release, call: async () => 'img' })).resolves.toBe('img')
    expect(release).not.toHaveBeenCalled()
  })
})
