import { it, expect } from 'vitest'
import { classifyGeminiHttpError, classifyGeminiException, blockedFailure, GEMINI_USER_MESSAGES }
  from '../../../convex/lib/geminiErrors'

const body = (code: number, message: string): string => JSON.stringify({ error: { code, message } })

it('402 is out of credit: no retry, no fallback', () => {
  const f = classifyGeminiHttpError(402, body(402, 'Your prepayment credits are depleted.'))
  expect(f).toMatchObject({ kind: 'out_of_credit', retryable: false, tryFallback: false })
  expect(f.userMessage).toBe(GEMINI_USER_MESSAGES.out_of_credit)
})
it('429 with a billing message is out of credit, not rate limiting', () => {
  expect(classifyGeminiHttpError(429, body(429, 'Your prepayment credits are depleted.')).kind).toBe('out_of_credit')
})
it('plain 429 is rate limited and retryable', () => {
  expect(classifyGeminiHttpError(429, body(429, 'Resource exhausted'))).toMatchObject({ kind: 'rate_limited', retryable: true })
})
it('403 and invalid-key 400 are bad key', () => {
  expect(classifyGeminiHttpError(403, body(403, 'Permission denied')).kind).toBe('bad_key')
  expect(classifyGeminiHttpError(400, body(400, 'API key not valid. Please pass a valid API key.')).kind).toBe('bad_key')
})
it('404 moves to the fallback model without retrying', () => {
  expect(classifyGeminiHttpError(404, body(404, 'models/x is not found'))).toMatchObject({ kind: 'model_not_found', retryable: false, tryFallback: true })
})
it('an unexpected 400 moves to the fallback model', () => {
  expect(classifyGeminiHttpError(400, body(400, 'Thinking level MINIMAL is not supported'))).toMatchObject({ kind: 'unknown', tryFallback: true })
})
it('survives a non-JSON body', () => {
  const f = classifyGeminiHttpError(502, '<html><body>Bad Gateway</body></html>')
  expect(f).toMatchObject({ kind: 'server', status: 502, retryable: true })
})
it('caps detail at 500 characters', () => {
  expect(classifyGeminiHttpError(500, 'x'.repeat(2000)).detail.length).toBe(500)
})
it('a thrown fetch is a network failure', () => {
  expect(classifyGeminiException(new TypeError('fetch failed'))).toMatchObject({ kind: 'network', status: null, retryable: true })
  expect(classifyGeminiException('weird').kind).toBe('network')
})
it('blocked content has its own message', () => {
  expect(blockedFailure('SAFETY')).toMatchObject({ kind: 'blocked', tryFallback: true, userMessage: GEMINI_USER_MESSAGES.blocked })
})
it('a 429 quota message that mentions billing is a rate limit, not out of credit', () => {
  const f = classifyGeminiHttpError(429, body(429, 'You exceeded your current quota, please check your plan and billing details.'))
  expect(f).toMatchObject({ kind: 'rate_limited', retryable: true })
})
it('redacts key-shaped strings from detail', () => {
  const fakeKey = 'AIza' + 'x'.repeat(35)
  const f = classifyGeminiHttpError(403, body(403, `Consumer 'api_key:${fakeKey}' has been suspended`))
  expect(f.detail).not.toContain('AIza')
  expect(f.detail).toContain('[key]')
})
it('redacts the newer two-letters-and-a-dot key format too', () => {
  const fakeKey = 'AQ.' + 'x'.repeat(50)
  const f = classifyGeminiHttpError(403, body(403, `Consumer 'api_key:${fakeKey}' has been suspended`))
  expect(f.detail).not.toContain(fakeKey)
  expect(f.detail).toContain('[key]')
  const glued = classifyGeminiHttpError(403, body(403, `Consumer api_key_${fakeKey} has been suspended`))
  expect(glued.detail).not.toContain(fakeKey)
})
