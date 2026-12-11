'use client'

import type { JSX } from 'react'
import { useDerivedStudy, useSiteStudyStore, type DerivedStudy } from '@/stores/siteStudyStore'
import { NumbersTable } from './NumbersTable'
import { OptionsCompare } from './OptionsCompare'
import { StudyControls } from './StudyControls'
import { DraftInput } from './DraftInput'
import { chipClass, fmtInt, parsePositive, parseShare } from './format'

const MAX_OPTIONS = 3
const SECTION_CLASS = 'h-full overflow-y-auto bg-stone-50 p-4 text-stone-900 dark:bg-stone-900 dark:text-stone-100'
const CARD_CLASS =
  'border-2 border-black p-3 shadow-[4px_4px_0_0_black] dark:border-white dark:shadow-[4px_4px_0_0_white]'

function CloseButton(): JSX.Element {
  const close = useSiteStudyStore((s) => s.close)
  return (
    <button type="button" className={chipClass(false)} onClick={close}>
      Close study
    </button>
  )
}

function Banner(): JSX.Element {
  return (
    <p className="border-2 border-black bg-amber-400 p-2 text-sm font-medium text-stone-900 dark:border-white">
      Early estimate, not a zoning determination.
    </p>
  )
}

function lotAreaText(lot: DerivedStudy['lotArea']): string {
  const size = `${fmtInt(lot.sqFt)} sq ft lot`
  if (lot.source === 'record') return size
  if (lot.recordSqFt === null) return `${size} (from map outline)`
  return `${size} (from map outline; city record says ${fmtInt(lot.recordSqFt)} sq ft, which doesn't fit this lot)`
}

function Homes(): JSX.Element | null {
  const derived = useDerivedStudy()
  const assumptions = useSiteStudyStore((s) => s.assumptions)
  const setAssumptions = useSiteStudyStore((s) => s.setAssumptions)
  const numbers = derived?.numbers
  if (!numbers) return null
  return (
    <div className={`${CARD_CLASS} space-y-2`}>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-stone-600 dark:text-stone-400">Floor area</dt>
          <dd className="font-mono text-lg">{fmtInt(numbers.floorAreaSqFt)} sq ft</dd>
        </div>
        <div>
          <dt className="text-stone-600 dark:text-stone-400">Estimated homes</dt>
          <dd className="font-mono text-lg">{fmtInt(numbers.estimatedHomes)}</dd>
        </div>
      </dl>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <label className="space-y-1">
          <span>Usable share</span>
          <DraftInput label="Usable share" value={String(assumptions.usableShare)}
            parse={parseShare} onCommit={(n) => setAssumptions({ usableShare: n })} />
        </label>
        <label className="space-y-1">
          <span>Average home sq ft</span>
          <DraftInput label="Average home sq ft" value={String(assumptions.avgHomeSqFt)}
            parse={parsePositive} onCommit={(n) => setAssumptions({ avgHomeSqFt: n })} />
        </label>
      </div>
    </div>
  )
}

export function SiteStudyPanel(): JSX.Element | null {
  const status = useSiteStudyStore((s) => s.status)
  const record = useSiteStudyStore((s) => s.record)
  const isPlanned = useSiteStudyStore((s) => s.isPlannedDevelopment)
  const options = useSiteStudyStore((s) => s.options)
  const saveOption = useSiteStudyStore((s) => s.saveOption)
  const removeOption = useSiteStudyStore((s) => s.removeOption)
  const derived = useDerivedStudy()

  if (status === 'idle') return null

  if (status === 'loading') {
    return (
      <section aria-label="Site study" className={SECTION_CLASS}>
        <div role="status" className="animate-pulse space-y-3">
          <p className="font-head text-lg">Loading the city record…</p>
          <div className="h-6 w-2/3 bg-stone-300 dark:bg-stone-700" />
          <div className="h-24 bg-stone-300 dark:bg-stone-700" />
          <div className="h-40 bg-stone-300 dark:bg-stone-700" />
        </div>
        <CloseButton />
      </section>
    )
  }

  const header = (
    <header className="flex items-start justify-between gap-2">
      <div>
        <h2 className="font-head text-xl">{record ? record.address : 'Site study'}</h2>
        {record && (
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {record.zoning}
            {derived && ` · ${lotAreaText(derived.lotArea)}`}
          </p>
        )}
      </div>
      <CloseButton />
    </header>
  )

  if (status === 'error') {
    return (
      <section aria-label="Site study" className={`${SECTION_CLASS} space-y-4`}>
        {header}
        <Banner />
        <p role="alert" className={CARD_CLASS}>
          Couldn&apos;t load this lot&apos;s city record. Close the study and try again.
        </p>
      </section>
    )
  }

  if (status === 'irregular') {
    return (
      <section aria-label="Site study" className={`${SECTION_CLASS} space-y-4`}>
        {header}
        <Banner />
        <p className={CARD_CLASS}>This lot is too irregular to study automatically yet.</p>
      </section>
    )
  }

  return (
    <section aria-label="Site study" className={`${SECTION_CLASS} space-y-4`}>
      {header}
      <Banner />
      <p className="text-xs text-stone-600 dark:text-stone-400">
        One parcel, one district: combined lots, and lots in more than one district, are not supported yet.
        Only height, storeys, floor area ratio, coverage and setbacks are tested.
      </p>
      <StudyControls />
      {isPlanned && (
        <p className={CARD_CLASS}>
          This lot is in a planned development. Its limits are set by a site-specific plan. Type them in to study it.
        </p>
      )}
      <NumbersTable />
      <Homes />
      <div className="space-y-3">
        <button type="button" className={chipClass(false)}
          disabled={options.length >= MAX_OPTIONS || !derived?.numbers}
          onClick={saveOption}>
          Save option
        </button>
        <OptionsCompare options={options} onRemove={removeOption} />
      </div>
    </section>
  )
}
