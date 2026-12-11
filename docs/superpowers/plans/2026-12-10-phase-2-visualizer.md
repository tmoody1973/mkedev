# Phase 2: Visualizer Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in person goes from a site (map view, Street View or upload) to three renders, picks one, refines it by typing, and reads a plain zoning check, with image spend capped per day.

**Architecture:** The screen fires three separate `generate` calls so each option appears as it lands; nothing on the backend returns more than one image. Every image request reserves a slot in a per-day counter before calling Google and gives it back if the call fails. New backend functions are added beside the existing ones, because the Convex deployment this repo calls "dev" is the one the live site uses.

**Tech Stack:** Next.js 16 (App Router), React 19, Convex 1.31, Zustand 5, Clerk, Vitest 4 (jsdom), Gemini API (`gemini-nano-banana-3`, `gemini-4-neon`).

**Spec:** `docs/superpowers/specs/2026-12-09-model-refresh-visualizer-design.md` (sections "Phase 2", "Corrections and calls after review"). Read both before starting.

## Global Constraints

- **The Convex deployment `sleek-possum-794` is production.** `https://mkedev.vercel.app` uses it. Implementers NEVER run `npx convex dev`, `npx convex dev --once`, `npx convex deploy`, `npx convex run`, or `npx convex env`. The controller deploys at the two checkpoints marked below, each time after Tarik says yes.
- **Backend changes must not break the deployed website.** Until this branch merges, the live site keeps calling `api.visualization.generate.generate` with today's arguments and reading `generatedImageBase64`. Arguments may be added only as `v.optional`. Return fields may be added, not removed or renamed.
- **No image or model calls from implementers.** Tests mock Google. Real calls happen only in Task 10, by the controller, within a budget Tarik approves.
- Never print, log or commit API key values. Never read `.env.local` into output.
- Add files with `git add <exact path>`. Never `git add -A` or `git add .`.
- TypeScript strict, no `any` (use `unknown` and narrow). Explicit return types on exported functions.
- Do not add `"use node"` to any file this plan creates or modifies (Node actions cap arguments at 5 MiB; the default runtime allows 16 MiB). `convex/visualization/analyze.ts` already has it and is not changed here; `zoningCheck.ts` copies its request shape, not its directive.
- Do not add packages. Do not upgrade packages.
- RetroUI neobrutalist styling, matching neighbours in `src/components/visualizer/`: `border-2 border-black`, `shadow-[4px_4px_0_black]`, dark-mode variants.
- No `alert()`, `confirm()` or `console.log` in files this plan touches. `console.error` is allowed in catch blocks.
- Limits, verbatim from the spec: **30** images per person per day, **300** images per day across all users, day resets at midnight **America/Chicago**, inputs kept up to **2048** px on the long side, output requested at **"2K"**.
- The zoning card must show this exact line: **"A conceptual read of this picture, not a zoning decision."**
- Starter prompts are the ones in `research/visualizer-prompting-guide.md` lines 275-313, copied character for character. Do not write new ones.
- Tests first for: cap logic, prompt builders, zoning-check parser, image-fit maths, store changes.
- Commit messages end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Verification commands, run from `apps/web`: `pnpm typecheck` (expect 0 errors), `pnpm test:run` (baseline: 23 files, 191 tests, all pass).

## Rulings already made (differ from the spec; reasons recorded)

1. **Three calls from the screen, not one backend call returning three.** The spec allowed this fallback. One action cannot hand back partial results, and the spec wants options shown as they arrive.
2. **Refine resends the chosen image with the instruction.** No conversation state. Google's docs offer chat history and an Interactions API; both add state the Convex action would have to carry.
3. **Recent captures and unsaved renders stop being written to the browser's local storage.** At 2048 px they exceed the ~5 MB quota. They last for the session; the Convex gallery remains the durable store.
4. **The cap is reserve-then-release.** A plain "check, then count on success" lets three parallel calls all pass the check at 29. Failed calls release their slot, so the spec's "successful images only" still holds.
5. **Dead `save` / `getGallery` cleanup is dropped.** Phase 1 already removed them.
6. **Mask painting keeps the two-image method.** Google's image docs show no mask parameter.

## Review Focus

1. **Three parallel calls at 29 of 30 used.** Exactly one may succeed; the other two get the cap message. (Task 2 test.)
2. **A failed image call must not consume a slot.** (Task 2 and Task 3 tests.)
3. **Signed-out call to any image function is refused before any Google call.** (Task 3, 4 tests.)
4. **Closing the visualizer must not erase in-session captures.** (Task 5 test.)
5. **Zoning check gets malformed or non-JSON model text.** It must degrade to "unclear" with the text as summary, not throw. (Task 4 test.)

---

