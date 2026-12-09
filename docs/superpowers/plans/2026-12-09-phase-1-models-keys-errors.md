# Phase 1: Current Models, One Key, Readable Errors, CI — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** MKE.dev runs on `gemini-4-neon` and `gemini-nano-banana-3` with every model name in one file, one API key name, plain-English failures, and a CI check.

**Architecture:** Three small shared modules in `apps/web/convex/lib/` (model settings, error translator, one Gemini caller with retry and fallback). Every Convex function that talks to Gemini imports them instead of carrying its own model names, key lookup and retry loop. Errors reach the browser as `ConvexError` so the message survives in production.

**Tech Stack:** Next.js 16.1.1, React 19.2.3, Convex ^1.31.4, TypeScript strict, Vitest (jsdom), pnpm 9.15.0, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-09-model-refresh-visualizer-design.md` (Phase 1 section plus "Corrections and calls after review"). Phases 2 and 3 get their own plans after this one lands, because they depend on what Task 6 learns about Nano Banana 3.

## Global Constraints

- Work on branch `refresh/phase-1-models`. Commit per task. **Do not push, open a PR, deploy to production Convex, or touch Vercel without Tarik saying so.** `npx convex dev` against the dev deployment is allowed.
- Do not touch `apps/web/convex/conversations.ts` (Tarik has an uncommitted change there). Never `git add -A`; add files by name.
- No package upgrades. No new dependencies.
- Voice keeps its model (`gemini-2.5-flash-native-audio-preview-12-2025`). Only its key lookup changes.
- TypeScript strict, no `any` (use `unknown` and narrow). Explicit return types on exports. No object mutation: build new objects.
- No `console.log` in new code. `console.error` only where a failure is being reported.
- Before writing against Convex, GitHub Actions or the Gemini API, look up current docs (Context7 MCP, or `npx ctx7@latest` if the MCP is down) and say in one line what was checked.
- Model facts verified live on 2026-12-09 with Tarik's key: `gemini-4-neon` accepts `thinkingConfig.thinkingLevel` of `LOW`, `MEDIUM`, `HIGH` and **rejects `MINIMAL` with HTTP 400**; accepts `systemInstruction` and `functionDeclarations`; does **not** list `createCachedContent`. `gemini-3-flash-preview` accepts `MINIMAL` and lists `createCachedContent`. Retired (absent from the model list): `gemini-3-pro-preview`, `gemini-2.0-flash`, `gemini-2.0-flash-exp`, `gemini-2.5-flash-image-preview`, `gemini-2.5-flash-preview`.
- Tests live under `apps/web/src/__tests__/` (Vitest only includes `src/**`; test files inside `convex/` would be deployed as functions).
- Run all commands from `apps/web` unless stated.

## Review Focus

Inputs the spec implies but would otherwise go untested. Each has a test in the task named.

1. **A quick question sends thinking level `MINIMAL` (or `NONE`) to Neon.** Expected: silently raised to `LOW`, answer comes from Neon, not the backup. Task 1 and Task 3.
2. **Out of credit.** Expected: one attempt, no retries, no fallback, the "out of credit" message. Not six slow tries ending in a vague failure. Task 2 and Task 3.
3. **Google returns a non-JSON error body** (an HTML 502 page). Expected: classified as a server problem, no crash while parsing. Task 2.
4. **HTTP 200 with no usable content** (blocked prompt, `finishReason: SAFETY`, empty parts). Expected: "declined" message for blocks; a retry for a plain empty reply. Task 3.
5. **Key missing from Convex.** Expected: the "key is missing" message on screen, not `undefined` in a request. Task 3.

---

### Task 0: Branch, install, baseline

**Files:** none changed.

- [ ] **Step 1:** `git -C ../.. switch -c refresh/phase-1-models`. Confirm `git -C ../.. status --short` still shows ` M apps/web/convex/conversations.ts` untouched.
- [ ] **Step 2:** `pnpm install` from the repo root. Expected: completes; `apps/web/node_modules/.bin/convex` exists.
- [ ] **Step 3:** Run `pnpm typecheck`, `pnpm test:run`, `pnpm lint`, `pnpm build`. Record pass/fail counts for each in `docs/superpowers/plans/phase-1-baseline.md`. The app has sat for ten months; failures that exist **before** any change are baseline, not ours. Do not fix them in this task. If `build` or `typecheck` fails at baseline, stop and report to Tarik before continuing: CI in Task 8 cannot go green on a red baseline, and fixing it is a scope decision.
- [ ] **Step 4:** Commit the baseline file. `git add docs/superpowers/plans/phase-1-baseline.md && git commit -m "chore: record pre-refresh baseline"`

---

### Task 1: Model settings file

**Files:**
- Create: `apps/web/convex/lib/models.ts` (no `"use node"`; plain constants, importable from both Convex runtimes and from `src/`)
- Test: `apps/web/src/__tests__/gemini/models.test.ts`

**Interfaces — Produces:**

```ts
export type ThinkingLevel = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH'
export interface ModelSpec { readonly id: string; readonly label: string; readonly minThinking: ThinkingLevel | null }
export interface ModelPair { readonly primary: ModelSpec; readonly fallback: ModelSpec }
export const MODELS: {
  readonly reasoning: ModelPair  // chat, document analysis, site analysis
  readonly image: ModelPair      // visualizer
  readonly bulk: ModelPair       // classify, ingestion, RAG
  readonly cached: ModelPair     // contextCache.ts only: needs createCachedContent
}
export function clampThinking(model: ModelSpec, requested: string | undefined): ThinkingLevel | undefined
```

Values (ids exact, labels are what the UI shows):

| key | primary id / label / minThinking | fallback id / label / minThinking |
|---|---|---|
| `reasoning` | `gemini-4-neon` / `Gemini 4 Neon` / `LOW` | `gemini-3-flash-preview` / `Gemini 3 Flash` / `MINIMAL` |
| `image` | `gemini-nano-banana-3` / `Nano Banana 3` / `null` | `gemini-3-pro-image-preview` / `Nano Banana Pro` / `null` |
| `bulk` | `gemini-3-flash-preview` / `Gemini 3 Flash` / `MINIMAL` | `gemini-2.5-flash` / `Gemini 2.5 Flash` / `null` |
| `cached` | `gemini-3-flash-preview` / `Gemini 3 Flash` / `MINIMAL` | `gemini-2.5-flash` / `Gemini 2.5 Flash` / `null` |

`clampThinking` rules: `minThinking === null` → `undefined` (send no thinking setting). `requested` undefined → `undefined`. `requested` not one of the four levels (including `"NONE"`) → the model's `minThinking`. A valid level below `minThinking` (order `MINIMAL < LOW < MEDIUM < HIGH`) → `minThinking`. Otherwise the requested level.

- [ ] **Step 1: Write the failing tests**

```ts
import { MODELS, clampThinking } from '../../../convex/lib/models'

describe('MODELS', () => {
  it('uses Neon for reasoning and Nano Banana 3 for images', () => {
    expect(MODELS.reasoning.primary.id).toBe('gemini-4-neon')
    expect(MODELS.image.primary.id).toBe('gemini-nano-banana-3')
  })
  it('names no retired model anywhere', () => {
    const retired = ['gemini-3-pro-preview', 'gemini-2.0-flash', 'gemini-2.0-flash-exp',
      'gemini-2.5-flash-image-preview', 'gemini-2.5-flash-preview']
    const ids = Object.values(MODELS).flatMap((p) => [p.primary.id, p.fallback.id])
    expect(ids.filter((id) => retired.includes(id))).toEqual([])
  })
  it('keeps cached work off Neon, which cannot create caches', () => {
    expect(MODELS.cached.primary.id).not.toBe('gemini-4-neon')
  })
})

describe('clampThinking', () => {
  const neon = MODELS.reasoning.primary
  const flash = MODELS.bulk.primary
  const image = MODELS.image.primary
  it('raises MINIMAL to LOW on Neon', () => expect(clampThinking(neon, 'MINIMAL')).toBe('LOW'))
  it('raises NONE and garbage to the model minimum', () => {
    expect(clampThinking(neon, 'NONE')).toBe('LOW')
    expect(clampThinking(flash, 'banana')).toBe('MINIMAL')
  })
  it('passes allowed levels through', () => {
    expect(clampThinking(neon, 'HIGH')).toBe('HIGH')
    expect(clampThinking(flash, 'MINIMAL')).toBe('MINIMAL')
  })
  it('sends nothing when unrequested or unsupported', () => {
    expect(clampThinking(neon, undefined)).toBeUndefined()
    expect(clampThinking(image, 'HIGH')).toBeUndefined()
  })
})
```

- [ ] **Step 2:** `pnpm vitest run src/__tests__/gemini/models.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement `models.ts` per the table and rules. `as const` on `MODELS`.
- [ ] **Step 4:** Same command → PASS (7 tests).
- [ ] **Step 5:** `git add convex/lib/models.ts src/__tests__/gemini/models.test.ts && git commit -m "feat: add single model settings file"`

---

### Task 2: Error translator

**Files:**
- Create: `apps/web/convex/lib/geminiErrors.ts` (no `"use node"`)
- Test: `apps/web/src/__tests__/gemini/geminiErrors.test.ts`

**Interfaces — Produces:**

```ts
export type GeminiErrorKind =
  | 'out_of_credit' | 'rate_limited' | 'bad_key' | 'model_not_found'
  | 'blocked' | 'server' | 'network' | 'unknown'
export interface GeminiFailure {
  readonly kind: GeminiErrorKind
  readonly status: number | null
  readonly userMessage: string   // from GEMINI_USER_MESSAGES
  readonly retryable: boolean    // try the same model again
  readonly tryFallback: boolean  // move to the next model
  readonly detail: string        // raw text, max 500 chars, for logs only
}
export const GEMINI_USER_MESSAGES: Readonly<Record<GeminiErrorKind, string>>
export function classifyGeminiHttpError(status: number, bodyText: string): GeminiFailure
export function classifyGeminiException(err: unknown): GeminiFailure  // fetch threw
export function blockedFailure(reason: string): GeminiFailure
```

Exact copy for `GEMINI_USER_MESSAGES`:

| kind | message |
|---|---|
| `out_of_credit` | `The AI service is out of credit. The site owner needs to top up the Google AI account.` |
| `rate_limited` | `The AI service is busy right now. Wait a minute and try again.` |
| `bad_key` | `The AI service key is missing or not accepted. The site owner needs to check the key.` |
| `model_not_found` | `The AI model this feature uses is no longer available.` |
| `blocked` | `The AI declined this request. Try rephrasing it.` |
| `server` | `Google's AI service had a problem. Try again in a moment.` |
| `network` | `Couldn't reach the AI service. Check your connection and try again.` |
| `unknown` | `Something went wrong talking to the AI service. Try again.` |

Classification (first match wins; "message" is `error.message` if the body parses as JSON, else the raw body):

| condition | kind | retryable | tryFallback |
|---|---|---|---|
| status 402, or message matches `/prepayment credits|billing/i` | `out_of_credit` | false | false |
| status 401 or 403, or message matches `/API key not valid|API_KEY_INVALID/i` | `bad_key` | false | false |
| status 429 | `rate_limited` | true | true |
| status 404 | `model_not_found` | false | true |
| status >= 500 | `server` | true | true |
| any other status | `unknown` | false | true |
| `classifyGeminiException` (any thrown value) | `network` | true | true |
| `blockedFailure` | `blocked` | false | true |

`tryFallback: true` on `unknown` preserves today's behavior (an unexpected 400 on one model moves to the next). `tryFallback: true` on `rate_limited`, `server`, `network` means "after same-model retries run out".

- [ ] **Step 1: Write the failing tests**

```ts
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
```

- [ ] **Step 2:** `pnpm vitest run src/__tests__/gemini/geminiErrors.test.ts` → FAIL.
- [ ] **Step 3:** Implement per the tables.
- [ ] **Step 4:** Same command → PASS (10 tests).
- [ ] **Step 5:** `git add convex/lib/geminiErrors.ts src/__tests__/gemini/geminiErrors.test.ts && git commit -m "feat: translate Gemini failures into plain messages"`

---

### Task 3: One Gemini caller

**Files:**
- Create: `apps/web/convex/lib/geminiClient.ts` (no `"use node"`; uses only `fetch`)
- Create: `apps/web/src/lib/aiErrorMessage.ts`
- Test: `apps/web/src/__tests__/gemini/geminiClient.test.ts`, `apps/web/src/__tests__/gemini/aiErrorMessage.test.ts`

**Interfaces:**
- Consumes: `ModelPair`, `ModelSpec`, `clampThinking` (Task 1); `GeminiFailure`, `classifyGeminiHttpError`, `classifyGeminiException`, `blockedFailure`, `GEMINI_USER_MESSAGES` (Task 2).
- Produces:

```ts
// convex/lib/geminiClient.ts
export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'
export class GeminiCallError extends Error { readonly failure: GeminiFailure }
export function getGeminiApiKey(): string             // reads process.env.GEMINI_API_KEY only; throws GeminiCallError(bad_key) if empty
export function geminiHeaders(apiKey: string): Record<string, string>  // { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }
export interface GeminiPart { text?: string; inlineData?: { mimeType: string; data: string }; functionCall?: { name: string; args: Record<string, unknown> }; thoughtSignature?: string }
export interface GeminiResponseJson {
  candidates?: Array<{ content?: { role?: string; parts?: GeminiPart[] }; finishReason?: string }>
  promptFeedback?: { blockReason?: string }
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number; thoughtsTokenCount?: number }
}
export interface GeminiAttemptInfo { model: string; attempt: number; ok: boolean; status: number | null; ms: number }
export interface GeminiCallOptions {
  pair: ModelPair
  body: Record<string, unknown>          // never mutated
  thinking?: string                      // requested level; clamped per model
  retriesPerModel?: number               // default 3
  baseDelayMs?: number                   // default 1000; delay = baseDelayMs * attempt
  accept?: (json: GeminiResponseJson) => boolean  // default: first candidate has at least one part
  onAttempt?: (info: GeminiAttemptInfo) => void   // tracing hook
  fetchImpl?: typeof fetch               // tests
  sleep?: (ms: number) => Promise<void>  // tests
}
export async function callGemini(opts: GeminiCallOptions): Promise<{ json: GeminiResponseJson; modelUsed: ModelSpec }>
export function toConvexError(err: unknown): ConvexError<{ kind: GeminiErrorKind; message: string }>

// src/lib/aiErrorMessage.ts
export function aiErrorMessage(err: unknown): string
```

Behavior of `callGemini`: for `primary` then `fallback`; for attempt 1..`retriesPerModel`: POST `${GEMINI_API_BASE}/models/${model.id}:generateContent` with `geminiHeaders`. The key is never in the URL and never logged. Body per attempt is a new object: if `clampThinking(model, opts.thinking)` is defined, `generationConfig.thinkingConfig.thinkingLevel` is set to it; if it is `undefined`, any `thinkingConfig` is removed from `generationConfig`. On non-OK: classify; `!retryable && !tryFallback` → throw `GeminiCallError` now; `retryable` and attempts remain → sleep, retry; else go to next model if `tryFallback`. On OK: `promptFeedback.blockReason` set, or `finishReason` of `SAFETY`/`RECITATION`/`BLOCKED` with no parts → `blockedFailure`, go to next model. `accept(json)` true → return. Otherwise (empty reply) retry. Fetch throws → `classifyGeminiException`, retry. Both models exhausted → throw `GeminiCallError` with the **last** failure.

`toConvexError`: `GeminiCallError` → `new ConvexError({ kind: failure.kind, message: failure.userMessage })`; anything else → `{ kind: 'unknown', message: GEMINI_USER_MESSAGES.unknown }`. Look up `ConvexError` in current Convex docs first: confirm `err.data` reaches the client in production.

`aiErrorMessage`: if `err instanceof ConvexError` and `err.data` is an object with a string `message` → that string. Otherwise the `unknown` message text (import the constant from `convex/lib/geminiErrors`). Never returns `err.message` raw.

- [ ] **Step 1: Write the failing tests.** Build a `fakeFetch(responses)` helper that returns queued `Response` objects and records `(url, init)` calls; pass `sleep: async () => {}`.

```ts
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
  expect(JSON.parse(f.calls[0].init.body).generationConfig.thinkingConfig.thinkingLevel).toBe('LOW')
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
  expect(JSON.parse(f.calls[0].init.body).generationConfig.thinkingConfig).toBeUndefined()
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
```

Use `vi.stubEnv('GEMINI_API_KEY', 'test-key')` in `beforeEach` and `vi.unstubAllEnvs()` in `afterEach`.

`aiErrorMessage.test.ts`:

```ts
it('returns the message from a ConvexError', () => {
  expect(aiErrorMessage(new ConvexError({ kind: 'out_of_credit', message: 'Out of credit.' }))).toBe('Out of credit.')
})
it('never leaks raw error text', () => {
  expect(aiErrorMessage(new Error('[CONVEX A(agents/zoning:chat)] Server Error Uncaught Error: at callGeminiWithRetry')))
    .toBe(GEMINI_USER_MESSAGES.unknown)
  expect(aiErrorMessage('nope')).toBe(GEMINI_USER_MESSAGES.unknown)
})
```

- [ ] **Step 2:** `pnpm vitest run src/__tests__/gemini/` → new tests FAIL.
- [ ] **Step 3:** Implement `geminiClient.ts` and `aiErrorMessage.ts`.
- [ ] **Step 4:** Same command → PASS (Tasks 1–3: 31 tests).
- [ ] **Step 5:** `pnpm typecheck` → no new errors versus baseline.
- [ ] **Step 6:** Commit both source files and both test files: `feat: add shared Gemini caller with retry, fallback and plain errors`

---

### Task 4: Chat on Neon

**Files:**
- Modify: `apps/web/convex/agents/zoning.ts` (model constants `:42-43`, key lookup `:413-418`, `callGeminiWithRetry` `:460-530`, thinking resolution `:620-623`, trace metadata `:595,636`, call site `:715-720`)
- Modify: `apps/web/src/hooks/useZoningAgent.ts:931-941`

**Interfaces — Consumes:** `MODELS.reasoning`, `callGemini`, `toConvexError`, `getGeminiApiKey` (Task 3); `aiErrorMessage` (Task 3).

- [ ] **Step 1:** In `zoning.ts`, delete `PRIMARY_MODEL`, `FALLBACK_MODEL`, the local `getGeminiApiKey` and `callGeminiWithRetry`. Replace the call at `:715` with `callGemini({ pair: MODELS.reasoning, body: requestBody, thinking: args.thinkingLevel ?? 'LOW', retriesPerModel: <the existing maxRetries value>, onAttempt })`. Remove `thinkingConfig` from the hand-built request body (the caller sets it) and delete the `validThinkingLevels` block at `:620-623`. Trace metadata reads `MODELS.reasoning.primary.id`; the span's `model` field uses the returned `modelUsed.id`. `onAttempt` feeds the existing Opik span (the file already imports the tracer).
- [ ] **Step 2:** Wrap the handler's model call so a `GeminiCallError` is logged with `failure.detail` via `console.error` and rethrown as `toConvexError(err)`. The existing `"No text response from Gemini"` (`:1331`) and `"Max tool calls exceeded"` (`:1334`) throws become `ConvexError` with kind `unknown` and messages `The AI didn't produce an answer. Try asking again.` and `That question needed too many lookups. Try a narrower question.`
- [ ] **Step 3:** In `useZoningAgent.ts:931-941`, the error bubble's content becomes `aiErrorMessage(err)` with no "I encountered an error:" prefix and no ". Please try again." suffix (the messages already say what to do). `setError` gets the same string.
- [ ] **Step 4:** `pnpm typecheck` and `pnpm test:run` → no new failures versus baseline. If `src/__tests__/chat/ChatPanel.test.tsx` asserts the old error wording, update the assertion to the new text.
- [ ] **Step 5: Live check on dev.** `npx convex dev` (pushes to the dev deployment), `pnpm dev`, sign in, ask "What can I build at 500 N Water St?". Expected: an answer; the Convex log for `agents/zoning:chat` shows a call to `gemini-4-neon` and no fallback. Then ask a one-liner the client rates as a quick lookup ("What is RT4?"): expected, still Neon, no 400 in the log.
- [ ] **Step 6: Forced failure.** In the Convex dashboard for the **dev** deployment, temporarily set `GEMINI_API_KEY` to `bad`. Ask a question. Expected on screen, exactly: `The AI service key is missing or not accepted. The site owner needs to check the key.` Restore the key. (If the implementer cannot reach the dashboard, ask Tarik to do the two edits; do not print or copy the real key.)
- [ ] **Step 7:** `git add convex/agents/zoning.ts src/hooks/useZoningAgent.ts` (+ the test file if changed) `&& git commit -m "feat: run chat on Gemini 4 Neon with readable errors"`

---

### Task 5: Document analyzer

**Files:**
- Modify: `apps/web/convex/documents/classify.ts` (`:20-24` constants, `:47` key, `:176-214` loop)
- Modify: `apps/web/convex/documents/analyze.ts` (`:34-35` constants, `:116` key, `:620` thinking, `:653` fetch, error text `:811-835`)

**Interfaces — Consumes:** `MODELS.bulk` (classify), `MODELS.reasoning` (analyze), `callGemini`, `toConvexError`.

- [ ] **Step 1:** `classify.ts`: replace the model constants, key read and retry loop with `callGemini({ pair: MODELS.bulk, body, thinking: 'MINIMAL', retriesPerModel: 3, baseDelayMs: 2000 })`. Delete the `currentModel.includes("pro")` branch at `:180-181`; the clamp replaces it.
- [ ] **Step 2:** `analyze.ts`: same, with `pair: MODELS.reasoning` and `thinking: 'HIGH'`. Where the code stores an error string on the document record (`:811-835`), store `failure.userMessage` when the error is a `GeminiCallError`, otherwise the `unknown` message; log `failure.detail` with `console.error`. The card already displays that stored string, so this is what makes it readable.
- [ ] **Step 3:** Both files are `"use node"`. Confirm `pnpm typecheck` passes and `npx convex dev` pushes without a bundling error (a non-node `lib` file imported by a node file is fine; the reverse is not).
- [ ] **Step 4: Live check on dev.** Upload one PDF from `data/zoning-code-pdfs/` through the chat's upload panel. Expected: classified, then a compliance report card. Convex logs show `gemini-3-flash-preview` for classify and `gemini-4-neon` for analyze.
- [ ] **Step 5:** Commit both files: `feat: move document analysis to shared Gemini caller`

---

### Task 6: Visualizer on Nano Banana 3

**Files:**
- Modify: `apps/web/convex/visualization/generate.ts` (constants `:10-12`, key `:258-264`, loop `:328-461`; delete dead `save` `:468-518`, `getGallery` `:523-541`, `deleteVisualization` `:546-570`)
- Modify: `apps/web/convex/visualization/analyze.ts` (constants `:11-12`, key `:139`, thinking `:199`, fetch `:233`)
- Modify: `apps/web/src/components/visualizer/SiteVisualizer.tsx:296-299`
- Modify: `apps/web/src/components/visualizer/PromptInput.tsx` (where the `generate` and `analyzeSite` actions' errors are caught, near `:147-149`)

**Interfaces — Consumes:** `MODELS.image`, `MODELS.reasoning`, `callGemini`, `toConvexError`, `aiErrorMessage`.

- [ ] **Step 1:** Before deleting, prove the three exports are dead: `grep -rn "visualization.generate.save\|visualization.generate.getGallery\|visualization.generate.deleteVisualization" src convex` → no matches. (Verified 2026-12-09: the client uses `api.visualization.gallery.*`.) If anything matches, keep that export and report.
- [ ] **Step 2:** `generate.ts`: delete the three dead exports and their unused imports (`mutation`, `Id`). Replace constants, key read and both loops with `callGemini({ pair: MODELS.image, body: requestBody, retriesPerModel: 3, baseDelayMs: 3000, accept })` where `accept` is "some part of the first candidate has `inlineData`". Remove every `console.log`, including the one printing the key length at `:264`. Return shape stays `{ success, generatedImageBase64, enhancedPrompt, responseText, generationTimeMs, modelUsed }` with `modelUsed` now `modelUsed.id`. The request body is otherwise unchanged in this phase (same `responseModalities`, no size setting; 2K is Phase 2).
- [ ] **Step 3:** `visualization/analyze.ts`: `callGemini({ pair: MODELS.reasoning, body, thinking: 'MEDIUM', retriesPerModel: 3 })`. This file is `"use node"` and currently has no tracing: add the same Opik trace pattern `zoning.ts` uses (`createTraceManager`, one trace named `site-analysis`, `onAttempt` feeding a span, `endTrace` on both paths).
- [ ] **Step 4:** Both actions rethrow `toConvexError(err)`. In `PromptInput.tsx`, the caught error text passed to the store's generation/analysis error setter becomes `aiErrorMessage(err)`.
- [ ] **Step 5:** `SiteVisualizer.tsx:296-299`: the two wait lines become `` `Analyzing site with ${MODELS.reasoning.primary.label}...` `` and `` `Generating visualization with ${MODELS.image.primary.label}...` `` (import `MODELS` from `@/../convex/lib/models` or the relative path the repo already uses for convex imports).
- [ ] **Step 6:** `pnpm typecheck`, `pnpm test:run` → no new failures.
- [ ] **Step 7: Live check on dev. This step spends money: about $0.03–$0.05 for one image.** Open the visualizer, upload any site photo, prompt `Modern townhomes with front porches`, no mask. Expected: an image returns; Convex log shows `gemini-nano-banana-3`. Then repeat once with a painted mask (another ~$0.05): expected, an image that changes the masked area. Write what happened, including the returned image's pixel size and the seconds it took, into `docs/superpowers/plans/phase-1-nano-banana-3-notes.md`. If Nano Banana 3 returns 400 for the existing body, read the error, check Google's image-generation docs for the current request shape, fix the body, and record the difference in the notes file. Phase 2's plan is written from these notes.
- [ ] **Step 8:** Run Analyze mode once on the same photo. Expected: an analysis result; log shows `gemini-4-neon`.
- [ ] **Step 9:** Commit the four source files and the notes file: `feat: run visualizer on Nano Banana 3 and site analysis on Neon`

---

### Task 7: Everything else that names a model or reads the key

**Files (Convex — full treatment: settings file, `getGeminiApiKey()`, key in header):**
- `apps/web/convex/agents/contextCache.ts` (`:25-26` models → `MODELS.cached`; `:61` key; `?key=` at `:231,299,461`)
- `apps/web/convex/ingestion/rag.ts` (`:17` → `MODELS.bulk.primary.id`; `:166` key; `?key=` `:358`)
- `apps/web/convex/ingestion/ragV2.ts` (`:24-25` → `MODELS.bulk`; `:147` key; `?key=` `:54,828`)
- `apps/web/convex/ingestion/gemini.ts` (`:432,511` → `MODELS.bulk.primary.id`; `:57` key; `?key=` `:76,116,157,268,436,532`)
- `apps/web/convex/ingestion/fileSearchStores.ts` (`:38` key; `?key=` `:306,379,475,581,634`)
- `apps/web/convex/gemini.ts` (`:40` key only; model at `:56` untouched — voice)

**Files (name change only):**
- `apps/web/scripts/enrich-scraped-docs.ts:387` (`gemini-2.0-flash-exp` → `gemini-3-flash-preview`)
- `apps/web/scripts/upload-incentives.ts:62`, `upload-documents.ts:28`, `setup-file-search-stores.ts:237`, `upload-to-file-search.ts:29` (`GOOGLE_GEMINI_API_KEY` → `GEMINI_API_KEY`)
- `apps/agents/src/zoning-interpreter/agent.ts:26` (`gemini-2.0-flash` → `gemini-3-flash-preview`)
- `.env.local.example` at the repo root: one `GEMINI_API_KEY=` line; remove `GOOGLE_GEMINI_API_KEY`.

**Recorded deviation from the spec:** the one-off scripts keep `?key=` in their URLs. They run on Tarik's laptop, have no tests, and the upload endpoints are easy to break. The spec's "key in a header" goal is met for everything that runs on the server.

These Convex files keep their own request loops in this phase (they are background jobs with bespoke upload and polling flows); only names, key lookup and the header change. For each `fetch` that had `?key=${apiKey}`: drop the query parameter and spread `geminiHeaders(apiKey)` into `headers`. Where a request sets its own `Content-Type` (file uploads), keep that value and add only `'x-goog-api-key': apiKey`.

- [ ] **Step 1:** Make the edits above.
- [ ] **Step 2: Sweep.** Each must print nothing:

```bash
grep -rnE "GOOGLE_GEMINI_API_KEY" convex src scripts ../agents/src ../../.env.local.example --exclude-dir=_generated
grep -rnE "\?key=\$\{" convex --exclude-dir=_generated
grep -rnE "gemini-(3-pro-preview|2\.0-flash|2\.5-flash-image-preview|2\.5-flash-preview)" convex src scripts ../agents/src --exclude-dir=_generated
grep -rnE "['\"\`]gemini-[0-9]" convex --exclude-dir=_generated --exclude-dir=lib | grep -v "native-audio"
```

The last one proves no Convex file outside `lib/` names a model except voice. `src/components/ui/StreetViewModal.tsx:229` uses `?key=` for Google Maps, a browser key: leave it.
- [ ] **Step 3:** `pnpm typecheck`, `pnpm test:run`, `pnpm lint` → no new failures. `npx convex dev` pushes cleanly.
- [ ] **Step 4: Live check on dev.** In the Convex dashboard, run `agents/contextCache:listCaches` with no arguments. Expected: returns a list (possibly empty), no 4xx. This proves header auth on a non-`generateContent` endpoint. Then ask the chat a question that triggers a document search ("What does the zoning code say about accessory dwelling units?"): expected, an answer with document-backed content, proving the RAG path still authenticates.
- [ ] **Step 5:** Commit the listed files by name: `refactor: one Gemini key name, key in header, no retired models`

---

### Task 8: CI

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1:** Look up current `actions/checkout`, `pnpm/action-setup` and `actions/setup-node` versions and the pnpm caching recipe in their docs. Say which versions were chosen.
- [ ] **Step 2:** Write the workflow: triggers `push` to `main` and `pull_request`; one job on `ubuntu-latest`; Node 22; pnpm 9.15.0 (from `packageManager`); `pnpm install --frozen-lockfile`; then `pnpm typecheck`, `pnpm --filter web test:run`, `pnpm build`. The build needs public env values to exist: set `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `NEXT_PUBLIC_MAPBOX_TOKEN` to obvious placeholders in the job's `env` (they are not secrets, and the build only needs them defined). Do **not** add real secrets or a Sentry token; if the Sentry build plugin fails without `SENTRY_AUTH_TOKEN`, find the documented way to skip source-map upload when the token is absent and use that.
- [ ] **Step 3:** Run the three commands locally with the same placeholder env to confirm they pass before anything is pushed.
- [ ] **Step 4:** Commit: `ci: run typecheck, tests and build on push and PR`
- [ ] **Step 5: Stop and ask Tarik.** Pushing the branch and opening a pull request are outward-facing. With his go-ahead: push, open a PR, confirm the check is green. Then prove it: on the branch, change one assertion in `src/__tests__/gemini/models.test.ts` to expect `'gemini-wrong'`, push, confirm the check goes **red**, revert, push, confirm **green**. Paste both run URLs into the PR description.
- [ ] **Step 6:** Hand Tarik the manual step, in these words: "GitHub → repo Settings → Branches → Add rule for `main` → Require status checks to pass → pick the `ci` check." Do not attempt it for him.

---

### Task 9: Decision log, cleanup notes, final verification

**Files:**
- Create: `docs/decisions/001-which-model-does-which-job.md`
- Create: `docs/decisions/002-errors-reach-the-screen-as-plain-sentences.md`
- Create or append: `docs/LEARNING-LOG.md`

- [ ] **Step 1:** Write both decision entries in the format from Tarik's global instructions (Decision / Why this came up / Options / What we chose and why, naming who made the call / What we gave up / How we'll know if this was right / **What actually happened — leave blank**). Plain English; any technical term defined in one clause on first use. Entry 001 must include: Neon for what people read, cheaper model for background work (Claude's call, Tarik approved the design), and that "deep analysis" stays on the older model because Neon cannot save a large context for reuse. Entry 002 must include: the billing error that looked like a code bug, and that Convex hides error text in production unless it is sent as a `ConvexError`.
- [ ] **Step 2:** Add a dated `2026-12-09` learning-log entry answering: what did we expect (retired models broke chat), what happened (the account was out of credit; two key names kept it broken after the first fix), what do we now believe.
- [ ] **Step 3: Full pass.** `pnpm typecheck && pnpm test:run && pnpm lint && pnpm build`. Compare against `phase-1-baseline.md`: no new failures, 31 new passing tests.
- [ ] **Step 4: Spec "done when", on dev, in one sitting:** (a) chat answers from Neon; (b) visualizer returns a Nano Banana 3 image; (c) a document analysis completes; (d) a wrong key shows the bad-key sentence on screen; (e) CI is green, or, if Tarik has not yet approved pushing, the three CI commands pass locally and that is stated plainly. Record each with its evidence (log line, screenshot path, run URL) in the PR description or, with no PR, in `docs/superpowers/plans/phase-1-baseline.md` under a "Result" heading.
- [ ] **Step 5:** Commit the docs. Then tell Tarik: he can now delete `GOOGLE_GEMINI_API_KEY` from the Convex dev environment and from `apps/web/.env.local`; production Convex has not been touched and will need `GEMINI_API_KEY` set before this code is deployed there.

---

## Not in this plan (by design)

- Streaming, sources, follow-up chips, and all Phase 3 repairs.
- Capture screen, three options, refine, zoning check, sign-in and caps, 2K images.
- Tracing inside `generate.ts`. It becomes possible once Phase 2 reshapes that file; Phase 1 adds tracing to site analysis only. (The spec asked for tracing on "the shared call path"; `onAttempt` is that hook, and Phase 2 connects the image path to it.)
- Checking whether `gemini-4-neon` supports streaming. Its model card lists only `generateContent`, `countTokens` and `batchGenerateContent`; the Phase 3 plan must probe this first.
