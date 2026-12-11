'use client'

import type { JSX, ReactNode } from 'react'
import { ringArea } from '@/lib/site-study/geometry'
import { recordMismatch } from '@/lib/site-study/numbers'
import type { ShapeKind, StartKind, Use } from '@/lib/site-study/pieces'
import { useDerivedStudy, useSiteStudyStore } from '@/stores/siteStudyStore'
import { FIELD_CLASS, chipClass, fmtInt, parsePositive } from './format'

const SHAPES: ReadonlyArray<{ kind: ShapeKind; label: string }> = [
  { kind: 'full', label: 'Full lot' },
  { kind: 'bar', label: 'Bar' },
  { kind: 'L', label: 'L shape' },
  { kind: 'U', label: 'U shape' },
  { kind: 'courtyard', label: 'Courtyard' },
  { kind: 'podiumTower', label: 'Podium and tower' },
]
const SHAPES_WITH_DEPTH: ReadonlySet<ShapeKind> = new Set(['bar', 'L', 'U', 'courtyard'])
const USES: ReadonlyArray<{ use: Use; label: string }> = [
  { use: 'homes', label: 'Homes' },
  { use: 'retail', label: 'Retail' },
  { use: 'office', label: 'Office' },
]
const STEP_BACK_DEFAULT = { aboveFloor: 3, distanceFt: 10 }

