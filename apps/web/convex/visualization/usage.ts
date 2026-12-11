import { v } from 'convex/values'
import { internalMutation, query } from '../_generated/server'
import type { DatabaseReader, DatabaseWriter } from '../_generated/server'
import type { Id } from '../_generated/dataModel'
import { ALL_USERS_KEY, capVerdict, chicagoDay } from '../lib/imageCap'
import type { CapVerdict } from '../lib/imageCap'
import { IMAGE_LIMITS } from '../lib/models'

interface ReservePlan {
  verdict: CapVerdict
  nextUser: number
  nextAll: number
}

// Pure: decide, and say what both counters become. Refused calls change nothing.
export function planReserve(userCount: number, allCount: number): ReservePlan {
  const verdict = capVerdict(userCount, allCount)
  return verdict.ok
    ? { verdict, nextUser: userCount + 1, nextAll: allCount + 1 }
    : { verdict, nextUser: userCount, nextAll: allCount }
}

async function findRow(ctx: { db: DatabaseReader }, userId: string, day: string) {
  return await ctx.db
    .query('imageUsage')
    .withIndex('by_user_day', (q) => q.eq('userId', userId).eq('day', day))
    .first()
}

async function writeCount(
  ctx: { db: DatabaseWriter },
  row: { _id: Id<'imageUsage'> } | null,
  userId: string,
  day: string,
  count: number,
): Promise<void> {
  if (row) await ctx.db.patch(row._id, { count })
  else await ctx.db.insert('imageUsage', { userId, day, count })
}

// Takes one slot for today (Chicago) from the person and from the everyone total.
// A Convex mutation is a transaction, so parallel calls cannot both pass at 29.
export const reserve = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, args): Promise<CapVerdict> => {
    const day = chicagoDay(Date.now())
    const userRow = await findRow(ctx, args.userId, day)
    const allRow = await findRow(ctx, ALL_USERS_KEY, day)
    const plan = planReserve(userRow?.count ?? 0, allRow?.count ?? 0)
    if (plan.verdict.ok) {
      await writeCount(ctx, userRow, args.userId, day, plan.nextUser)
      await writeCount(ctx, allRow, ALL_USERS_KEY, day, plan.nextAll)
    }
    return plan.verdict
  },
})

// Gives a slot back after a failed generation. `day` is the day it was reserved on,
// so a call that straddles midnight releases the right row. Never goes below 0.
export const release = internalMutation({
  args: { userId: v.string(), day: v.string() },
  handler: async (ctx, args): Promise<null> => {
    for (const key of [args.userId, ALL_USERS_KEY]) {
      const row = await findRow(ctx, key, args.day)
      if (row) await ctx.db.patch(row._id, { count: Math.max(0, row.count - 1) })
    }
    return null
  },
})

export const getMyUsage = query({
  args: {},
  handler: async (ctx): Promise<{ used: number; limit: number } | null> => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return null
    const row = await findRow(ctx, identity.subject, chicagoDay(Date.now()))
    return { used: row?.count ?? 0, limit: IMAGE_LIMITS.perUserPerDay }
  },
})
