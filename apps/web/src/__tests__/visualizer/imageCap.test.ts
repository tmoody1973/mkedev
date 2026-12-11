import { describe, it, expect } from 'vitest'
import { chicagoDay, capVerdict } from '@convex/lib/imageCap'
import { IMAGE_LIMITS } from '@convex/lib/models'

describe('chicagoDay', () => {
  it('uses Chicago, not UTC: 03:00 UTC on Dec 11 is still Dec 10', () => {
    expect(chicagoDay(Date.UTC(2026, 11, 11, 3, 0))).toBe('2026-12-10')
  })
  it('rolls over at Chicago midnight (06:00 UTC in winter)', () => {
    expect(chicagoDay(Date.UTC(2026, 11, 11, 6, 0))).toBe('2026-12-11')
  })
  it('handles daylight time (05:00 UTC is midnight CDT)', () => {
    expect(chicagoDay(Date.UTC(2026, 6, 2, 4, 59))).toBe('2026-07-01')
    expect(chicagoDay(Date.UTC(2026, 6, 2, 5, 0))).toBe('2026-07-02')
  })
})
describe('capVerdict', () => {
  it('allows the 30th image and refuses the 31st', () => {
    expect(capVerdict(29, 0)).toEqual({ ok: true })
    expect(capVerdict(30, 30)).toMatchObject({ ok: false, reason: 'user' })
  })
  it('refuses everyone at the all-users ceiling', () => {
    expect(capVerdict(0, IMAGE_LIMITS.allUsersPerDay)).toMatchObject({ ok: false, reason: 'all' })
  })
  it('names the limit and the reset in the message', () => {
    const v = capVerdict(30, 30)
    expect(v.ok === false && v.message).toBe("You've reached today's limit of 30 images. It resets at midnight Central time.")
  })
})
