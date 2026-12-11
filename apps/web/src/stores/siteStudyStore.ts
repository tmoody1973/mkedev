import { useMemo } from 'react'
import { create } from 'zustand'
import { fetchParcelRecord } from '@/lib/site-study/parcelRecord'
import { frameFor, ringArea, ringToFeet, type LocalFrame, type Pt } from '@/lib/site-study/geometry'
import {
  buildPieces,
  buildableRing,
  envelopePiece,
  guessFrontEdges,
  MAX_STOREYS,
  type Controls,
  type Piece,
} from '@/lib/site-study/pieces'
import {
  existingOnlyKeys,
  studyNumbers,
  verdictRows,
  type Assumptions,
  type Limits,
  type StudyNumbers,
  type Verdict,
  type VerdictRow,
} from '@/lib/site-study/numbers'
import { limitsFor, type Provenance } from '@/lib/site-study/zoningLimits'
import type { ParcelRecord } from '@/lib/site-study/types'

// =============================================================================
// Site study store: one open lot, its controls, limits and up to 3 saved options.
// =============================================================================

export type OptionId = 'A' | 'B' | 'C'
export type StudyStatus = 'idle' | 'loading' | 'ready' | 'irregular' | 'error'
export type LimitKey = Exclude<keyof Limits, 'note'>

export interface SavedOption {
  id: OptionId
  controls: Controls
  numbers: StudyNumbers
  rows: VerdictRow[]
}

export interface SiteStudyState {
  isOpen: boolean
  status: StudyStatus
  record: ParcelRecord | null
  controls: Controls
  assumptions: Assumptions
  limits: Limits | null
  provenance: Provenance | null
  limitsSource: string | null
  isPlannedDevelopment: boolean
  editedLimitKeys: string[]
  options: SavedOption[]
  open: (taxKey: string) => Promise<void>
  close: () => void
  setControls: (patch: Partial<Controls>) => void
  setAssumptions: (patch: Partial<Assumptions>) => void
  overrideLimit: (key: LimitKey, value: number | null) => void
  saveOption: () => void
  removeOption: (id: OptionId) => void
}

export interface DerivedStudy {
  frame: LocalFrame
  lot: Pt[]
  buildable: Pt[] | null
  pieces: Piece[]
  envelope: Piece | null
  numbers: StudyNumbers | null
  rows: VerdictRow[]
  /** True when the chosen shape does not fit, so the drawing is the full buildable area. */
  shapeNotFitting: boolean
  /** The lot area every figure uses, where it came from, and the city record's figure. */
  lotArea: { sqFt: number; source: 'record' | 'outline'; recordSqFt: number | null }
}

type DerivedInput = Pick<SiteStudyState, 'record' | 'controls' | 'assumptions' | 'limits'>

const OPTION_IDS: readonly OptionId[] = ['A', 'B', 'C']
const DEFAULT_GROUND_FLOOR_FT = 15
const DEFAULT_UPPER_FLOOR_FT = 10
const DEFAULT_STOREYS = 3
const DEFAULT_DEPTH_FT = 60
const SHAPES_THAT_CAN_FALL_BACK: ReadonlySet<Controls['shape']> = new Set(['bar', 'L', 'U', 'courtyard'])
const SHAPE_FITS_SHARE = 0.99
const RECORD_AREA_MAX_RATIO = 2
const RECORD_AREA_MIN_RATIO = 0.5
const OPTIONS_KEY_PREFIX = 'mkedev.siteStudy.options.'

const NO_LIMITS: Limits = {
  maxHeightFt: null,
  maxStoreys: null,
  maxFar: null,
  maxCoveragePct: null,
  frontSetbackFt: null,
  sideSetbackFt: null,
  rearSetbackFt: null,
  note: null,
}

const DEFAULT_CONTROLS: Controls = {
  start: 'empty',
  shape: 'full',
  storeys: DEFAULT_STOREYS,
  groundUse: 'homes',
  depthFt: DEFAULT_DEPTH_FT,
  stepBack: null,
  groundFloorFt: DEFAULT_GROUND_FLOOR_FT,
  upperFloorFt: DEFAULT_UPPER_FLOOR_FT,
  frontEdges: [],
  existing: null,
}

const DEFAULT_ASSUMPTIONS: Assumptions = { usableShare: 0.85, avgHomeSqFt: 850 }

const INITIAL: Pick<
  SiteStudyState,
  | 'isOpen' | 'status' | 'record' | 'controls' | 'assumptions' | 'limits'
  | 'provenance' | 'limitsSource' | 'isPlannedDevelopment' | 'editedLimitKeys' | 'options'
