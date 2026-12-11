'use client'

import { useState, type JSX } from 'react'
import { FIELD_CLASS } from './format'

interface DraftInputProps<T> {
  label: string
  /** What the store currently holds, as text. */
  value: string
  /** Turn typed text into a value to commit, or undefined to ignore it. */
  parse: (raw: string) => T | undefined
  onCommit: (parsed: T) => void
  placeholder?: string
}

/**
 * Keeps what the user is typing while the box has focus, so they can clear it,
 * type "0." on the way to "0.5", or pass through a value the store would reject.
 * Only valid text is committed; on blur the box shows the store's value again.
 * Text input on purpose: number inputs report '' for half-typed text.
 */
export function DraftInput<T>({ label, value, parse, onCommit, placeholder }: DraftInputProps<T>): JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      className={FIELD_CLASS}
      value={draft ?? value}
      placeholder={placeholder}
      onChange={(e) => {
        setDraft(e.target.value)
        const parsed = parse(e.target.value)
        if (parsed !== undefined) onCommit(parsed)
      }}
      onBlur={() => setDraft(null)}
    />
  )
}
