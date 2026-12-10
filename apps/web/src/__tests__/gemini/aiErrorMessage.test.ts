import { it, expect } from 'vitest'
import { ConvexError } from 'convex/values'
import { GEMINI_USER_MESSAGES } from '../../../convex/lib/geminiErrors'
import { aiErrorMessage } from '../../lib/aiErrorMessage'

it('returns the message from a ConvexError', () => {
  expect(aiErrorMessage(new ConvexError({ kind: 'out_of_credit', message: 'Out of credit.' }))).toBe('Out of credit.')
})
it('never leaks raw error text', () => {
  expect(aiErrorMessage(new Error('[CONVEX A(agents/zoning:chat)] Server Error Uncaught Error: at callGeminiWithRetry')))
    .toBe(GEMINI_USER_MESSAGES.unknown)
  expect(aiErrorMessage('nope')).toBe(GEMINI_USER_MESSAGES.unknown)
})
