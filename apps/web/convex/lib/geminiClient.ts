// The one place that calls Gemini: retry, fallback model, plain-English errors.
// Uses only fetch; no "use node", so it runs in any Convex function.
import { ConvexError } from 'convex/values'
import { clampThinking, type ModelPair, type ModelSpec } from './models'
import {
  GEMINI_USER_MESSAGES,
  blockedFailure,
  classifyGeminiException,
  classifyGeminiHttpError,
  type GeminiErrorKind,
  type GeminiFailure,
} from './geminiErrors'

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'

export class GeminiCallError extends Error {
  readonly failure: GeminiFailure
  constructor(failure: GeminiFailure) {
    super(failure.userMessage)
    this.name = 'GeminiCallError'
    this.failure = failure
  }
}

export function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new GeminiCallError(classifyGeminiHttpError(401, 'GEMINI_API_KEY is not set'))
  return key
}

export function geminiHeaders(apiKey: string): Record<string, string> {
  return { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }
}

export interface GeminiPart {
  text?: string
  inlineData?: { mimeType: string; data: string }
  functionCall?: { name: string; args: Record<string, unknown> }
  thoughtSignature?: string
}

export interface GeminiResponseJson {
  candidates?: Array<{ content?: { role?: string; parts?: GeminiPart[] }; finishReason?: string }>
  promptFeedback?: { blockReason?: string }
  usageMetadata?: {
    promptTokenCount?: number
    candidatesTokenCount?: number
    totalTokenCount?: number
    thoughtsTokenCount?: number
  }
}

export interface GeminiAttemptInfo {
  model: string
  attempt: number
  ok: boolean
  status: number | null
  ms: number
}

export interface GeminiCallOptions {
  pair: ModelPair
  body: Record<string, unknown> // never mutated
  thinking?: string // requested level; clamped per model
  retriesPerModel?: number // default 3
  baseDelayMs?: number // default 1000; delay = baseDelayMs * attempt
  accept?: (json: GeminiResponseJson) => boolean // default: first candidate has at least one part
  onAttempt?: (info: GeminiAttemptInfo) => void // tracing hook
  fetchImpl?: typeof fetch // tests
  sleep?: (ms: number) => Promise<void> // tests
}

// Refusal-type finishReason values from the Gemini API reference. Not STOP, MAX_TOKENS, OTHER, etc.
const BLOCKING_FINISH_REASONS: readonly string[] = [
  'SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII',
  'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT', 'IMAGE_RECITATION',
  'ESCALATION', 'PUP_LIMITED_DISABLED',
]
const EMPTY_TEXT_CHARS = 200

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const defaultAccept = (json: GeminiResponseJson): boolean =>
  (json.candidates?.[0]?.content?.parts?.length ?? 0) > 0

// A fresh body for every attempt, with thinking set (or removed) for this model.
function buildBody(
  body: Record<string, unknown>,
  model: ModelSpec,
  thinking: string | undefined,
): Record<string, unknown> {
  const config = (body.generationConfig ?? {}) as Record<string, unknown>
  const { thinkingConfig, ...configWithoutThinking } = config
  const level = clampThinking(model, thinking)
  if (level === undefined) return { ...body, generationConfig: configWithoutThinking }
  const existing = (thinkingConfig ?? {}) as Record<string, unknown>
  return {
    ...body,
    generationConfig: { ...configWithoutThinking, thinkingConfig: { ...existing, thinkingLevel: level } },
  }
}

function blockedReason(json: GeminiResponseJson, accepted: boolean): string | null {
  if (json.promptFeedback?.blockReason) return json.promptFeedback.blockReason
  const candidate = json.candidates?.[0]
  const noParts = (candidate?.content?.parts?.length ?? 0) === 0
  if (candidate?.finishReason && (noParts || !accepted) && BLOCKING_FINISH_REASONS.includes(candidate.finishReason)) {
    return candidate.finishReason
  }
  return null
}

export async function callGemini(
  opts: GeminiCallOptions,
): Promise<{ json: GeminiResponseJson; modelUsed: ModelSpec }> {
  const retries = opts.retriesPerModel ?? 3
  const baseDelay = opts.baseDelayMs ?? 1000
  const accept = opts.accept ?? defaultAccept
  const doFetch = opts.fetchImpl ?? fetch
  const sleep = opts.sleep ?? defaultSleep
  const headers = geminiHeaders(getGeminiApiKey())

  let last: GeminiFailure = classifyGeminiHttpError(0, 'no attempt made')

  // One log line per call, only when it was not a clean first-try primary success.
  // Kinds and status codes only: never keys, headers, bodies or failure.detail.
  const trail: string[] = []
  const fail = (f: GeminiFailure): GeminiCallError => {
    console.error(`[gemini] failed via none after ${trail.join(' ')}`)
    return new GeminiCallError(f)
  }

  for (const model of [opts.pair.primary, opts.pair.fallback]) {
    const url = `${GEMINI_API_BASE}/models/${model.id}:generateContent`
    for (let attempt = 1; attempt <= retries; attempt++) {
      const started = Date.now()
      let status: number | null = null
      let json: GeminiResponseJson | null = null
      try {
        const res = await doFetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(buildBody(opts.body, model, opts.thinking)),
        })
        status = res.status
        const text = await res.text()
        if (res.ok) {
          json = JSON.parse(text) as GeminiResponseJson
        } else {
          last = classifyGeminiHttpError(res.status, text)
        }
      } catch (e) {
        last = status === null ? classifyGeminiException(e) : classifyGeminiHttpError(status, 'unreadable reply')
      }
      opts.onAttempt?.({ model: model.id, attempt, ok: json !== null, status, ms: Date.now() - started })
      const step = (outcome: string): void => {
        trail.push(`${model.id}#${attempt}:${outcome}(${status ?? 0})`)
      }

      if (json !== null) {
        const accepted = accept(json)
        const reason = blockedReason(json, accepted)
        if (reason !== null) {
          last = blockedFailure(reason)
          step('blocked')
          break // a blocked prompt will not change on retry; try the other model
        }
        if (accepted) {
          step('ok')
          if (model !== opts.pair.primary || attempt > 1) {
            console.error(`[gemini] ok via ${model.id} after ${trail.join(' ')}`)
          }
          return { json, modelUsed: model }
        }
        const finish = json.candidates?.[0]?.finishReason
        const replyText = (json.candidates?.[0]?.content?.parts ?? [])
          .map((p) => p.text ?? '').join('').slice(0, EMPTY_TEXT_CHARS)
        last = classifyGeminiHttpError(status ?? 200, `empty reply finishReason=${finish ?? 'none'} text=${replyText}`)
        step(`empty:${finish ?? 'none'}`)
      } else {
        step(last.kind)
        if (!last.retryable) {
          if (!last.tryFallback) throw fail(last)
          break
        }
      }
      if (attempt < retries) await sleep(baseDelay * attempt)
    }
    if (!last.tryFallback) throw fail(last)
  }
  throw fail(last)
}

export function toConvexError(err: unknown): ConvexError<{ kind: GeminiErrorKind; message: string }> {
  if (err instanceof GeminiCallError) {
    return new ConvexError({ kind: err.failure.kind, message: err.failure.userMessage })
  }
  return new ConvexError({ kind: 'unknown', message: GEMINI_USER_MESSAGES.unknown })
}
