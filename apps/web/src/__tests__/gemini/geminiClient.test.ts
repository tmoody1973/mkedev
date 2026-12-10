import { it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MODELS } from '../../../convex/lib/models'
import { classifyGeminiHttpError, GEMINI_USER_MESSAGES } from '../../../convex/lib/geminiErrors'
import { callGemini, getGeminiApiKey, toConvexError, GeminiCallError } from '../../../convex/lib/geminiClient'

const sleep = async (): Promise<void> => {}

interface FakeCall { url: string; init: RequestInit }
function fakeFetch(responses: Response[]): { fetch: typeof fetch; calls: FakeCall[] } {
  const queue = [...responses]
  const calls: FakeCall[] = []
  const fetchFn: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init: init ?? {} })
    const next = queue.shift()
    if (!next) throw new Error('fakeFetch: no more queued responses')
    return next
  }
  return { fetch: fetchFn, calls }
}

let errorSpy: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test-key')
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); errorSpy.mockRestore() })

const ok = (text: string): Response =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 })
const err = (status: number, message: string): Response =>
  new Response(JSON.stringify({ error: { code: status, message } }), { status })
const pair = MODELS.reasoning
const body = { contents: [{ parts: [{ text: 'hi' }] }], generationConfig: { temperature: 0.2 } }

it('sends the key in a header, never in the URL', async () => {
  const f = fakeFetch([ok('hello')])
  await callGemini({ pair, body, fetchImpl: f.fetch, sleep })
  expect(f.calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent')
  expect(f.calls[0].url).not.toContain('key=')
  expect(new Headers(f.calls[0].init.headers).get('x-goog-api-key')).toBe('test-key')
})
it('raises MINIMAL to LOW for Neon and answers from Neon', async () => {
  const f = fakeFetch([ok('hello')])
  const r = await callGemini({ pair, body, thinking: 'MINIMAL', fetchImpl: f.fetch, sleep })
  expect(JSON.parse(f.calls[0].init.body as string).generationConfig.thinkingConfig.thinkingLevel).toBe('LOW')
  expect(r.modelUsed.id).toBe('gemini-4-neon')
  expect(f.calls).toHaveLength(1)
})
it('does not mutate the caller body', async () => {
  const f = fakeFetch([ok('hello')])
  await callGemini({ pair, body, thinking: 'HIGH', fetchImpl: f.fetch, sleep })
  expect(body.generationConfig).toEqual({ temperature: 0.2 })
})
it('strips thinking for models that take none', async () => {
  const f = fakeFetch([ok('img')])
  await callGemini({ pair: MODELS.image, body: { ...body, generationConfig: { thinkingConfig: { thinkingLevel: 'HIGH' } } }, thinking: 'HIGH', fetchImpl: f.fetch, sleep })
  expect(JSON.parse(f.calls[0].init.body as string).generationConfig.thinkingConfig).toBeUndefined()
})
it('out of credit: one call, then stops', async () => {
  const f = fakeFetch([err(402, 'Your prepayment credits are depleted.')])
  await expect(callGemini({ pair, body, fetchImpl: f.fetch, sleep })).rejects.toMatchObject({ failure: { kind: 'out_of_credit' } })
  expect(f.calls).toHaveLength(1)
})
it('404 on primary goes straight to fallback', async () => {
  const f = fakeFetch([err(404, 'not found'), ok('from fallback')])
  const r = await callGemini({ pair, body, fetchImpl: f.fetch, sleep })
  expect(r.modelUsed.id).toBe('gemini-3-flash-preview')
  expect(f.calls).toHaveLength(2)
})
it('retries 429 three times on primary before falling back', async () => {
  const f = fakeFetch([err(429, 'busy'), err(429, 'busy'), err(429, 'busy'), ok('late')])
  const r = await callGemini({ pair, body, fetchImpl: f.fetch, sleep })
  expect(f.calls.map((c) => c.url.includes('neon'))).toEqual([true, true, true, false])
  expect(r.modelUsed.id).toBe('gemini-3-flash-preview')
})
it('a blocked prompt reports blocked after both models decline', async () => {
  const blocked = (): Response => new Response(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 })
  const f = fakeFetch([blocked(), blocked()])
  await expect(callGemini({ pair, body, fetchImpl: f.fetch, sleep })).rejects.toMatchObject({ failure: { kind: 'blocked' } })
})
it('retries an empty 200 reply', async () => {
  const empty = new Response(JSON.stringify({ candidates: [{ content: { parts: [] } }] }), { status: 200 })
  const f = fakeFetch([empty, ok('second try')])
  const r = await callGemini({ pair, body, fetchImpl: f.fetch, sleep })
  expect(r.modelUsed.id).toBe('gemini-4-neon')
})
it('a thrown fetch ends as a network failure', async () => {
  const boom: typeof fetch = async () => { throw new TypeError('fetch failed') }
  await expect(callGemini({ pair, body, fetchImpl: boom, sleep })).rejects.toMatchObject({ failure: { kind: 'network' } })
})
it('a missing key is a bad-key failure', () => {
  vi.stubEnv('GEMINI_API_KEY', '')
  expect(() => getGeminiApiKey()).toThrowError(expect.objectContaining({ failure: expect.objectContaining({ kind: 'bad_key' }) }))
})
it('toConvexError carries only the plain message', () => {
  const e = toConvexError(new GeminiCallError(classifyGeminiHttpError(402, 'x')))
  expect(e.data).toEqual({ kind: 'out_of_credit', message: GEMINI_USER_MESSAGES.out_of_credit })
  expect(toConvexError(new Error('stack trace stuff')).data.kind).toBe('unknown')
})

