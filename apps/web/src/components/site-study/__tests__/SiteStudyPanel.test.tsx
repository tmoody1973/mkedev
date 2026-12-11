import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParcelRecord } from '@/lib/site-study/types'
import type { Limits } from '@/lib/site-study/numbers'
import { installMemoryStorage } from '@/lib/site-study/__tests__/memoryStorage'
import {
  resetSiteStudyStore,
  selectDerived,
  useSiteStudyStore,
  type SavedOption,
  type SiteStudyState,
} from '@/stores/siteStudyStore'
import { SiteStudyPanel } from '../SiteStudyPanel'
import { OptionsCompare } from '../OptionsCompare'

const W = 0.00045
const H = 0.000493
const X0 = -87.9071
const Y0 = 43.0408
const OUTLINE: ParcelRecord['outline'] = [
  [X0, Y0], [X0 + W, Y0], [X0 + W, Y0 + H], [X0, Y0 + H], [X0, Y0],
]

function record(patch: Partial<ParcelRecord> = {}): ParcelRecord {
  return {
    taxKey: '3920714110',
    address: '100 N Test St',
    zoning: 'C9F(A)',
    lotAreaSqFt: 21600,
    outline: OUTLINE,
    existing: { storeys: null, buildingAreaSqFt: null, yearBuilt: null, units: null },
    isCornerLot: false,
    hasHistoricCode: false,
    assessedLand: null,
    assessedImprovements: null,
    ...patch,
  }
}

const LIMITS: Limits = {
  maxHeightFt: 40,
  maxStoreys: null,
  maxFar: 2,
  maxCoveragePct: null,
  frontSetbackFt: null,
  sideSetbackFt: null,
  rearSetbackFt: null,
  note: null,
}

const original = useSiteStudyStore.getState()
const setControls = vi.fn()
const setAssumptions = vi.fn()
const overrideLimit = vi.fn()
const saveOption = vi.fn()
const removeOption = vi.fn()
const close = vi.fn()

function seed(patch: Partial<SiteStudyState> = {}): void {
  useSiteStudyStore.setState({
    isOpen: true,
    status: 'ready',
    record: record(),
    limits: LIMITS,
    provenance: 'draft, not yet checked',
    limitsSource: 'Draft table, section 295-503',
    ...patch,
    controls: { ...useSiteStudyStore.getState().controls, frontEdges: [0], ...patch.controls },
  })
}

beforeEach(() => {
  installMemoryStorage()
  vi.clearAllMocks()
  resetSiteStudyStore()
  useSiteStudyStore.setState({
    setControls, setAssumptions, overrideLimit, saveOption, removeOption, close,
  })
})

afterEach(() => {
  cleanup()
  useSiteStudyStore.setState({
    setControls: original.setControls,
    setAssumptions: original.setAssumptions,
    overrideLimit: original.overrideLimit,
    saveOption: original.saveOption,
    removeOption: original.removeOption,
    close: original.close,
  })
})

function savedOption(id: SavedOption['id'], storeys: number): SavedOption {
  const base = useSiteStudyStore.getState()
  const derived = selectDerived({
    record: base.record, controls: { ...base.controls, storeys }, assumptions: base.assumptions, limits: base.limits,
  })
  if (!derived?.numbers) throw new Error('fixture has no numbers')
  return { id, controls: { ...base.controls, storeys }, numbers: derived.numbers, rows: derived.rows }
}