### Task 1: Limits in the settings file and day/cap maths

**Files:**
- Modify: `apps/web/convex/lib/models.ts`
- Create: `apps/web/convex/lib/imageCap.ts`
- Test: `apps/web/src/__tests__/visualizer/imageCap.test.ts`

**Interfaces:**
- Produces, in `models.ts`:
  `export const IMAGE_LIMITS = { perUserPerDay: 30, allUsersPerDay: 300, maxInputPx: 2048, outputSize: '2K', optionsPerRun: 3 } as const`
- Produces, in `imageCap.ts`:
  - `export const ALL_USERS_KEY = '__all__'`
  - `export function chicagoDay(nowMs: number): string` returns `YYYY-MM-DD` in America/Chicago (use `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' })`).
  - `export type CapVerdict = { ok: true } | { ok: false; reason: 'user' | 'all'; message: string }`
  - `export function capVerdict(userCount: number, allCount: number): CapVerdict`
  - Messages, exact: user → `You've reached today's limit of 30 images. It resets at midnight Central time.`; all → `The visualizer has reached its daily limit for everyone. It resets at midnight Central time.` Build the number from `IMAGE_LIMITS`.

- [ ] **Step 1: Write the failing tests**

```ts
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
```

- [ ] **Step 2: Run** `pnpm vitest run src/__tests__/visualizer/imageCap.test.ts`. Expected: FAIL, cannot resolve `@convex/lib/imageCap`.
- [ ] **Step 3: Implement** `IMAGE_LIMITS` and `imageCap.ts`. The user check comes before the all-users check.
- [ ] **Step 4: Run the test.** Expected: PASS (6 tests). Run `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat: image limits and daily-cap maths`.

---

### Task 2: Usage table with reserve and release

**Files:**
- Modify: `apps/web/convex/schema.ts` (add one table)
- Create: `apps/web/convex/visualization/usage.ts`
- Test: `apps/web/src/__tests__/visualizer/usage.test.ts`

**Interfaces:**
- Consumes: `chicagoDay`, `capVerdict`, `ALL_USERS_KEY`, `CapVerdict` from Task 1.
- Produces, schema: `imageUsage: defineTable({ userId: v.string(), day: v.string(), count: v.number() }).index('by_user_day', ['userId', 'day'])`
- Produces, in `usage.ts`:
  - Pure, exported for tests: `export function planReserve(userCount: number, allCount: number): { verdict: CapVerdict; nextUser: number; nextAll: number }` (counts unchanged when refused).
  - `export const reserve = internalMutation({ args: { userId: v.string() }, handler })` returns `CapVerdict`. Reads both rows for today, applies `planReserve`, writes both rows (insert or patch) only when allowed.
  - `export const release = internalMutation({ args: { userId: v.string(), day: v.string() }, handler })` decrements both rows, never below 0. `day` is passed in so a call that straddles midnight releases the day it reserved.
  - `export const getMyUsage = query({ args: {}, handler })` returns `{ used: number; limit: number } | null` (null when signed out). Keyed on `identity.subject`.

- [ ] **Step 1: Write the failing tests** for `planReserve` (the mutation body stays a thin wrapper):

```ts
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
```

- [ ] **Step 2: Run.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the table and `usage.ts`. Convex mutations are transactions, so sequential evaluation in the test models the real behaviour of parallel calls.
- [ ] **Step 4: Run the test** (3 pass) and `pnpm typecheck`. `convex/_generated/api.d.ts` is tracked and hand-maintained here when `convex dev` cannot run: add `"visualization/usage": typeof visualization_usage` and its import, following the pattern of the neighbouring `visualization_gallery` lines.
- [ ] **Step 5: Commit** `feat: per-day image usage table with reserve and release`.

---

### Task 3: Sign-in, cap, 2K output and refine on the image backend

**Files:**
- Modify: `apps/web/convex/visualization/generate.ts`
- Create: `apps/web/convex/visualization/prompts.ts` (move `buildEnhancedPrompt`, `estimateLotDimensions`, `MILWAUKEE_SCALE_REFERENCES` here unchanged; add `buildRefinePrompt`)
- Test: `apps/web/src/__tests__/visualizer/prompts.test.ts`, `apps/web/src/__tests__/visualizer/generateGuard.test.ts`

**Interfaces:**
- Consumes: `internal.visualization.usage.reserve` / `release`, `chicagoDay`, `IMAGE_LIMITS`, `callGemini`, `toConvexError`.
- Produces, in `prompts.ts`:
  - `export function buildEnhancedPrompt(...)` same signature as today.
  - `export function buildRefinePrompt(instruction: string): string`. Must contain the instruction, the phrase `Keep everything else in the image exactly as it is`, and `Match the existing perspective, lighting and scale`.