it('logs nothing on a clean first-try primary success', async () => {
  await callGemini({ pair, body, fetchImpl: fakeFetch([ok('hello')]).fetch, sleep })
  expect(errorSpy).not.toHaveBeenCalled()
})
it('logs one line when it fell back, with no key in it', async () => {
  await callGemini({ pair, body, fetchImpl: fakeFetch([err(404, 'not found'), ok('fb')]).fetch, sleep })
  expect(errorSpy).toHaveBeenCalledTimes(1)
  const line = String(errorSpy.mock.calls[0][0])
  expect(line).toContain('gemini-3-flash-preview')
  expect(line).toContain('model_not_found')
  expect(line).not.toContain('test-key')
})
it('logs one failed line when out of credit, with no key in it', async () => {
  await expect(callGemini({ pair, body, fetchImpl: fakeFetch([err(402, 'depleted')]).fetch, sleep })).rejects.toBeDefined()
  expect(errorSpy).toHaveBeenCalledTimes(1)
  const line = String(errorSpy.mock.calls[0][0])
  expect(line).toContain('failed')
  expect(line).toContain('out_of_credit')
  expect(line).not.toContain('test-key')
})

const imageOnly = (json: { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: unknown }> } }> }): boolean =>
  (json.candidates?.[0]?.content?.parts ?? []).some((p) => p.inlineData !== undefined)
const textReply = (text: string, finishReason: string): Response =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason }] }), { status: 200 })

it('an image refusal with text parts is blocked and moves to the fallback without retrying', async () => {
  const f = fakeFetch([textReply("I can't edit that", 'IMAGE_SAFETY'), textReply("I can't edit that", 'IMAGE_SAFETY')])
  await expect(callGemini({ pair: MODELS.image, body, accept: imageOnly, fetchImpl: f.fetch, sleep }))
    .rejects.toMatchObject({ failure: { kind: 'blocked' } })
  expect(f.calls).toHaveLength(2)
})
it('a text-only reply that fails accept keeps its finishReason and text in the failure', async () => {
  const mk = (): Response => textReply('no picture here', 'STOP')
  const f = fakeFetch([mk(), mk(), mk(), mk(), mk(), mk()])
  const e = await callGemini({ pair: MODELS.image, body, accept: imageOnly, fetchImpl: f.fetch, sleep }).catch((x: unknown) => x)
  expect(e).toBeInstanceOf(GeminiCallError)
  const detail = (e as GeminiCallError).failure.detail
  expect(detail).toContain('STOP')
  expect(detail).toContain('no picture here')
  expect(f.calls).toHaveLength(6)
  const line = String(errorSpy.mock.calls[0][0])
  expect(line).toContain('empty:STOP')
  expect(line).not.toContain('test-key')
  expect(line).not.toContain('"contents"')
  expect(line).not.toContain('no picture here')
})
