import { ConvexError } from 'convex/values'
import { GEMINI_USER_MESSAGES } from '../../convex/lib/geminiErrors'

// Plain message for the UI. Never returns raw err.message (it can hold server internals).
export function aiErrorMessage(err: unknown): string {
  if (err instanceof ConvexError) {
    const data: unknown = err.data
    if (typeof data === 'object' && data !== null && 'message' in data) {
      const message = (data as { message: unknown }).message
      if (typeof message === 'string') return message
    }
  }
  return GEMINI_USER_MESSAGES.unknown
}
