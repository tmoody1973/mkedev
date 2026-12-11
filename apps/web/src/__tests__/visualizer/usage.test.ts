import { describe, it, expect } from 'vitest'
import { planReserve } from '@convex/visualization/usage'

describe('planReserve', () => {
  it('increments both counters when allowed', () => {
    expect(planReserve(4, 100)).toEqual({ verdict: { ok: true }, nextUser: 5, nextAll: 101 })
  })
  it('three reservations in a row from 29 allow exactly one', () => {
    let user = 29, all = 29, allowed = 0
    for (let i = 0; i < 3; i++) {
      const r = planReserve(user, all)
      if (r.verdict.ok) allowed++
      user = r.nextUser; all = r.nextAll
    }
    expect(allowed).toBe(1)
    expect(user).toBe(30)
  })
  it('leaves counts unchanged when refused', () => {
    expect(planReserve(30, 30)).toMatchObject({ nextUser: 30, nextAll: 30 })
  })
})