describe('SiteStudyPanel basics', () => {
  it('shows the banner, header and a labelled section', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(screen.getByRole('region', { name: 'Site study' })).toBeTruthy()
    expect(screen.getByText('Early estimate, not a zoning determination.')).toBeTruthy()
    expect(screen.getByText('100 N Test St')).toBeTruthy()
    expect(screen.getByText(/C9F\(A\)/)).toBeTruthy()
  })

  it('Close study calls close', () => {
    seed()
    render(<SiteStudyPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Close study' }))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('shows Over limit on the height row for an over-height study', () => {
    seed({ controls: { ...useSiteStudyStore.getState().controls, storeys: 8 } })
    render(<SiteStudyPanel />)
    const row = screen.getByTestId('row-height')
    expect(within(row).getByText('Over limit')).toBeTruthy()
  })

  it('shows Within limit when under', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(within(screen.getByTestId('row-height')).getByText('Within limit')).toBeTruthy()
  })

  it('changing the storeys slider calls setControls', () => {
    seed()
    render(<SiteStudyPanel />)
    fireEvent.change(screen.getByLabelText('Storeys'), { target: { value: '5' } })
    expect(setControls).toHaveBeenCalledWith({ storeys: 5 })
  })

  it('Street side rotates every front edge, so a corner lot keeps two', () => {
    useSiteStudyStore.setState({ setControls: original.setControls })
    seed({ record: record({ isCornerLot: true }) })
    useSiteStudyStore.setState({ controls: { ...useSiteStudyStore.getState().controls, frontEdges: [0, 1] } })
    render(<SiteStudyPanel />)
    fireEvent.click(screen.getByRole('button', { name: /Street side/ }))
    expect(useSiteStudyStore.getState().controls.frontEdges).toEqual([1, 2])
  })

  it('Street side says it is a guess until pressed once', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(screen.getByRole('button', { name: 'Street side (guessed) – press to change' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Street side/ }))
    expect(setControls).toHaveBeenCalledWith({ frontEdges: [1] })
    expect(screen.getByRole('button', { name: 'Street side – press to change' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /guessed/ })).toBeNull()
  })

  it('shape buttons set the shape and mark the chosen one pressed', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(screen.getByRole('button', { name: 'Full lot' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'L shape' }))
    expect(setControls).toHaveBeenCalledWith({ shape: 'L' })
  })

  it('depth input only shows for shapes that use it', () => {
    seed()
    const { unmount } = render(<SiteStudyPanel />)
    expect(screen.queryByLabelText('Depth (ft)')).toBeNull()
    unmount()
    seed({ controls: { ...useSiteStudyStore.getState().controls, shape: 'bar' } })
    render(<SiteStudyPanel />)
    expect(screen.getByLabelText('Depth (ft)')).toBeTruthy()
  })
})

describe('states', () => {
  it('loading shows a status skeleton', () => {
    seed({ status: 'loading', record: null })
    render(<SiteStudyPanel />)
    const s = screen.getByRole('status')
    expect(s.textContent).toContain('Loading the city record…')
    expect(screen.queryByText('Early estimate, not a zoning determination.')).toBeNull()
  })

  it('error shows copy and a Close study button', () => {
    seed({ status: 'error', record: null })
    render(<SiteStudyPanel />)
    expect(screen.getByText("Couldn't load this lot's city record. Close the study and try again.")).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close study' }))
    expect(close).toHaveBeenCalled()
  })

  it('irregular shows its message, no numbers table, but header and Close study', () => {
    seed({ status: 'irregular' })
    render(<SiteStudyPanel />)
    expect(screen.getByText('This lot is too irregular to study automatically yet.')).toBeTruthy()
    expect(screen.queryByTestId('numbers-table')).toBeNull()
    expect(screen.getByText('100 N Test St')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Close study' })).toBeTruthy()
    expect(screen.getByText('Early estimate, not a zoning determination.')).toBeTruthy()
  })

  it('setbacks that leave no buildable area keep the limit editors and say why; undoing brings numbers back', () => {
    useSiteStudyStore.setState({ overrideLimit: original.overrideLimit })
    seed()
    render(<SiteStudyPanel />)
    act(() => useSiteStudyStore.getState().overrideLimit('frontSetbackFt', 500))
    expect(useSiteStudyStore.getState().status).toBe('ready')
    expect(screen.getByLabelText('Front setback limit (ft)')).toBeTruthy()
    expect(screen.getByText(/These setbacks leave no buildable area/)).toBeTruthy()
    expect(screen.queryByText('This lot is too irregular to study automatically yet.')).toBeNull()
    expect(within(screen.getByTestId('row-height')).getAllByText('—').length).toBeGreaterThan(0)
    act(() => useSiteStudyStore.getState().overrideLimit('frontSetbackFt', 0))
    expect(screen.queryByText(/These setbacks leave no buildable area/)).toBeNull()
    expect(within(screen.getByTestId('row-height')).getByText('Within limit')).toBeTruthy()
  })

  it('planned development shows its copy above an editable limits table', () => {
    seed({
      isPlannedDevelopment: true,
      provenance: 'unchecked',
      limitsSource: null,
      limits: { ...LIMITS, maxHeightFt: null, maxFar: null },
    })
    render(<SiteStudyPanel />)
    expect(
      screen.getByText('This lot is in a planned development. Its limits are set by a site-specific plan. Type them in to study it.'),
    ).toBeTruthy()
    expect(screen.getByLabelText('Height limit (ft)')).toBeTruthy()
  })
})

describe('historic warning', () => {
  const WARN = 'This lot has a historic designation on record. Demolition needs city approval.'
  it('shows for clear on a historic lot', () => {
    seed({
      record: record({ hasHistoricCode: true }),
      controls: { ...useSiteStudyStore.getState().controls, start: 'clear' },
    })
    render(<SiteStudyPanel />)
    expect(screen.getByText(WARN)).toBeTruthy()
  })
  it('does not show for empty on a historic lot', () => {
    seed({ record: record({ hasHistoricCode: true }) })
    render(<SiteStudyPanel />)
    expect(screen.queryByText(WARN)).toBeNull()
  })
  it('does not show for clear on a non-historic lot', () => {
    seed({ controls: { ...useSiteStudyStore.getState().controls, start: 'clear' } })
    render(<SiteStudyPanel />)
    expect(screen.queryByText(WARN)).toBeNull()
  })
})

describe('limits table', () => {
  it('draft row shows its label and the source', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(within(screen.getByTestId('row-height')).getByText('draft, not yet checked')).toBeTruthy()
    expect(screen.getByText('Draft table, section 295-503')).toBeTruthy()
  })

  it('an edited limit row shows edited while others keep the draft label', () => {
    seed({ editedLimitKeys: ['maxHeightFt'] })
    render(<SiteStudyPanel />)
    expect(within(screen.getByTestId('row-height')).getByText('edited')).toBeTruthy()
    expect(within(screen.getByTestId('row-far')).getByText('draft, not yet checked')).toBeTruthy()
  })

  it('typing a limit for a key with no row calls overrideLimit', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(within(screen.getByTestId('row-storeys')).queryByText(/limit|condition/i)).toBeNull()
    fireEvent.change(screen.getByLabelText('Storeys limit'), { target: { value: '6' } })
    expect(overrideLimit).toHaveBeenCalledWith('maxStoreys', 6)
  })

  it('clearing a limit input sets no limit', () => {
    seed()
    render(<SiteStudyPanel />)
    fireEvent.change(screen.getByLabelText('Height limit (ft)'), { target: { value: '' } })
    expect(overrideLimit).toHaveBeenCalledWith('maxHeightFt', null)
  })

  it('a negative or non-numeric limit does not call the store', () => {
    seed()
    render(<SiteStudyPanel />)
    fireEvent.change(screen.getByLabelText('Height limit (ft)'), { target: { value: '-5' } })
    fireEvent.change(screen.getByLabelText('Height limit (ft)'), { target: { value: 'abc' } })
    expect(overrideLimit).not.toHaveBeenCalled()
  })

  it('renders limits.note in full', () => {
    seed({ limits: { ...LIMITS, note: 'Bulk is set by a design review that these numbers do not capture.' } })
    render(<SiteStudyPanel />)
    expect(screen.getByText('Bulk is set by a design review that these numbers do not capture.')).toBeTruthy()
  })
})