> = {
  isOpen: false,
  status: 'idle',
  record: null,
  controls: DEFAULT_CONTROLS,
  assumptions: DEFAULT_ASSUMPTIONS,
  limits: null,
  provenance: null,
  limitsSource: null,
  isPlannedDevelopment: false,
  editedLimitKeys: [],
  options: [],
}

// ponytail: a module counter is enough to make the latest open() win; a request id per store would only matter with several stores.
let latestOpen = 0

// ----- pure helpers -----------------------------------------------------------

function lotRing(record: ParcelRecord): { frame: LocalFrame; lot: Pt[] } {
  const frame = frameFor(record.outline)
  return { frame, lot: ringToFeet(frame, record.outline) }
}

function setbacksOf(limits: Limits): { front: number; side: number; rear: number } {
  return {
    front: limits.frontSetbackFt ?? 0,
    side: limits.sideSetbackFt ?? 0,
    rear: limits.rearSetbackFt ?? 0,
  }
}

function envelopeHeight(limits: Limits, controls: Controls): number | null {
  if (limits.maxHeightFt !== null) return limits.maxHeightFt
  if (limits.maxStoreys !== null) {
    return controls.groundFloorFt + (limits.maxStoreys - 1) * controls.upperFloorFt
  }
  return null
}

function groundFootprint(pieces: Piece[]): number {
  return pieces
    .filter((p) => p.base === 0)
    .reduce((sum, p) => {
      const [outer, ...holes] = p.rings
      return sum + (outer ? ringArea(outer) - holes.reduce((a, h) => a + ringArea(h), 0) : 0)
    }, 0)
}

/** The shape falls back to the whole buildable area when its footprint is (nearly) the full shape's. */
function shapeFallsBack(lot: Pt[], buildable: Pt[], controls: Controls, pieces: Piece[]): boolean {
  if (controls.start === 'keep' || !SHAPES_THAT_CAN_FALL_BACK.has(controls.shape)) return false
  const full = groundFootprint(buildPieces(lot, buildable, { ...controls, shape: 'full' }))
  return full > 0 && groundFootprint(pieces) >= SHAPE_FITS_SHARE * full
}

function chooseLotArea(record: ParcelRecord, lot: Pt[]): DerivedStudy['lotArea'] {
  const outline = ringArea(lot)
  const rec = record.lotAreaSqFt !== null && record.lotAreaSqFt > 0 ? record.lotAreaSqFt : null
  const plausible =
    rec !== null && rec <= RECORD_AREA_MAX_RATIO * outline && rec >= RECORD_AREA_MIN_RATIO * outline
  return plausible
    ? { sqFt: rec, source: 'record', recordSqFt: rec }
    : { sqFt: outline, source: 'outline', recordSqFt: rec }
}

export function selectDerived(s: DerivedInput): DerivedStudy | null {
  const { record, controls, assumptions } = s
  if (!record) return null
  const limits = s.limits ?? NO_LIMITS
  const { frame, lot } = lotRing(record)
  const buildable = buildableRing(lot, setbacksOf(limits), controls.frontEdges)
  const lotArea = chooseLotArea(record, lot)
  if (!buildable) {
    return {
      frame, lot, buildable: null, pieces: [], envelope: null, numbers: null, rows: [],
      shapeNotFitting: false, lotArea,
    }
  }
  const pieces = buildPieces(lot, buildable, controls)
  const envelope = envelopePiece(buildable, envelopeHeight(limits, controls))
  const lotAreaSqFt = lotArea.sqFt
  const numbers = studyNumbers(pieces, lot, lotAreaSqFt, controls.frontEdges, assumptions)
  const existingPieces = pieces.filter((p) => p.origin === 'existing')
  const existingOnly =
    existingPieces.length > 0
      ? studyNumbers(existingPieces, lot, lotAreaSqFt, controls.frontEdges, assumptions)
      : null
  const flags = existingOnlyKeys(numbers, existingOnly)
  const hasNewPieces = pieces.some((p) => p.origin === 'new')
  return {
    frame,
    lot,
    buildable,
    pieces,
    envelope,
    numbers,
    rows: verdictRows(numbers, limits, hasNewPieces, flags, limits.note !== null),
    shapeNotFitting: shapeFallsBack(lot, buildable, controls, pieces),
    lotArea,
  }
}

/** Components use this, never useSiteStudyStore(selectDerived): a selector returning a fresh object re-renders forever. */
export function useDerivedStudy(): DerivedStudy | null {
  const record = useSiteStudyStore((s) => s.record)
  const controls = useSiteStudyStore((s) => s.controls)
  const assumptions = useSiteStudyStore((s) => s.assumptions)
  const limits = useSiteStudyStore((s) => s.limits)
  return useMemo(
    () => selectDerived({ record, controls, assumptions, limits }),
    [record, controls, assumptions, limits],
  )
}