- Produces, in `generate.ts`:
  - Pure, exported: `export async function runCapped<T>(deps: { userId: string | null; reserve: () => Promise<CapVerdict>; release: () => Promise<void>; call: () => Promise<T> }): Promise<T>`.
    Order: no `userId` → throw `ConvexError({ kind: 'bad_key', message: 'Please sign in to use the visualizer.' })` before anything else; `reserve()` refused → throw `ConvexError({ kind: 'rate_limited', message: verdict.message })` without calling `call`; `call()` throws → `await release()` then rethrow; success → return the value, no release.
  - `generate` action: same args plus `variation: v.optional(v.number())`. Same return shape. Now runs through `runCapped`. `imageConfig.imageSize` reads `IMAGE_LIMITS.outputSize`. When `variation` is 1 or 2, append to the request text: `\nThis is alternative ${variation + 1} of 3: make a clearly different design from the others (different massing, materials or roofline).` Variation 0 or absent adds nothing.
  - `export const refine = action({ args: { imageBase64: v.string(), instruction: v.string() }, handler })` returns `{ success: true, generatedImageBase64: string | null, generationTimeMs: number, modelUsed: string }`. One inline image (mime type read from the data URL prefix, default `image/jpeg`), text from `buildRefinePrompt`, same `generationConfig`, through `runCapped`.

- [ ] **Step 1: Write the failing tests**

```ts
// prompts.test.ts
import { describe, it, expect } from 'vitest'
import { buildRefinePrompt, buildEnhancedPrompt } from '@convex/visualization/prompts'

describe('buildRefinePrompt', () => {
  it('carries the instruction and the keep-everything-else rule', () => {
    const p = buildRefinePrompt('make it brick')
    expect(p).toContain('make it brick')
    expect(p).toContain('Keep everything else in the image exactly as it is')
    expect(p).toContain('Match the existing perspective, lighting and scale')
  })
})
describe('buildEnhancedPrompt (moved, unchanged)', () => {
  it('still injects height and setbacks', () => {
    const p = buildEnhancedPrompt('townhomes', { maxHeight: 45, setbacks: { front: 10, side: 3, rear: 20 } }, '2140 N MLK Dr', undefined, 'street')
    expect(p).toContain('Maximum Height: 45 feet')
    expect(p).toContain('Setbacks: Front 10ft, Side 3ft, Rear 20ft')
    expect(p).toContain('2140 N MLK Dr')
  })
})
```

```ts
// generateGuard.test.ts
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
  it('keeps the slot on success', async () => {
    const release = vi.fn(async () => {})
    await expect(runCapped({ userId: 'u1', reserve: async () => ok, release, call: async () => 'img' })).resolves.toBe('img')
    expect(release).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run both.** Expected: FAIL, modules or exports missing.
- [ ] **Step 3: Implement.** In the actions, `userId` is `(await ctx.auth.getUserIdentity())?.subject ?? null`; `day = chicagoDay(Date.now())` is computed once and passed to `release`. A reply with no image part counts as a failure for the cap (throw inside `call` so the slot is released).
- [ ] **Step 4: Run** `pnpm test:run` and `pnpm typecheck`. Expected: all pass, 0 errors. Update `_generated/api.d.ts` for `visualization/prompts` as in Task 2.
- [ ] **Step 5: Commit** `feat: sign-in, daily cap, 2K output and refine for image generation`.

---

### Task 4: Zoning check backend

**Files:**
- Create: `apps/web/convex/visualization/zoningCheck.ts`
- Test: `apps/web/src/__tests__/visualizer/zoningCheck.test.ts`

**Interfaces:**
- Consumes: `callGemini`, `toConvexError`, `MODELS.reasoning`. Read `convex/visualization/analyze.ts:180-250` first and copy its request shape (inline image, `thinkingConfig`, error handling).
- Produces:
  - `export type Fit = 'yes' | 'no' | 'unclear'`
  - `export interface ZoningCheckResult { estimatedStories: number | null; heightFits: Fit; setbacksFit: Fit; summary: string }`
  - `export function parseZoningCheck(text: string): ZoningCheckResult`. Accepts raw JSON or JSON inside a ```` ```json ```` fence. Anything unparseable → `{ estimatedStories: null, heightFits: 'unclear', setbacksFit: 'unclear', summary: <first 300 chars of the text, or 'The check could not read this image.' when empty> }`. Unknown fit values become `'unclear'`. `estimatedStories` must be a finite number, else `null`.
  - `export function buildZoningCheckPrompt(z: { zoningDistrict?: string; maxHeight?: number; maxStories?: number; setbacks?: { front: number; side: number; rear: number } }): string`. States the numbers given, asks for JSON with exactly the four keys, and tells the model to answer `unclear` when the picture does not show enough.
  - `export const checkRender = action({ args: { imageBase64: v.string(), zoningContext: <same validator shape as generate.ts, required> }, handler })` returns `ZoningCheckResult`. Requires sign-in (same error as Task 3). `thinkingLevel: 'LOW'`. Not counted against the image cap (no image is produced).

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest'
import { parseZoningCheck, buildZoningCheckPrompt } from '@convex/visualization/zoningCheck'

