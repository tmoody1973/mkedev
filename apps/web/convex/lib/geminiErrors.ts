export type GeminiErrorKind =
  | 'out_of_credit' | 'rate_limited' | 'bad_key' | 'model_not_found'
  | 'blocked' | 'server' | 'network' | 'unknown'

export interface GeminiFailure {
  readonly kind: GeminiErrorKind
  readonly status: number | null
  readonly userMessage: string
  readonly retryable: boolean
  readonly tryFallback: boolean
  readonly detail: string
}

export const GEMINI_USER_MESSAGES: Readonly<Record<GeminiErrorKind, string>> = {
  out_of_credit: 'The AI service is out of credit. The site owner needs to top up the Google AI account.',
  rate_limited: 'The AI service is busy right now. Wait a minute and try again.',
  bad_key: 'The AI service key is missing or not accepted. The site owner needs to check the key.',
  model_not_found: 'The AI model this feature uses is no longer available.',
  blocked: 'The AI declined this request. Try rephrasing it.',
  server: "Google's AI service had a problem. Try again in a moment.",
  network: "Couldn't reach the AI service. Check your connection and try again.",
  unknown: 'Something went wrong talking to the AI service. Try again.',
}

const MAX_DETAIL_CHARS = 500
const CREDIT_PATTERN = /prepayment credits|credits are depleted/i
const KEY_PATTERN = /API key not valid|API_KEY_INVALID/i

// Old keys start AIza; newer ones are two capitals, a dot, then ~50 characters.
const KEY_SHAPE = /AIza[0-9A-Za-z_-]{20,}|\b[A-Z]{2}\.[0-9A-Za-z_-]{30,}/g

function capDetail(text: string): string {
  return text.replace(KEY_SHAPE, '[key]').slice(0, MAX_DETAIL_CHARS)
}

function failure(
  kind: GeminiErrorKind,
  status: number | null,
  retryable: boolean,
  tryFallback: boolean,
  detail: string,
): GeminiFailure {
  return {
    kind,
    status,
    userMessage: GEMINI_USER_MESSAGES[kind],
    retryable,
    tryFallback,
    detail: capDetail(detail),
  }
}

// Returns error.message when the body is JSON of shape { error: { message } }, else the raw body.
function extractMessage(bodyText: string): string {
  try {
    const parsed: unknown = JSON.parse(bodyText)
    if (typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
      const error = (parsed as { error: unknown }).error
      if (typeof error === 'object' && error !== null && 'message' in error) {
        const message = (error as { message: unknown }).message
        if (typeof message === 'string') return message
      }
    }
  } catch {
    // Not JSON: fall through to the raw body.
  }
  return bodyText
}

export function classifyGeminiHttpError(status: number, bodyText: string): GeminiFailure {
  const message = extractMessage(bodyText)
  if (status === 402 || CREDIT_PATTERN.test(message)) {
    return failure('out_of_credit', status, false, false, bodyText)
  }
  if (status === 401 || status === 403 || KEY_PATTERN.test(message)) {
    return failure('bad_key', status, false, false, bodyText)
  }
  if (status === 429) return failure('rate_limited', status, true, true, bodyText)
  if (status === 404) return failure('model_not_found', status, false, true, bodyText)
  if (status >= 500) return failure('server', status, true, true, bodyText)
  return failure('unknown', status, false, true, bodyText)
}

export function classifyGeminiException(err: unknown): GeminiFailure {
  const detail = err instanceof Error ? err.message : String(err)
  return failure('network', null, true, true, detail)
}

export function blockedFailure(reason: string): GeminiFailure {
  return failure('blocked', null, false, true, reason)
}