/**
 * 'irregular' means the lot was unusable when opened. A study that was ready stays ready when the
 * user's own edits empty the buildable area, so the editors stay on screen to undo it.
 */
function statusFor(input: DerivedInput, previous: StudyStatus): 'ready' | 'irregular' {
  const d = selectDerived(input)
  return (d && d.buildable) || previous === 'ready' ? 'ready' : 'irregular'
}

function startingControls(record: ParcelRecord, lot: Pt[]): Controls {
  const area = record.existing.buildingAreaSqFt
  const hasBuilding = area !== null && area > 0
  const existingStoreys = Math.max(1, Math.round(record.existing.storeys ?? 1))
  return {
    ...DEFAULT_CONTROLS,
    start: hasBuilding ? 'keep' : 'empty',
    storeys: hasBuilding ? existingStoreys : DEFAULT_STOREYS,
    existing: hasBuilding ? { storeys: existingStoreys, areaSqFt: area } : null,
    frontEdges: guessFrontEdges(lot, record.isCornerLot),
  }
}

function startingLimits(zoning: string): Pick<
  SiteStudyState,
  'limits' | 'provenance' | 'limitsSource' | 'isPlannedDevelopment'
> {
  const found = limitsFor(zoning)
  if (found !== null && found !== 'planned-development') {
    return {
      limits: found.limits,
      provenance: found.provenance,
      limitsSource: found.source,
      isPlannedDevelopment: false,
    }
  }
  return {
    limits: NO_LIMITS,
    provenance: 'unchecked',
    limitsSource: null,
    isPlannedDevelopment: found === 'planned-development',
  }
}

function clampStoreys(n: number, fallback: number): number {
  if (!Number.isFinite(n)) return fallback
  return Math.min(MAX_STOREYS, Math.max(1, Math.round(n)))
}

// ----- saved options storage --------------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const VERDICTS: ReadonlySet<unknown> = new Set<Verdict>([
  'Within limit', 'Over limit', 'No limit on record', 'Not tested, see note', 'Existing condition',
])
const NUMBER_FIELDS_OF_NUMBERS = [
  'heightFt', 'storeys', 'floorAreaSqFt', 'existingFloorAreaSqFt', 'addedFloorAreaSqFt',
  'far', 'coveragePct', 'estimatedHomes',
] as const

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function isControls(v: unknown): boolean {
  if (!isRecord(v)) return false
  const { stepBack, existing, frontEdges } = v
  return (
    typeof v.start === 'string' && typeof v.shape === 'string' && typeof v.groundUse === 'string' &&
    isNum(v.storeys) && isNum(v.depthFt) && isNum(v.groundFloorFt) && isNum(v.upperFloorFt) &&
    Array.isArray(frontEdges) && frontEdges.every(isNum) &&
    (stepBack === null || (isRecord(stepBack) && isNum(stepBack.aboveFloor) && isNum(stepBack.distanceFt))) &&
    (existing === null || (isRecord(existing) && isNum(existing.storeys) && isNum(existing.areaSqFt)))
  )
}

function isStudyNumbers(v: unknown): boolean {
  if (!isRecord(v)) return false
  const sb = v.setbacksFt
  return (
    NUMBER_FIELDS_OF_NUMBERS.every((k) => isNum(v[k])) &&
    isRecord(sb) && isNum(sb.front) && isNum(sb.side) && isNum(sb.rear)
  )
}

function isVerdictRow(v: unknown): boolean {
  return (
    isRecord(v) && typeof v.key === 'string' && typeof v.label === 'string' &&
    isNum(v.yours) && (v.limit === null || isNum(v.limit)) && typeof v.unit === 'string' &&
    VERDICTS.has(v.verdict)
  )
}

function isSavedOption(v: unknown): v is SavedOption {
  return (
    isRecord(v) &&
    OPTION_IDS.includes(v.id as OptionId) &&
    isControls(v.controls) &&
    isStudyNumbers(v.numbers) &&
    Array.isArray(v.rows) && v.rows.every(isVerdictRow)
  )
}

function loadOptions(taxKey: string): SavedOption[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(OPTIONS_KEY_PREFIX + taxKey)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    return parsed.filter(isSavedOption).filter((o) => {
      if (seen.has(o.id)) return false
      seen.add(o.id)
      return true
    })
  } catch {
    return []
  }
}

function persistOptions(taxKey: string, options: SavedOption[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(OPTIONS_KEY_PREFIX + taxKey, JSON.stringify(options))
  } catch (error) {
    console.warn('site study: could not save options', error)
  }
}