describe('parseZoningCheck', () => {
  it('reads plain JSON', () => {
    expect(parseZoningCheck('{"estimatedStories":3,"heightFits":"yes","setbacksFit":"unclear","summary":"Looks about three storeys."}'))
      .toEqual({ estimatedStories: 3, heightFits: 'yes', setbacksFit: 'unclear', summary: 'Looks about three storeys.' })
  })
  it('reads JSON inside a code fence', () => {
    expect(parseZoningCheck('```json\n{"estimatedStories":2,"heightFits":"no","setbacksFit":"yes","summary":"s"}\n```').heightFits).toBe('no')
  })
  it('degrades on prose instead of throwing', () => {
    expect(parseZoningCheck('I cannot tell from this picture.'))
      .toEqual({ estimatedStories: null, heightFits: 'unclear', setbacksFit: 'unclear', summary: 'I cannot tell from this picture.' })
  })
  it('coerces unknown values', () => {
    const r = parseZoningCheck('{"estimatedStories":"three","heightFits":"probably","setbacksFit":"yes","summary":"x"}')
    expect(r.estimatedStories).toBeNull(); expect(r.heightFits).toBe('unclear')
  })
  it('handles empty text', () => {
    expect(parseZoningCheck('').summary).toBe('The check could not read this image.')
  })
})
describe('buildZoningCheckPrompt', () => {
  it('states the limits it was given and asks for unclear when unsure', () => {
    const p = buildZoningCheckPrompt({ zoningDistrict: 'LB2', maxHeight: 45, setbacks: { front: 0, side: 0, rear: 10 } })
    expect(p).toContain('LB2'); expect(p).toContain('45'); expect(p).toContain('unclear')
  })
})
```

- [ ] **Step 2: Run.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test:run`, `pnpm typecheck`. Update `_generated/api.d.ts`.
- [ ] **Step 5: Commit** `feat: zoning check of a render with Neon`.

**CHECKPOINT A (controller only).** Ask Tarik before deploying. Then `npx convex dev --once`, and confirm from the CLI: `visualization/generate:generate` unauthenticated → "Please sign in to use the visualizer."; `visualization/usage:getMyUsage` → `null`. The live site keeps working because its calls are signed in and unchanged.

---

### Task 5: Store changes

**Files:**
- Modify: `apps/web/src/stores/visualizerStore.ts`
- Test: `apps/web/src/__tests__/visualizer/visualizerStore.test.ts`

**Interfaces:**
- Produces, new state and actions:
  - `export type OptionSlot = { status: 'pending' } | { status: 'done'; image: string } | { status: 'failed'; message: string }`
  - `options: OptionSlot[]` (initial `[]`), `refineSteps: string[]` (images, oldest first; initial `[]`), `zoningCheck: ZoningCheckView | null`, `isCheckingZoning: boolean`, `pendingMapCapture: string | null`
  - `export interface ZoningCheckView { estimatedStories: number | null; heightFits: 'yes' | 'no' | 'unclear'; setbacksFit: 'yes' | 'no' | 'unclear'; summary: string }`
  - `startOptions(count: number): void` sets `options` to `count` pending slots, `mode: 'generate'`, clears `refineSteps` and `zoningCheck`.
  - `setOption(index: number, slot: OptionSlot): void` (immutable update).
  - `chooseOption(index: number): void` only for a `done` slot: sets `generatedImage`, `refineSteps: [image]`, `mode: 'result'`.
  - `pushRefine(image: string): void` appends, sets `generatedImage`, clears `zoningCheck`.
  - `stepBackRefine(): void` drops the last step when more than one remains and sets `generatedImage` to the new last; clears `zoningCheck`.
  - `setZoningCheck(v: ZoningCheckView | null)`, `setIsCheckingZoning(b: boolean)`, `setPendingMapCapture(s: string | null)`.
- Changes:
  - `reset()` keeps `screenshots`, `visualizations`, `brushSize`, `activeTool`; everything else returns to initial.
  - `partialize` persists only `brushSize` and `activeTool` (Ruling 3).
  - `addScreenshot` context gains optional `zoneCategory?: string`; `ScreenshotEntry` gains `zoneCategory?: string`; `selectScreenshot` sets `zoningContext: { zoningDistrict, zoningCategory }` when `zoneCode` exists.

