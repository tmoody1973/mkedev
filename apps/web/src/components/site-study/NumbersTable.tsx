'use client'

import type { JSX } from 'react'
import type { VerdictRow } from '@/lib/site-study/numbers'
import { useDerivedStudy, useSiteStudyStore, type LimitKey } from '@/stores/siteStudyStore'
import { DraftInput } from './DraftInput'
import { LIMIT_FIELDS, fmtRowValue, parseLimit, plural, verdictClass } from './format'

const DASH = '—'

function yoursText(row: VerdictRow): string {
  if (row.key === 'storeys') return plural(row.yours, 'storey')
  return `${fmtRowValue(row.key, row.yours)}${row.unit ? ` ${row.unit}` : ''}`
}

export function NumbersTable(): JSX.Element | null {
  const derived = useDerivedStudy()
  const limits = useSiteStudyStore((s) => s.limits)
  const provenance = useSiteStudyStore((s) => s.provenance)
  const limitsSource = useSiteStudyStore((s) => s.limitsSource)
  const editedLimitKeys = useSiteStudyStore((s) => s.editedLimitKeys)
  const overrideLimit = useSiteStudyStore((s) => s.overrideLimit)

  if (!derived || !limits) return null

  const provenanceOf = (limitKey: LimitKey): string =>
    editedLimitKeys.includes(limitKey) ? 'edited' : (provenance ?? 'unchecked')

  // Always seven rows in the same order, so a limit box never unmounts while it is being typed in.
  return (
    <div data-testid="numbers-table" className="space-y-2">
      {limits.note && <p className="text-sm">{limits.note}</p>}
      {!derived.buildable && (
        <p role="alert" className="text-sm font-medium">
          These setbacks leave no buildable area. Reduce a setback to see a building.
        </p>
      )}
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
          {LIMIT_FIELDS.map((f) => {
            const row = derived.rows.find((r) => r.key === f.rowKey)
            return (
              <tr
                key={f.limitKey}
                data-testid={`row-${f.rowKey}`}
                className="border-t border-stone-300 align-top dark:border-stone-600"
              >
                <td className="p-2 font-medium">
                  {f.rowLabel}
                  <div className="text-xs font-normal text-stone-600 dark:text-stone-400">
                    {provenanceOf(f.limitKey)}
                  </div>
                </td>
                <td className="p-2 font-mono">
                  {row ? yoursText(row) : DASH}
                </td>
                <td className="w-28 p-2">
                  <DraftInput
                    label={f.label}
                    value={limits[f.limitKey] === null ? '' : String(limits[f.limitKey])}
                    parse={parseLimit}
                    onCommit={(v) => overrideLimit(f.limitKey, v)}
                    placeholder="none"
                  />
                </td>
                <td className="p-2">
                  {row ? <span className={verdictClass(row.verdict)}>{row.verdict}</span> : DASH}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {limitsSource && (
        <p className="text-xs text-stone-600 dark:text-stone-400">{limitsSource}</p>
      )}
      <p className="text-xs text-stone-600 dark:text-stone-400">
        Setbacks not on record are not applied.
      </p>
    </div>
  )
}