describe('assumptions and homes', () => {
  it('wires usable share and average home size', () => {
    seed()
    render(<SiteStudyPanel />)
    fireEvent.change(screen.getByLabelText('Usable share'), { target: { value: '0.8' } })
    expect(setAssumptions).toHaveBeenCalledWith({ usableShare: 0.8 })
    fireEvent.change(screen.getByLabelText('Average home sq ft'), { target: { value: '900' } })
    expect(setAssumptions).toHaveBeenCalledWith({ avgHomeSqFt: 900 })
  })

  it('rejects zero, NaN and usable share above 1', () => {
    seed()
    render(<SiteStudyPanel />)
    fireEvent.change(screen.getByLabelText('Usable share'), { target: { value: '1.5' } })
    fireEvent.change(screen.getByLabelText('Usable share'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Average home sq ft'), { target: { value: '-3' } })
    fireEvent.change(screen.getByLabelText('Average home sq ft'), { target: { value: 'x' } })
    expect(setAssumptions).not.toHaveBeenCalled()
  })
})

describe('start choice and existing building', () => {
  const withBuilding = (): ParcelRecord =>
    record({ existing: { storeys: 2, buildingAreaSqFt: 43200, yearBuilt: 1966, units: 10 } })

  it('Keep and change is disabled with a reason when there is no building', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(screen.getByRole('button', { name: 'Keep and change' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText('No building on record for this lot.')).toBeTruthy()
  })

  it('start buttons call setControls and mark the chosen one', () => {
    seed({ record: withBuilding() })
    render(<SiteStudyPanel />)
    expect(screen.getByRole('button', { name: 'Empty lot' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Clear and rebuild' }))
    expect(setControls).toHaveBeenCalledWith({ start: 'clear' })
  })

  it('switching to keep with no existing restores it from the record', () => {
    seed({ record: withBuilding() })
    render(<SiteStudyPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Keep and change' }))
    expect(setControls).toHaveBeenCalledWith({
      start: 'keep',
      existing: { storeys: 2, areaSqFt: 43200 },
    })
  })

  it('shows the City record says line with editable storeys and area, year read-only', () => {
    seed({
      record: withBuilding(),
      controls: { ...useSiteStudyStore.getState().controls, existing: { storeys: 2, areaSqFt: 43200 } },
    })
    render(<SiteStudyPanel />)
    expect(screen.getByText(/City record says/)).toBeTruthy()
    expect(screen.getByText(/1966/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Existing storeys'), { target: { value: '3' } })
    expect(setControls).toHaveBeenCalledWith({ existing: { storeys: 3, areaSqFt: 43200 } })
    fireEvent.change(screen.getByLabelText('Existing building area (sq ft)'), { target: { value: '50000' } })
    expect(setControls).toHaveBeenCalledWith({ existing: { storeys: 2, areaSqFt: 50000 } })
    setControls.mockClear()
    fireEvent.change(screen.getByLabelText('Existing storeys'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Existing building area (sq ft)'), { target: { value: '-1' } })
    expect(setControls).not.toHaveBeenCalled()
  })

  it('shows the mismatch notice only when the record disagrees with the outline', () => {
    const matching = { storeys: 2, areaSqFt: 43200 }
    seed({
      record: withBuilding(),
      controls: { ...useSiteStudyStore.getState().controls, existing: matching },
    })
    const { unmount } = render(<SiteStudyPanel />)
    expect(screen.queryByText(/does not match this lot's outline/)).toBeNull()
    unmount()
    seed({
      record: withBuilding(),
      controls: { ...useSiteStudyStore.getState().controls, start: 'keep', existing: { storeys: 2, areaSqFt: 5000 } },
    })
    render(<SiteStudyPanel />)
    expect(
      screen.getByText("City record says 5,000 sq ft over 2 storeys, which does not match this lot's outline. Check the figures above."),
    ).toBeTruthy()
  })
})

describe('mismatch notice by start', () => {
  const existing = { storeys: 2, areaSqFt: 5000 }
  const withBad = (start: 'empty' | 'clear' | 'keep'): void =>
    seed({
      record: record({ existing: { storeys: 2, buildingAreaSqFt: 5000, yearBuilt: 1966, units: 4 } }),
      controls: { ...useSiteStudyStore.getState().controls, start, existing },
    })

  it.each(['empty', 'clear'] as const)('is hidden under %s', (start) => {
    withBad(start)
    render(<SiteStudyPanel />)
    expect(screen.queryByText(/does not match this lot's outline/)).toBeNull()
  })

  it('is shown under keep', () => {
    withBad('keep')
    render(<SiteStudyPanel />)
    expect(screen.getByText(/does not match this lot's outline/)).toBeTruthy()
  })
})

describe('spec copy', () => {
  it('says one parcel, one district and what is tested', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(screen.getByText(/One parcel, one district/)).toBeTruthy()
    expect(screen.getByText(/Only height, storeys, floor area ratio, coverage and setbacks are tested/)).toBeTruthy()
  })

  it('Clear and rebuild states what is removed', () => {
    seed({
      record: record({ existing: { storeys: 1, buildingAreaSqFt: 4000, yearBuilt: 1966, units: 4 } }),
      controls: { ...useSiteStudyStore.getState().controls, start: 'clear', existing: { storeys: 1, areaSqFt: 4000 } },
    })
    render(<SiteStudyPanel />)
    expect(screen.getByText('Removed: 4,000 sq ft, 1 storey, built 1966.')).toBeTruthy()
  })

  it('has no removed line under Empty lot', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(screen.queryByText(/^Removed:/)).toBeNull()
  })
})

describe('shape that does not fit', () => {
  const controls = (patch: object) => ({ ...useSiteStudyStore.getState().controls, ...patch })

  it('says so near the shape buttons, with the depth', () => {
    seed({ limits: { ...LIMITS, maxHeightFt: null, maxFar: null }, controls: controls({ shape: 'courtyard', depthFt: 60 }) })
    render(<SiteStudyPanel />)
    expect(screen.getByText("This shape doesn't fit at 60 ft depth; showing the full buildable area.")).toBeTruthy()
  })

  it('is silent when the shape fits', () => {
    seed({ limits: { ...LIMITS, maxHeightFt: null, maxFar: null }, controls: controls({ shape: 'courtyard', depthFt: 30 }) })
    render(<SiteStudyPanel />)
    expect(screen.queryByText(/doesn't fit/)).toBeNull()
  })
})

describe('lot area header', () => {
  it('is unchanged when the record is used', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(screen.getByText('C9F(A) · 21,600 sq ft lot')).toBeTruthy()
  })

  it('names the outline and the record when the record does not fit', () => {
    seed({ record: record({ lotAreaSqFt: 3_446_597_880 }) })
    render(<SiteStudyPanel />)
    const derived = selectDerived(useSiteStudyStore.getState())
    expect(derived?.lotArea.source).toBe('outline')
    expect(
      screen.getByText(
        /^C9F\(A\) · [\d,]+ sq ft lot \(from map outline; city record says 3,446,597,880 sq ft, which doesn't fit this lot\)$/,
      ),
    ).toBeTruthy()
  })

  it('computes FAR against the outline for a garbage record', () => {
    seed({ record: record({ lotAreaSqFt: 3_446_597_880 }), limits: { ...LIMITS, maxFar: 0.01 } })
    render(<SiteStudyPanel />)
    expect(within(screen.getByTestId('row-far')).getByText('Over limit')).toBeTruthy()
  })
})

describe('limits not tested', () => {
  const NOTE = 'Coverage is 70% or 85% depending on the building type.'

  it('says Not tested, see note on blank rows when the district has a note', () => {
    seed({ limits: { ...LIMITS, note: NOTE } })
    render(<SiteStudyPanel />)
    expect(within(screen.getByTestId('row-coverage')).getByText('Not tested, see note')).toBeTruthy()
    expect(screen.queryByText('No limit on record')).toBeNull()
  })

  it('keeps No limit on record when there is no note', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(within(screen.getByTestId('row-coverage')).getByText('No limit on record')).toBeTruthy()
  })

  it('puts the note above the numbers table', () => {
    seed({ limits: { ...LIMITS, note: NOTE } })
    render(<SiteStudyPanel />)
    const note = screen.getByText(NOTE)
    const table = screen.getByRole('table')
    expect(note.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('captions the faint zoning outline', () => {
    seed()
    render(<SiteStudyPanel />)
    expect(screen.getByText('Setbacks not on record are not applied.')).toBeTruthy()
  })
})

describe('plural storeys in the panel', () => {
  it('says 1 storey, not 1 storeys', () => {
    seed({
      record: record({ existing: { storeys: 1, buildingAreaSqFt: 4000, yearBuilt: null, units: 1 } }),
      controls: { ...useSiteStudyStore.getState().controls, start: 'keep', existing: { storeys: 1, areaSqFt: 4000 } },
    })
    render(<SiteStudyPanel />)
    const text = screen.getByRole('region', { name: 'Existing building' }).textContent ?? ''
    expect(text).toContain('1 storey')
    expect(text).not.toContain('1 storeys')
  })
})

describe('saved options keep the new wording', () => {
  it('shows Not tested, see note in the compare table', () => {
    seed({ limits: { ...LIMITS, note: 'Depends on building type.' } })
    const base = useSiteStudyStore.getState()
    const derived = selectDerived(base)
    if (!derived?.numbers) throw new Error('fixture has no numbers')
    const option: SavedOption = { id: 'A', controls: base.controls, numbers: derived.numbers, rows: derived.rows }
    render(<OptionsCompare options={[option]} onRemove={removeOption} />)
    expect(screen.getAllByText('Not tested, see note').length).toBeGreaterThan(0)
  })
})

describe('saving options', () => {
  it('Save option calls saveOption', () => {
    seed()
    render(<SiteStudyPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Save option' }))
    expect(saveOption).toHaveBeenCalledTimes(1)
  })

  it('Save option is disabled at three options', () => {
    seed()
    useSiteStudyStore.setState({ options: [savedOption('A', 2), savedOption('B', 3), savedOption('C', 4)] })
    render(<SiteStudyPanel />)
    expect(screen.getByRole('button', { name: 'Save option' }).hasAttribute('disabled')).toBe(true)
  })
})

describe('OptionsCompare', () => {
  it('shows a column per option, the as-saved line, and removes by id', () => {
    seed()
    const options = [savedOption('A', 2), savedOption('B', 6)]
    render(<OptionsCompare options={options} onRemove={removeOption} />)
    expect(screen.getByText('Option A')).toBeTruthy()
    expect(screen.getByText('Option B')).toBeTruthy()
    expect(screen.getByText('Verdicts are as they were when each option was saved.')).toBeTruthy()
    expect(screen.getAllByText('Over limit').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Remove option B' }))
    expect(removeOption).toHaveBeenCalledWith('B')
  })

  it('renders nothing with no options', () => {
    const { container } = render(<OptionsCompare options={[]} onRemove={removeOption} />)
    expect(container.textContent).toBe('')
  })
})