- [ ] **Step 1: Write the failing tests** (reset the store in `beforeEach` with `useVisualizerStore.setState(useVisualizerStore.getInitialState(), true)`):

```ts
it('reset keeps in-session captures', () => {
  const s = useVisualizerStore.getState()
  s.addScreenshot('data:image/jpeg;base64,AAA', { sourceType: 'upload' })
  s.setPrompt('x'); s.reset()
  expect(useVisualizerStore.getState().screenshots).toHaveLength(1)
  expect(useVisualizerStore.getState().prompt).toBe('')
})
it('startOptions makes pending slots and enters generate mode', () => {
  useVisualizerStore.getState().startOptions(3)
  const st = useVisualizerStore.getState()
  expect(st.options).toEqual([{ status: 'pending' }, { status: 'pending' }, { status: 'pending' }])
  expect(st.mode).toBe('generate')
})
it('chooseOption ignores pending and failed slots', () => {
  const s = useVisualizerStore.getState(); s.startOptions(2)
  s.setOption(1, { status: 'failed', message: 'm' }); s.chooseOption(0); s.chooseOption(1)
  expect(useVisualizerStore.getState().mode).toBe('generate')
})
it('choose, refine, step back', () => {
  const s = useVisualizerStore.getState(); s.startOptions(1)
  s.setOption(0, { status: 'done', image: 'A' }); s.chooseOption(0); s.pushRefine('B')
  expect(useVisualizerStore.getState().generatedImage).toBe('B')
  s.stepBackRefine()
  expect(useVisualizerStore.getState().generatedImage).toBe('A')
  s.stepBackRefine()
  expect(useVisualizerStore.getState().refineSteps).toEqual(['A'])
})
it('a new refine clears the old zoning check', () => {
  const s = useVisualizerStore.getState(); s.startOptions(1)
  s.setOption(0, { status: 'done', image: 'A' }); s.chooseOption(0)
  s.setZoningCheck({ estimatedStories: 3, heightFits: 'yes', setbacksFit: 'yes', summary: 's' }); s.pushRefine('B')
  expect(useVisualizerStore.getState().zoningCheck).toBeNull()
})
it('does not persist captures', () => {
  useVisualizerStore.getState().addScreenshot('data:image/jpeg;base64,AAA', {})
  expect(localStorage.getItem('mkedev-visualizer') ?? '').not.toContain('AAA')
})
```

- [ ] **Step 2: Run.** Expected: FAIL (actions missing; reset test fails on length 0).
- [ ] **Step 3: Implement.** Fix `reset` in the store, not in the callers.
- [ ] **Step 4: Run** `pnpm test:run`, `pnpm typecheck`. Update the "(not yet saved)" / "This Session" wording in `VisualizationGallery.tsx:252` only if it is now wrong; it should now be right.
- [ ] **Step 5: Commit** `fix: closing the visualizer no longer erases captures; add option, refine and zoning-check state`.

---

### Task 6: Image fitting and starter prompts

**Files:**
- Create: `apps/web/src/lib/visualizer/fitImage.ts`, `apps/web/src/lib/visualizer/starterPrompts.ts`
- Test: `apps/web/src/__tests__/visualizer/fitImage.test.ts`, `apps/web/src/__tests__/visualizer/starterPrompts.test.ts`

**Interfaces:**
- Produces, `fitImage.ts`:
  - `export function fitDimensions(width: number, height: number, maxPx: number): { width: number; height: number }` (never upscales; rounds; keeps aspect ratio).
  - `export function fitImage(dataUrl: string, maxPx?: number): Promise<string>` default `IMAGE_LIMITS.maxInputPx`; draws to a canvas and returns `image/jpeg` at quality 0.92; rejects with `Error('That image could not be read. Try a different file.')` on load failure.
- Produces, `starterPrompts.ts`: `export const STARTER_PROMPTS: ReadonlyArray<{ label: string; prompt: string }>` with seven entries, one per code block in guide lines 275-313, in guide order. Labels: `Infill house`, `Duplex`, `Warehouse lofts`, `Bronzeville mixed-use`, `Bay View storefront`, `Downtown tower`, `Cream City brick`.

- [ ] **Step 1: Write the failing tests**

```ts
// fitImage.test.ts
import { fitDimensions } from '@/lib/visualizer/fitImage'
it('leaves small images alone', () => { expect(fitDimensions(800, 600, 2048)).toEqual({ width: 800, height: 600 }) })
it('fits the long side and keeps the ratio', () => { expect(fitDimensions(4096, 2048, 2048)).toEqual({ width: 2048, height: 1024 }) })
it('handles portrait', () => { expect(fitDimensions(3000, 6000, 2048)).toEqual({ width: 1024, height: 2048 }) })
```

