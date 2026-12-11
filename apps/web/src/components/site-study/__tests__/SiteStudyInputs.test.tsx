import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParcelRecord } from '@/lib/site-study/types'
import { installMemoryStorage } from '@/lib/site-study/__tests__/memoryStorage'
import { resetSiteStudyStore, useSiteStudyStore } from '@/stores/siteStudyStore'
import { SiteStudyPanel } from '../SiteStudyPanel'

// These run against the REAL store actions, so a typed value really round-trips.
const W = 0.00045
const H = 0.000493
const X0 = -87.9071
const Y0 = 43.0408
const RECORD: ParcelRecord = {
  taxKey: '3920714110',
  address: '100 N Test St',
  zoning: 'C9F(A)',
  lotAreaSqFt: 21600,
  outline: [[X0, Y0], [X0 + W, Y0], [X0 + W, Y0 + H], [X0, Y0 + H], [X0, Y0]],
  existing: { storeys: null, buildingAreaSqFt: null, yearBuilt: null, units: null },
  isCornerLot: false,
  hasHistoricCode: false,
  assessedLand: null,
  assessedImprovements: null,
}
const LIMITS = {
  maxHeightFt: 40, maxStoreys: null, maxFar: 2, maxCoveragePct: null,
  frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null, note: null,
}
const get = () => useSiteStudyStore.getState()

function seed(): void {
  useSiteStudyStore.setState({
    isOpen: true, status: 'ready', record: RECORD, limits: LIMITS,
    provenance: 'draft, not yet checked', limitsSource: null,
    controls: { ...get().controls, frontEdges: [0] },
  })
}

beforeEach(() => {
  installMemoryStorage()
  resetSiteStudyStore()
})
afterEach(cleanup)

describe('typing into limit boxes (real store)', () => {
  it('typing 12 into the storeys limit keeps focus and stores 12', async () => {
    seed()
    const user = userEvent.setup()
    render(<SiteStudyPanel />)
    const input = screen.getByLabelText('Storeys limit')
    await user.click(input)
    await user.keyboard('12')
    expect(get().limits?.maxStoreys).toBe(12)
    const after = screen.getByLabelText('Storeys limit')
    expect(after).toBe(input)
    expect(document.activeElement).toBe(input)
  })

  it('clearing a limit to empty keeps the input mounted', async () => {
    seed()
    useSiteStudyStore.getState().overrideLimit('maxStoreys', 5)
    const user = userEvent.setup()
    render(<SiteStudyPanel />)
    const input = screen.getByLabelText('Storeys limit')
    await user.click(input)
    await user.clear(input)
    expect(get().limits?.maxStoreys).toBeNull()
    expect(screen.getByLabelText('Storeys limit')).toBe(input)
    expect(document.activeElement).toBe(input)
  })

  it('selecting all in Usable share and typing 0.5 stores 0.5', async () => {
    seed()
    const user = userEvent.setup()
    render(<SiteStudyPanel />)
    const input = screen.getByLabelText('Usable share')
    await user.click(input)
    await user.clear(input)
    await user.keyboard('0.5')
    expect(get().assumptions.usableShare).toBe(0.5)
  })

  it('a key with no verdict row shows a dash and no verdict text', () => {
    seed()
    render(<SiteStudyPanel />)
    const row = screen.getByTestId('row-storeys')
    expect(within(row).getAllByText('—').length).toBeGreaterThanOrEqual(2)
    expect(within(row).queryByText(/limit|condition/i)).toBeNull()
  })

  it('always lists all seven rows in the same order', () => {
    seed()
    render(<SiteStudyPanel />)
    const ids = screen.getAllByTestId(/^row-/).map((r) => r.getAttribute('data-testid'))
    expect(ids).toEqual(['height', 'storeys', 'far', 'coverage', 'front', 'side', 'rear'].map((k) => `row-${k}`))
  })
})

describe('step back', () => {
  it('caps "above floor" one below the top storey', async () => {
    seed()
    useSiteStudyStore.setState({
      controls: { ...get().controls, storeys: 3, stepBack: { aboveFloor: 1, distanceFt: 10 } },
    })
    const user = userEvent.setup()
    render(<SiteStudyPanel />)
    const input = screen.getByLabelText('Step back above floor')
    await user.clear(input)
    await user.keyboard('9')
    expect(get().controls.stepBack?.aboveFloor).toBe(2)
  })
})

describe('loading state', () => {
  it('has a Close study button that calls close', async () => {
    useSiteStudyStore.setState({ isOpen: true, status: 'loading', record: null })
    const close = vi.fn()
    const original = get().close
    useSiteStudyStore.setState({ close })
    const user = userEvent.setup()
    render(<SiteStudyPanel />)
    await user.click(screen.getByRole('button', { name: 'Close study' }))
    expect(close).toHaveBeenCalledTimes(1)
    useSiteStudyStore.setState({ close: original })
  })
})