function Field({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function StudyControls(): JSX.Element | null {
  const derived = useDerivedStudy()
  const record = useSiteStudyStore((s) => s.record)
  const controls = useSiteStudyStore((s) => s.controls)
  const setControls = useSiteStudyStore((s) => s.setControls)

  if (!record || !derived) return null

  const recordArea = record.existing.buildingAreaSqFt
  const hasBuilding = recordArea !== null && recordArea > 0
  const recordStoreys = Math.max(1, Math.round(record.existing.storeys ?? 1))
  const recordExisting = hasBuilding ? { storeys: recordStoreys, areaSqFt: recordArea } : null
  const shownExisting = controls.existing ?? recordExisting
  const mismatch =
    shownExisting !== null &&
    recordMismatch(shownExisting.areaSqFt, ringArea(derived.lot), shownExisting.storeys).differs

  const chooseStart = (start: StartKind): void => {
    if (start === 'keep' && controls.existing === null && recordExisting !== null) {
      setControls({ start, existing: recordExisting })
    } else {
      setControls({ start })
    }
  }

  const editExisting = (patch: Partial<{ storeys: number; areaSqFt: number }>): void => {
    if (shownExisting === null) return
    setControls({ existing: { ...shownExisting, ...patch } })
  }

  const showHistoricWarning = controls.start === 'clear' && record.hasHistoricCode

  return (
    <div className="space-y-4">
      <section aria-label="Start" className="space-y-2">
        <h3 className="font-head text-lg">Start from</h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={chipClass(controls.start === 'empty')}
            aria-pressed={controls.start === 'empty'} onClick={() => chooseStart('empty')}>
            Empty lot
          </button>
          <button type="button" className={chipClass(controls.start === 'clear')}
            aria-pressed={controls.start === 'clear'} onClick={() => chooseStart('clear')}>
            Clear and rebuild
          </button>
          <button type="button" className={chipClass(controls.start === 'keep')}
            aria-pressed={controls.start === 'keep'}
            disabled={controls.existing === null && !hasBuilding}
            onClick={() => chooseStart('keep')}>
            Keep and change
          </button>
        </div>
        {controls.existing === null && !hasBuilding && (
          <p className="text-xs text-stone-600 dark:text-stone-400">No building on record for this lot.</p>
        )}
        {showHistoricWarning && (
          <p role="alert" className="border-2 border-black bg-amber-100 p-2 text-sm dark:border-white dark:text-stone-900">
            This lot has a historic designation on record. Demolition needs city approval.
          </p>
        )}
      </section>

      {hasBuilding && shownExisting && (
        <section aria-label="Existing building" className="space-y-2 text-sm">
          <p>
            City record says{' '}
            <span className="font-mono">{fmtInt(shownExisting.areaSqFt)} sq ft</span> over{' '}
            <span className="font-mono">{shownExisting.storeys}</span> storeys
            {record.existing.yearBuilt !== null && (
              <>, <span>built {record.existing.yearBuilt}</span></>
            )}
            . Edit the figures if they look wrong.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Existing storeys">
              <input type="number" min={1} step={1} className={FIELD_CLASS}
                value={shownExisting.storeys}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  if (Number.isInteger(n) && n >= 1) editExisting({ storeys: n })
                }} />
            </Field>
            <Field label="Existing building area (sq ft)">
              <input type="number" min={1} className={FIELD_CLASS}
                value={shownExisting.areaSqFt}
                onChange={(e) => {
                  const n = parsePositive(e.target.value)
                  if (n !== undefined) editExisting({ areaSqFt: n })
                }} />
            </Field>
          </div>
          {mismatch && (
            <p className="border-2 border-black bg-amber-100 p-2 dark:border-white dark:text-stone-900">
              {`City record says ${fmtInt(shownExisting.areaSqFt)} sq ft over ${shownExisting.storeys} storeys, which does not match this lot's outline. Check the figures above.`}
            </p>
          )}
        </section>
      )}

      {controls.start !== 'keep' && (
        <section aria-label="Shape" className="space-y-2">
          <h3 className="font-head text-lg">Shape</h3>
          <div className="flex flex-wrap gap-2">
            {SHAPES.map((s) => (
              <button key={s.kind} type="button" className={chipClass(controls.shape === s.kind)}
                aria-pressed={controls.shape === s.kind} onClick={() => setControls({ shape: s.kind })}>
                {s.label}
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Controls" className="space-y-3">
        <div className="space-y-1 text-sm">
          <label htmlFor="site-study-storeys">Storeys</label>
          <div className="flex items-center gap-2">
            <input id="site-study-storeys" type="range" min={1} max={40} step={1} className="w-full"
              value={controls.storeys}
              onChange={(e) => setControls({ storeys: Number(e.target.value) })} />
            <span className="w-8 font-mono text-sm">{controls.storeys}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Ground floor use">
            <select className={FIELD_CLASS} value={controls.groundUse}
              onChange={(e) => setControls({ groundUse: e.target.value as Use })}>
              {USES.map((u) => <option key={u.use} value={u.use}>{u.label}</option>)}
            </select>
          </Field>
          {SHAPES_WITH_DEPTH.has(controls.shape) && controls.start !== 'keep' && (
            <Field label="Depth (ft)">
              <input type="number" min={1} className={FIELD_CLASS} value={controls.depthFt}
                onChange={(e) => {
                  const n = parsePositive(e.target.value)
                  if (n !== undefined) setControls({ depthFt: n })
                }} />
            </Field>
          )}
          <Field label="Ground floor height (ft)">
            <input type="number" min={1} className={FIELD_CLASS} value={controls.groundFloorFt}
              onChange={(e) => {
                const n = parsePositive(e.target.value)
                if (n !== undefined) setControls({ groundFloorFt: n })
              }} />
          </Field>
          <Field label="Upper floor height (ft)">
            <input type="number" min={1} className={FIELD_CLASS} value={controls.upperFloorFt}
              onChange={(e) => {
                const n = parsePositive(e.target.value)
                if (n !== undefined) setControls({ upperFloorFt: n })
              }} />
          </Field>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={controls.stepBack !== null}
            onChange={(e) => setControls({ stepBack: e.target.checked ? STEP_BACK_DEFAULT : null })} />
          Step back the upper floors
        </label>
        {controls.stepBack && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Step back above floor">
              <input type="number" min={1} className={FIELD_CLASS} value={controls.stepBack.aboveFloor}
                onChange={(e) => {
                  const n = parsePositive(e.target.value)
                  if (n !== undefined && controls.stepBack) {
                    setControls({ stepBack: { ...controls.stepBack, aboveFloor: Math.round(n) } })
                  }
                }} />
            </Field>
            <Field label="Step back distance (ft)">
              <input type="number" min={1} className={FIELD_CLASS} value={controls.stepBack.distanceFt}
                onChange={(e) => {
                  const n = parsePositive(e.target.value)
                  if (n !== undefined && controls.stepBack) {
                    setControls({ stepBack: { ...controls.stepBack, distanceFt: n } })
                  }
                }} />
            </Field>
          </div>
        )}

        {/* ponytail: button, not a tap on the map; add map tapping if people ask */}
        <button type="button" className={chipClass(false)}
          onClick={() =>
            setControls({ frontEdges: [((controls.frontEdges[0] ?? 0) + 1) % derived.lot.length] })
          }>
          Street side
        </button>
      </section>
    </div>
  )
}