```ts
// starterPrompts.test.ts
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { STARTER_PROMPTS } from '@/lib/visualizer/starterPrompts'
const guide = readFileSync(resolve(__dirname, '../../../../../research/visualizer-prompting-guide.md'), 'utf8')
it('has the seven Milwaukee prompts', () => { expect(STARTER_PROMPTS).toHaveLength(7) })
it('every prompt is copied from the guide, not invented', () => {
  for (const p of STARTER_PROMPTS) expect(guide).toContain(p.prompt)
})
```

- [ ] **Step 2: Run.** Expected: FAIL, modules not found.
- [ ] **Step 3: Implement.** Copy each prompt from the guide file itself.
- [ ] **Step 4: Run** `pnpm test:run`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat: 2K image fitting and Milwaukee starter prompts`.

---

### Task 7: Capture screen with three ways in

**Files:**
- Create: `apps/web/src/lib/visualizer/mapContext.ts`
- Modify: `apps/web/src/components/visualizer/ImageCapture.tsx`, `apps/web/src/components/visualizer/SiteVisualizer.tsx`, `apps/web/src/components/map/MapScreenshotButton.tsx`, `apps/web/src/components/ui/StreetViewModal.tsx`, `apps/web/src/app/HomeContent.tsx`
- Test: `apps/web/src/__tests__/visualizer/ImageCapture.test.tsx`

**Interfaces:**
- Consumes: store actions from Task 5, `fitImage` from Task 6.
- Produces:
  - `mapContext.ts`: `export async function lookupMapContext(lng: number, lat: number): Promise<{ address?: string; zoneCode?: string; zoneCategory?: string }>`. Move the reverse-geocode and ESRI zoning lookup out of `MapScreenshotButton.tsx:44-85` unchanged, now also returning `ZoningCategory`. `MapScreenshotButton` calls it. Never throws; returns `{}` on failure.
  - `SiteVisualizer` props: `{ onRequestStreetView?: () => void; streetViewDisabledReason?: string }`, passed through to `ImageCapture`.
  - `HomeContent.tsx`: `handleVisualizeClick` captures first: `const shot = captureMapScreenshot(); setPendingMapCapture(shot)`, stores the map centre for the lookup, then `openVisualizer()`. Passes `onRequestStreetView` that calls `closeVisualizer()` then the existing `openStreetView(coordinates, address)` for the selected parcel; when no parcel is selected passes `streetViewDisabledReason="Select a parcel on the map first."`
  - `StreetViewModal.tsx:340`: include `coordinates` in the `addScreenshot` context, and run the capture through `fitImage`.
  - `ImageCapture.tsx`: a heading `Choose a site` and three equal buttons, `Map view`, `Street View`, `Upload`.
    - Map view: disabled with title `Open the visualizer from the map to capture it.` when `pendingMapCapture` is null. On click: `fitImage`, `lookupMapContext`, `addScreenshot(..., { sourceType: 'map', ... })`, `selectScreenshot(newId)`.
    - Street View: calls `onRequestStreetView`; when `streetViewDisabledReason` is set the button is disabled and the reason shows beneath the row.
    - Upload: same type and 4 MB checks; errors render in a `role="alert"` paragraph, not `alert()`. Uses `fitImage` (2048, JPEG). Read and decode failures show the `fitImage` error message.
    - When the store has an `address`: one line `{address} · {zoningDistrict} · max {maxHeight} ft`, omitting parts that are missing. Hidden with no address.
    - `Recent captures` grid stays, below. The "No screenshots yet… purple camera button" text is deleted.

- [ ] **Step 1: Write the failing tests** (React Testing Library, as in `src/__tests__/chat/ChatPanel.test.tsx`):
  - renders buttons named `Map view`, `Street View`, `Upload`;
  - with `pendingMapCapture: null`, `Map view` is disabled;
  - with `streetViewDisabledReason="Select a parcel on the map first."`, `Street View` is disabled and that text is on screen;
  - uploading a `text/plain` file shows `Please upload a PNG, JPG, or WebP image.` inside `role="alert"` and `window.alert` (spied) is not called;
  - the text `purple camera button` is not in the document.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test:run`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat: map view, Street View and upload from the visualizer's capture screen`.

---

### Task 8: Three options, shown as they arrive

**Files:**
- Create: `apps/web/src/components/visualizer/OptionsGrid.tsx`, `apps/web/src/lib/visualizer/runOptions.ts`
- Modify: `apps/web/src/components/visualizer/PromptInput.tsx`, `apps/web/src/components/visualizer/SiteVisualizer.tsx`
- Test: `apps/web/src/__tests__/visualizer/runOptions.test.ts`, `apps/web/src/__tests__/visualizer/OptionsGrid.test.tsx`

