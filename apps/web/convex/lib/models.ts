// Single source of truth for every Gemini model name in the app.
// Plain constants only: no "use node", importable from Convex and from src/.

export type ThinkingLevel = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH'

export interface ModelSpec {
  readonly id: string
  readonly label: string
  readonly minThinking: ThinkingLevel | null
}

export interface ModelPair {
  readonly primary: ModelSpec
  readonly fallback: ModelSpec
}

export const MODELS = {
  reasoning: {
    primary: { id: 'gemini-4-neon', label: 'Gemini 4 Neon', minThinking: 'LOW' },
    fallback: { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash', minThinking: 'MINIMAL' },
  },
  image: {
    primary: { id: 'gemini-nano-banana-3', label: 'Nano Banana 3', minThinking: null },
    fallback: { id: 'gemini-3-pro-image-preview', label: 'Nano Banana Pro', minThinking: null },
  },
  bulk: {
    primary: { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash', minThinking: 'MINIMAL' },
    fallback: { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', minThinking: null },
  },
  // contextCache.ts only: needs createCachedContent, which Neon cannot do.
  cached: {
    primary: { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash', minThinking: 'MINIMAL' },
    fallback: { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', minThinking: null },
  },
} as const satisfies Record<string, ModelPair>

export const IMAGE_LIMITS = {
  perUserPerDay: 30,
  allUsersPerDay: 300,
  maxInputPx: 2048,
  outputSize: '2K',
  optionsPerRun: 3,
} as const

const THINKING_ORDER: readonly ThinkingLevel[] = ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH']

function isThinkingLevel(value: string): value is ThinkingLevel {
  return (THINKING_ORDER as readonly string[]).includes(value)
}

export function clampThinking(
  model: ModelSpec,
  requested: string | undefined,
): ThinkingLevel | undefined {
  if (model.minThinking === null || requested === undefined) return undefined
  if (!isThinkingLevel(requested)) return model.minThinking
  const minIndex = THINKING_ORDER.indexOf(model.minThinking)
  return THINKING_ORDER.indexOf(requested) < minIndex ? model.minThinking : requested
}
