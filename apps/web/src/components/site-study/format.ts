import type { Verdict, VerdictRow } from '@/lib/site-study/numbers'
import type { LimitKey } from '@/stores/siteStudyStore'

/** Every limit the user may type, in table order, with its accessible label. */
export const LIMIT_FIELDS: ReadonlyArray<{ rowKey: VerdictRow['key']; limitKey: LimitKey; rowLabel: string; label: string }> = [
  { rowKey: 'height', rowLabel: 'Height', limitKey: 'maxHeightFt', label: 'Height limit (ft)' },
  { rowKey: 'storeys', rowLabel: 'Storeys', limitKey: 'maxStoreys', label: 'Storeys limit' },
  { rowKey: 'far', rowLabel: 'Floor area ratio', limitKey: 'maxFar', label: 'Floor area ratio limit' },
  { rowKey: 'coverage', rowLabel: 'Lot coverage', limitKey: 'maxCoveragePct', label: 'Lot coverage limit (%)' },
  { rowKey: 'front', rowLabel: 'Front setback', limitKey: 'frontSetbackFt', label: 'Front setback limit (ft)' },
  { rowKey: 'side', rowLabel: 'Side setback', limitKey: 'sideSetbackFt', label: 'Side setback limit (ft)' },
  { rowKey: 'rear', rowLabel: 'Rear setback', limitKey: 'rearSetbackFt', label: 'Rear setback limit (ft)' },
]

export const FIELD_CLASS =
  'h-9 w-full border-2 border-black bg-white px-2 font-mono text-sm text-stone-900 dark:border-white dark:bg-stone-800 dark:text-stone-100'

export const CHIP_CLASS =
  'border-2 border-black px-3 py-1.5 text-sm font-medium dark:border-white disabled:cursor-not-allowed disabled:opacity-50'

export function chipClass(selected: boolean): string {
  return `${CHIP_CLASS} ${
    selected
      ? 'bg-sky-500 text-white shadow-[2px_2px_0_0_black] dark:shadow-[2px_2px_0_0_white]'
      : 'bg-white text-stone-900 dark:bg-stone-900 dark:text-stone-100'
  }`
}

const NAMED_VERDICT_CLASS: Record<Verdict, string> = {
  'Within limit': 'bg-emerald-200 text-stone-900',
  'Over limit': 'bg-red-300 text-stone-900',
  'No limit on record': 'bg-stone-200 text-stone-900',
  'Existing condition': 'bg-amber-200 text-stone-900',
  'Not tested, see note': 'bg-stone-200 text-stone-900',
}

export function verdictClass(v: Verdict): string {
  return `inline-block border border-black px-1.5 py-0.5 text-xs font-semibold ${NAMED_VERDICT_CLASS[v]}`
}

/** "1 storey", "2 storeys": the count with its noun, plural unless exactly one. */
export function plural(n: number, noun: string): string {
  return `${fmtInt(n)} ${n === 1 ? noun : `${noun}s`}`
}

/** Whole numbers with thousands separators. */
export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

/** At most one decimal. */
export function fmtOne(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 1 })
}

export function fmtFar(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 0 })
}

/** Format one table figure by its row. A null limit is an em dash. */
export function fmtRowValue(key: VerdictRow['key'], value: number | null): string {
  if (value === null) return '—'
  if (key === 'far') return fmtFar(value)
  if (key === 'storeys') return fmtInt(value)
  return fmtOne(value)
}

/**
 * Typed limit text: empty means "no limit" (null), a non-negative number is that
 * number, anything else is undefined (ignore it).
 */
export function parseLimit(raw: string): number | null | undefined {
  const text = raw.trim()
  if (text === '') return null
  const n = Number(text)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

/** A positive finite number, else undefined. */
export function parsePositive(raw: string): number | undefined {
  const n = Number(raw)
  return raw.trim() !== '' && Number.isFinite(n) && n > 0 ? n : undefined
}

/** An integer of at least 1, else undefined. */
export function parseWholeNumber(raw: string): number | undefined {
  const n = parsePositive(raw)
  return n !== undefined && Number.isInteger(n) ? n : undefined
}

/** A share above 0 and at most 1, else undefined. */
export function parseShare(raw: string): number | undefined {
  const n = parsePositive(raw)
  return n !== undefined && n <= 1 ? n : undefined
}