**Interfaces:**
- Consumes: `startOptions`, `setOption`, `chooseOption`, `OptionSlot`; `aiErrorMessage`; `IMAGE_LIMITS.optionsPerRun`; `MODELS.image.primary.label`; `STARTER_PROMPTS`.
- Produces:
  - `runOptions.ts`: `export async function runOptions(count: number, generateOne: (variation: number) => Promise<string | null>, onSlot: (index: number, slot: OptionSlot) => void): Promise<void>`. Starts all `count` calls at once. Each reports its own slot when it settles: a string → `done`; `null` → `failed` with `No image came back. Try again.`; a throw → `failed` with `aiErrorMessage(err)`. Resolves when all have settled. Never rejects.
  - `OptionsGrid.tsx`: no props; reads `options` from the store. One tile per slot, labelled `Option 1`…`Option 3`. Pending: spinner and `Generating with {MODELS.image.primary.label}…`. Done: the image and a button `Use this one` (calls `chooseOption`). Failed: the message. When every slot is failed: a `Back to editing` button (`setMode('edit')`). Under the grid, one line: `Options appear as they finish, usually within a minute.`
  - `PromptInput.tsx` `handleGenerate`: `startOptions(IMAGE_LIMITS.optionsPerRun)` then `runOptions(...)` where `generateOne(variation)` calls `api.visualization.generate.generate` with today's arguments plus `variation` and returns `result.generatedImageBase64`. Remove the `console.log` at line 185. `PROMPT_SUGGESTIONS` is replaced by `STARTER_PROMPTS`.
  - `SiteVisualizer.tsx`: in `mode === 'generate'` and not `analyzeMode`, render `<OptionsGrid />` instead of the single spinner. Analyze mode keeps its spinner. The Ctrl/Cmd+Z handler returns early when `e.target` is an `input` or `textarea`.

- [ ] **Step 1: Write the failing tests**

```ts
// runOptions.test.ts
it('reports each slot independently and never rejects', async () => {
  const slots: Record<number, OptionSlot> = {}
  await runOptions(3, async (v) => { if (v === 1) throw new Error('x'); return v === 2 ? null : 'IMG' }, (i, s) => { slots[i] = s })
  expect(slots[0]).toEqual({ status: 'done', image: 'IMG' })
  expect(slots[1].status).toBe('failed')
  expect(slots[2]).toEqual({ status: 'failed', message: 'No image came back. Try again.' })
})
it('starts all calls before any finishes', async () => {
  let started = 0; const gates: Array<() => void> = []
  const p = runOptions(3, () => { started++; return new Promise<string>((r) => gates.push(() => r('I'))) }, () => {})
  expect(started).toBe(3); gates.forEach((g) => g()); await p
})
```

  `OptionsGrid.test.tsx`: with slots `[done 'A', pending, failed 'The AI service is busy right now. Wait a minute and try again.']` the screen shows one `Use this one` button, the text `Nano Banana 3`, and the failure sentence; clicking `Use this one` puts the store in `mode: 'result'`; with all three failed, `Back to editing` is shown.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test:run`, `pnpm typecheck`.
- [ ] **Step 5: Commit** `feat: three render options that appear as they finish`.

---

### Task 9: Refine by typing, zoning card, usage line

**Files:**
- Create: `apps/web/src/components/visualizer/RefineBox.tsx`, `apps/web/src/components/visualizer/ZoningCheckCard.tsx`
- Modify: `apps/web/src/components/visualizer/GenerationResult.tsx`, `apps/web/src/components/visualizer/PromptInput.tsx` (usage line only), `apps/web/src/components/visualizer/index.ts`
- Test: `apps/web/src/__tests__/visualizer/ZoningCheckCard.test.tsx`, `apps/web/src/__tests__/visualizer/RefineBox.test.tsx`

**Interfaces:**
- Consumes: `api.visualization.generate.refine`, `api.visualization.zoningCheck.checkRender`, `api.visualization.usage.getMyUsage`; store actions `pushRefine`, `stepBackRefine`, `setZoningCheck`, `setIsCheckingZoning`.
- Produces:
  - `RefineBox.tsx`: no props. A text input (placeholder `Change it by typing, for example "make it brick" or "add trees"`, max 300 chars), a `Refine` button, and a `Step back` button shown when `refineSteps.length > 1`. Submit calls `refine({ imageBase64: generatedImage, instruction })`, then `pushRefine(result.generatedImageBase64)`. While waiting: button text `Refining…`, input disabled. Errors render in `role="alert"` via `aiErrorMessage`. Empty input: button disabled.
  - `ZoningCheckCard.tsx`: `export function ZoningCheckCard({ check, isChecking }: { check: ZoningCheckView | null; isChecking: boolean }): JSX.Element | null`. Returns `null` when both are falsy. Checking: `Reading the render against zoning…`. Result: rows `Estimated stories` (`About {n}` or `Can't tell`), `Height` and `Setbacks` (`Appears to fit` / `Appears not to fit` / `Can't tell from this picture`), the summary, and always the fixed line `A conceptual read of this picture, not a zoning decision.`
  - `GenerationResult.tsx`: renders `<RefineBox />` under the image area and `<ZoningCheckCard />` beside it. An effect runs the check when `generatedImage` changes and `zoningContext` has at least one of `maxHeight`, `maxStories`, `setbacks`; it does not run without them, and the card does not appear. A failed check sets `zoningCheck` to `null` and logs with `console.error`; it never blocks the result. `Save` failures now show a `role="alert"` line `Couldn't save. Try again.` instead of only `console.error`.
  - `PromptInput.tsx`: next to the Generate button, `{used} of {limit} images used today` from `getMyUsage` (hidden while loading or when null).

