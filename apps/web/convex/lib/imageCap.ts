// Pure day and cap maths for the image visualizer. No Convex imports, so tests can load it.
import { IMAGE_LIMITS } from './models'

// Counter row key for the everyone-combined daily total.
export const ALL_USERS_KEY = '__all__'

const chicagoFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' })

// YYYY-MM-DD on the Chicago calendar (en-CA formats dates as ISO).
export function chicagoDay(nowMs: number): string {
  return chicagoFormat.format(new Date(nowMs))
}

export type CapVerdict =
  | { ok: true }
  | { ok: false; reason: 'user' | 'all'; message: string }

// The per-user check runs first so a person at their own limit sees their own message.
export function capVerdict(userCount: number, allCount: number): CapVerdict {
  if (userCount >= IMAGE_LIMITS.perUserPerDay) {
    return {
      ok: false,
      reason: 'user',
      message: `You've reached today's limit of ${IMAGE_LIMITS.perUserPerDay} images. It resets at midnight Central time.`,
    }
  }
  if (allCount >= IMAGE_LIMITS.allUsersPerDay) {
    return {
      ok: false,
      reason: 'all',
      message: 'The visualizer has reached its daily limit for everyone. It resets at midnight Central time.',
    }
  }
  return { ok: true }
}
