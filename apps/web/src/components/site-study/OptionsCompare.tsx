'use client'

import type { JSX } from 'react'
import type { OptionId, SavedOption } from '@/stores/siteStudyStore'
import { fmtInt, fmtOne, verdictClass } from './format'

interface OptionsCompareProps {
  options: SavedOption[]
  onRemove: (id: OptionId) => void
}

export function OptionsCompare({ options, onRemove }: OptionsCompareProps): JSX.Element | null {
  if (options.length === 0) return null

  // Verdict rows can differ between options (a storey limit may appear or vanish), so use the union.
  const verdictLabels = options
    .flatMap((o) => o.rows.map((r) => ({ key: r.key, label: r.label })))
    .filter((r, i, all) => all.findIndex((x) => x.key === r.key) === i)

  const figures: Array<{ label: string; value: (o: SavedOption) => string }> = [
    { label: 'Storeys', value: (o) => fmtInt(o.numbers.storeys) },
    { label: 'Height (ft)', value: (o) => fmtOne(o.numbers.heightFt) },
    { label: 'Floor area (sq ft)', value: (o) => fmtInt(o.numbers.floorAreaSqFt) },
    { label: 'Estimated homes', value: (o) => fmtInt(o.numbers.estimatedHomes) },
  ]

  return (
    <div className="space-y-2">
      <table className="w-full border-2 border-black text-sm dark:border-white">
        <thead className="bg-stone-100 text-left dark:bg-stone-800">
          <tr>
            <th className="p-2" scope="col"><span className="sr-only">Measure</span></th>
            {options.map((o) => (
              <th key={o.id} className="p-2" scope="col">
                <span className="font-head">Option {o.id}</span>
                <button
                  type="button"
                  aria-label={`Remove option ${o.id}`}
                  onClick={() => onRemove(o.id)}
                  className="ml-2 border border-black px-1 text-xs dark:border-white"
                >
                  ×
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {figures.map((f) => (
            <tr key={f.label} className="border-t border-stone-300 dark:border-stone-600">
              <th className="p-2 text-left font-medium" scope="row">{f.label}</th>
              {options.map((o) => (
                <td key={o.id} className="p-2 font-mono">{f.value(o)}</td>
              ))}
            </tr>
          ))}
          {verdictLabels.map((v) => (
            <tr key={v.key} className="border-t border-stone-300 dark:border-stone-600">
              <th className="p-2 text-left font-medium" scope="row">{v.label}</th>
              {options.map((o) => {
                const row = o.rows.find((r) => r.key === v.key)
                return (
                  <td key={o.id} className="p-2">
                    {row ? <span className={verdictClass(row.verdict)}>{row.verdict}</span> : '—'}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-stone-600 dark:text-stone-400">
        Verdicts are as they were when each option was saved.
      </p>
    </div>
  )
}