- [ ] **Step 1: Write the failing tests**
  - `ZoningCheckCard`: `check=null, isChecking=false` renders nothing; a result with `heightFits: 'no'` shows `Appears not to fit` and the fixed line; `estimatedStories: null` shows `Can't tell`; `isChecking` shows `Reading the render against zoning…`.
  - `RefineBox` (mock `convex/react` `useAction` as the existing chat tests mock Convex): `Refine` is disabled with empty input; `Step back` is absent with one step and present with two; when the mocked action rejects with `new ConvexError({ kind: 'rate_limited', message: 'LIMIT' })`, `LIMIT` appears inside `role="alert"`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm test:run`, `pnpm typecheck`, `pnpm build`.
- [ ] **Step 5: Commit** `feat: refine by typing, zoning check card and daily usage line`.

---

### Task 10: Decision log, checkpoint B and on-screen proof (controller)

**Files:**
- Create: `docs/decisions/003-three-options-at-2k.md`, `docs/decisions/004-daily-image-cap.md`, `docs/decisions/005-the-dev-backend-was-production.md`
- Modify: `docs/LEARNING-LOG.md`

- [ ] **Step 1:** Write the three decision entries in the format of `docs/decisions/001-*.md` (Decision, Why this came up, Options, What we chose and who, What we gave up, How we'll know). Leave **What actually happened** blank. Define each technical term in one clause on first use. 003 covers three calls from the screen and the cost per run; 004 covers 30 per person, 300 for everyone, reserve-then-release; 005 covers building backward-compatible because the only backend is live.
- [ ] **Step 2:** Add a dated learning-log entry: what we expected (a separate test backend), what happened (the live site used it), what we now believe.
- [ ] **Step 3: CHECKPOINT B.** Ask Tarik before deploying and before spending. Proposed budget: up to 8 images at 2K. Then `npx convex dev --once`.
- [ ] **Step 4:** With the local app and ego-browser, signed in as Tarik: open the visualizer from the map; use `Map view`; generate; confirm three tiles fill; choose one; refine once; confirm the zoning card and its fixed line on a parcel with zoning numbers; confirm the usage line counts up. From the CLI, confirm a signed-out `generate` is refused. Open one returned image and report its pixel size.
- [ ] **Step 5:** Not provable on screen without 30 real images: the 31st-image refusal. State that it is covered by the Task 1-3 tests and was not exercised live.
- [ ] **Step 6:** Commit the docs. Push the branch and open a pull request only when Tarik asks.

## Done when (from the spec)

From a cold open, a signed-in person can go from parcel to three renders to a refined pick to a zoning card without leaving the visualizer; a signed-out call to generate is refused; the 31st image in a day is refused with a clear message (proven by test, see Task 10 Step 5).

---

## Addendum, 2026-12-10 (after approval)

Found while answering "how would a developer or homeowner use this": only the district code reaches the visualizer, so the zoning card in Task 9 would never show. Two tasks added between 9 and 10. Their briefs live in the build workspace, not here.

- **Task 9b: District standards lookup.** Neon reads the zoning code library (File Search) for a district's height, storeys, setbacks and FAR, cached per district in a new `districtStandards` table. Feeds the sidebar, the prompt and the zoning card. Backend is additive; goes live at Checkpoint B.
- **Task 9c: Output shape matches input shape.** `generate` and `refine` take an optional `aspectRatio`; the screen sends the supported ratio nearest the source picture, so the before/after views line up. To be proven with one real call at Checkpoint B before relying on it.
- Also folded into Task 7: the capture screen says "Street View or a photo gives the most realistic result. Map view is best for massing from above."

Rulings made during the build (R1-R5, revised R3, run ids for options) are in the SDD ledger.
