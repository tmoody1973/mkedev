import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

  it('Street side moves the front edge to the next lot edge', () => {
    seed()
    render(<SiteStudyPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Street side' }))
    expect(setControls).toHaveBeenCalledWith({ frontEdges: [1] })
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
      controls: { ...useSiteStudyStore.getState().controls, existing: { storeys: 2, areaSqFt: 5000 } },
    })
    render(<SiteStudyPanel />)
    expect(
      screen.getByText("City record says 5,000 sq ft over 2 storeys, which does not match this lot's outline. Check the figures above."),
    ).toBeTruthy()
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
