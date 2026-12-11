'use client'

import { useState, type JSX } from 'react'
import type { VerdictRow } from '@/lib/site-study/numbers'
import { useDerivedStudy, useSiteStudyStore, type LimitKey } from '@/stores/siteStudyStore'
import {
  FIELD_CLASS,
  LIMIT_FIELDS,
  ROW_TO_LIMIT_KEY,
  fmtRowValue,
  parseLimit,
  verdictClass,
} from './format'

interface LimitInputProps {
  label: string
  value: number | null
  onCommit: (value: number | null) => void
}

/** Keeps what the user is typing while focused, so "4." and "4.5" both work. */
function LimitInput({ label, value, onCommit }: LimitInputProps): JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      className={FIELD_CLASS}
      value={draft ?? (value === null ? '' : String(value))}
      placeholder="none"
      onChange={(e) => {
        setDraft(e.target.value)
        const parsed = parseLimit(e.target.value)
        if (parsed !== undefined) onCommit(parsed)
      }}
      onBlur={() => setDraft(null)}
    />
  )
}

export function NumbersTable(): JSX.Element | null {
  const derived = useDerivedStudy()
  const limits = useSiteStudyStore((s) => s.limits)
  const provenance = useSiteStudyStore((s) => s.provenance)
  const limitsSource = useSiteStudyStore((s) => s.limitsSource)
  const editedLimitKeys = useSiteStudyStore((s) => s.editedLimitKeys)
  const overrideLimit = useSiteStudyStore((s) => s.overrideLimit)

  if (!derived?.numbers || !limits) return null

  const rows = derived.rows
  const rowKeys = new Set<VerdictRow['key']>(rows.map((r) => r.key))
  const rowsWithoutRow = LIMIT_FIELDS.filter((f) => !rowKeys.has(f.rowKey))
  const labelFor = (rowKey: VerdictRow['key']): string =>
    LIMIT_FIELDS.find((f) => f.rowKey === rowKey)?.label ?? rowKey

  const provenanceOf = (limitKey: LimitKey): string =>
    editedLimitKeys.includes(limitKey) ? 'edited' : (provenance ?? 'unchecked')

  return (
    <div data-testid="numbers-table" className="space-y-2">
      <table className="w-full border-2 border-black text-sm dark:border-white">
        <thead className="bg-stone-100 text-left dark:bg-stone-800">
          <tr>
            <th className="p-2">Measure</th>
            <th className="p-2">Yours</th>
            <th className="p-2">Allowed</th>
            <th className="p-2">Verdict</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const limitKey = ROW_TO_LIMIT_KEY[row.key]
            return (
              <tr
                key={row.key}
                data-testid={`row-${row.key}`}
                className="border-t border-stone-300 align-top dark:border-stone-600"
              >
                <td className="p-2 font-medium">
                  {row.label}
                  <div className="text-xs font-normal text-stone-600 dark:text-stone-400">
                    {provenanceOf(limitKey)}
                  </div>
                </td>
                <td className="p-2 font-mono">
                  {fmtRowValue(row.key, row.yours)}
                  {row.unit ? ` ${row.unit}` : ''}
                </td>
                <td className="w-28 p-2">
                  <LimitInput
                    label={labelFor(row.key)}
                    value={row.limit}
                    onCommit={(v) => overrideLimit(limitKey, v)}
                  />
                </td>
                <td className="p-2">
                  <span className={verdictClass(row.verdict)}>{row.verdict}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {rowsWithoutRow.length > 0 && (
        <fieldset className="border-2 border-dashed border-stone-400 p-2 dark:border-stone-500">
          <legend className="px-1 text-xs text-stone-600 dark:text-stone-400">
            Limits with no row yet. Type one to add it.
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {rowsWithoutRow.map((f) => (
              <label key={f.limitKey} className="space-y-1 text-xs">
                <span>{f.label}</span>
                <LimitInput
                  label={f.label}
                  value={limits[f.limitKey]}
                  onCommit={(v) => overrideLimit(f.limitKey, v)}
                />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {limitsSource && (
        <p className="text-xs text-stone-600 dark:text-stone-400">{limitsSource}</p>
      )}
      {limits.note && <p className="text-sm">{limits.note}</p>}
    </div>
  )
}