// ----- store ------------------------------------------------------------------

export const useSiteStudyStore = create<SiteStudyState>()((set, get) => ({
  ...INITIAL,

  open: async (taxKey) => {
    const token = ++latestOpen
    set({ ...INITIAL, isOpen: true, status: 'loading' })
    const record = await fetchParcelRecord(taxKey)
    if (token !== latestOpen) return
    if (!record || record.outline.length < 4) {
      set({ status: 'error' })
      return
    }
    const { lot } = lotRing(record)
    const next = {
      record,
      controls: startingControls(record, lot),
      assumptions: DEFAULT_ASSUMPTIONS,
      ...startingLimits(record.zoning),
      editedLimitKeys: [],
      options: loadOptions(record.taxKey),
    }
    set({ ...next, status: statusFor(next, 'loading') })
  },

  close: () => {
    latestOpen++
    set({ ...INITIAL })
  },

  setControls: (patch) => {
    const s = get()
    const merged: Controls = { ...s.controls, ...patch }
    const floor = merged.start === 'keep' && merged.existing ? merged.existing.storeys : 1
    const controls: Controls = {
      ...merged,
      storeys: clampStoreys(Math.max(merged.storeys, floor), s.controls.storeys),
    }
    set({ controls, status: s.record ? statusFor({ ...s, controls }, s.status) : s.status })
  },

  setAssumptions: (patch) => set((s) => ({ assumptions: { ...s.assumptions, ...patch } })),

  overrideLimit: (key, value) => {
    if (value !== null && !(Number.isFinite(value) && value >= 0)) return
    const s = get()
    const limits: Limits = { ...(s.limits ?? NO_LIMITS), [key]: value }
    const editedLimitKeys = s.editedLimitKeys.includes(key)
      ? s.editedLimitKeys
      : [...s.editedLimitKeys, key]
    set({
      limits,
      editedLimitKeys,
      status: s.record ? statusFor({ ...s, limits }, s.status) : s.status,
    })
  },

  saveOption: () => {
    const s = get()
    const derived = selectDerived(s)
    const id = OPTION_IDS.find((l) => !s.options.some((o) => o.id === l))
    if (!s.record || !derived?.numbers || !id) return
    const options = [...s.options, { id, controls: s.controls, numbers: derived.numbers, rows: derived.rows }]
    persistOptions(s.record.taxKey, options)
    set({ options })
  },

  removeOption: (id) => {
    const s = get()
    const options = s.options.filter((o) => o.id !== id)
    if (s.record) persistOptions(s.record.taxKey, options)
    set({ options })
  },
}))

/** Test helper: back to the empty, closed study (does not touch storage). */
export function resetSiteStudyStore(): void {
  latestOpen++
  clearTimeout(afterCloseTimer)
  afterCloseTimer = undefined
  afterClose = []
  useSiteStudyStore.setState({ ...INITIAL })
}

// ponytail: module-level queue, not store state, so no function ever sits in the Zustand state.
/** runAfterAppCamera's 2500 ms safety + the 800 ms restore ease + margin; only matters if the hook never signals. */
export const CLOSE_FALLBACK_MS = 3500
let afterClose: Array<() => void> = []
let afterCloseTimer: ReturnType<typeof setTimeout> | undefined

function flushAfterClose(): void {
  clearTimeout(afterCloseTimer)
  afterCloseTimer = undefined
  const queued = afterClose
  afterClose = []
  queued.forEach((run) => {
    try {
      run()
    } catch (error) {
      console.error('[site-study] action queued behind the study close failed', error)
    }
  })
}

/** useStudyLayers calls this once the close's camera restore has finished (or there was nothing to restore). */
export function signalStudyCameraRestored(): void {
  flushAfterClose()
}

/**
 * Wraps an action that must not fight the study's camera: address select, conversation select,
 * parcel Ask, parcel Visualize. With no study open it runs at once. With one open it closes the
 * study and runs the action only after the close's camera restore has finished (signalled by
 * useStudyLayers, or after CLOSE_FALLBACK_MS if nothing signals), so the restore cannot undo the
 * action's own camera move. Any return value is dropped, because the call may be deferred.
 */
export function closeStudyThen<A extends unknown[]>(handler: (...args: A) => unknown): (...args: A) => void {
  return (...args) => {
    const { isOpen, close } = useSiteStudyStore.getState()
    // Not open and nothing waiting: run now. A restore still in flight keeps its place in line.
    if (!isOpen && afterClose.length === 0) {
      handler(...args)
      return
    }
    afterClose.push(() => void handler(...args))
    afterCloseTimer ??= setTimeout(flushAfterClose, CLOSE_FALLBACK_MS)
    if (isOpen) close()
  }
}
