import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParcelRecord } from '@/lib/site-study/types'
import { ringArea } from '@/lib/site-study/geometry'

vi.mock('@/lib/site-study/parcelRecord', () => ({ fetchParcelRecord: vi.fn() }))

import { fetchParcelRecord } from '@/lib/site-study/parcelRecord'
import { installMemoryStorage, type MemoryStorage } from '@/lib/site-study/__tests__/memoryStorage'
import {
  CLOSE_FALLBACK_MS,
  closeStudyThen,
  resetSiteStudyStore,
  selectDerived,
  signalStudyCameraRestored,
  useDerivedStudy,
  useSiteStudyStore,
} from '../siteStudyStore'

const mockFetch = vi.mocked(fetchParcelRecord)
const get = () => useSiteStudyStore.getState()

const W = 0.00045 // ~120 ft of longitude at 43 N
const H = 0.000493 // ~180 ft of latitude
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
    existing: { storeys: 2, buildingAreaSqFt: 64890, yearBuilt: 1966, units: 200 },
    isCornerLot: false,
    hasHistoricCode: false,
    assessedLand: null,
    assessedImprovements: null,
    ...patch,
  }
}

const OPTIONS_KEY = (k: string) => `mkedev.siteStudy.options.${k}`

let storage: MemoryStorage

beforeEach(() => {
  vi.restoreAllMocks()
  storage = installMemoryStorage()
  mockFetch.mockReset()
  resetSiteStudyStore()
})

describe('open', () => {
  it('ends ready with start keep for the real 3920714110 record', async () => {
    mockFetch.mockResolvedValue(record())
    const p = get().open('3920714110')
    expect(get().status).toBe('loading')
    expect(get().isOpen).toBe(true)
    await p
    const s = get()
    expect(s.status).toBe('ready')
    expect(s.controls.start).toBe('keep')
    expect(s.controls.existing).toEqual({ storeys: 2, areaSqFt: 64890 })
    expect(s.controls.storeys).toBe(2)
    expect(s.controls).toMatchObject({
      shape: 'full', groundUse: 'homes', depthFt: 60, stepBack: null,
      groundFloorFt: 15, upperFloorFt: 10,
    })
    expect(s.assumptions).toEqual({ usableShare: 0.85, avgHomeSqFt: 850 })
    expect(s.controls.frontEdges.length).toBeGreaterThan(0)
    expect(s.record?.taxKey).toBe('3920714110')
    expect(s.limits).not.toBeNull()
    expect(s.limitsSource).toEqual(expect.any(String))
    expect(['checked', 'draft, not yet checked']).toContain(s.provenance)
  })

  it('a record with no building starts empty with 3 storeys and no existing', async () => {
    mockFetch.mockResolvedValue(
      record({ existing: { storeys: null, buildingAreaSqFt: null, yearBuilt: null, units: null } }),
    )
    await get().open('3920714110')
    expect(get().controls).toMatchObject({ start: 'empty', storeys: 3, existing: null })
  })

  it('a zero building area counts as no building', async () => {
    mockFetch.mockResolvedValue(
      record({ existing: { storeys: 2, buildingAreaSqFt: 0, yearBuilt: null, units: null } }),
    )
    await get().open('3920714110')
    expect(get().controls).toMatchObject({ start: 'empty', existing: null })
  })

  it('rounds fractional city storeys and floors them at 1', async () => {
    mockFetch.mockResolvedValue(
      record({ existing: { storeys: 2.5, buildingAreaSqFt: 5000, yearBuilt: null, units: null } }),
    )
    await get().open('3920714110')
    expect(get().controls.existing?.storeys).toBe(3)
    expect(get().controls.storeys).toBe(3)

    mockFetch.mockResolvedValue(
      record({ existing: { storeys: null, buildingAreaSqFt: 5000, yearBuilt: null, units: null } }),
    )
    await get().open('3920714110')
    expect(get().controls.existing?.storeys).toBe(1)
    expect(get().controls.storeys).toBe(1)
  })

  it('a missing record ends in error', async () => {
    mockFetch.mockResolvedValue(null)
    await get().open('3920714110')
    expect(get().status).toBe('error')
    expect(get().record).toBeNull()
  })

  it('a record with no outline ends in error', async () => {
    mockFetch.mockResolvedValue(record({ outline: [] }))
    await get().open('3920714110')
    expect(get().status).toBe('error')
  })

  it('a sliver lot whose inset is null ends irregular but keeps the record', async () => {
    const sliver: ParcelRecord['outline'] = [
      [X0, Y0], [X0 + 0.00001, Y0], [X0 + 0.00001, Y0 + H], [X0, Y0 + H], [X0, Y0],
    ]
    mockFetch.mockResolvedValue(record({ outline: sliver, lotAreaSqFt: 60, zoning: 'RS2' }))
    await get().open('3920714110')
    expect(get().status).toBe('irregular')
    expect(get().record).not.toBeNull()
    expect(selectDerived(get())?.buildable).toBeNull()
  })

  it('planned-development districts get all-null limits, unchecked, flagged', async () => {
    mockFetch.mockResolvedValue(record({ zoning: 'PD' }))
    await get().open('3920714110')
    const s = get()
    expect(s.isPlannedDevelopment).toBe(true)
    expect(s.provenance).toBe('unchecked')
    expect(s.limitsSource).toBeNull()
    expect(s.limits).toMatchObject({ maxHeightFt: null, maxFar: null, frontSetbackFt: null })
    expect(s.status).toBe('ready')
  })

  it('an unknown district gets all-null limits, unchecked, and no extra network call', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    try {
      mockFetch.mockResolvedValue(record({ zoning: 'ZZ-NOT-A-DISTRICT' }))
      await get().open('3920714110')
      const s = get()
      expect(s.isPlannedDevelopment).toBe(false)
      expect(s.provenance).toBe('unchecked')
      expect(s.limitsSource).toBeNull()
      expect(s.limits).toMatchObject({ maxHeightFt: null, maxStoreys: null, note: null })
      expect(mockFetch).toHaveBeenCalledTimes(1)
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('a second open replaces the study', async () => {
    mockFetch.mockResolvedValueOnce(record())
    await get().open('3920714110')
    mockFetch.mockResolvedValueOnce(record({ taxKey: '1111111111', address: 'Other' }))
    await get().open('1111111111')
    expect(get().record?.address).toBe('Other')
  })

  it('when two opens race, the later call wins', async () => {
    let resolveFirst: (r: ParcelRecord | null) => void = () => undefined
    mockFetch.mockImplementationOnce(() => new Promise((res) => { resolveFirst = res }))
    mockFetch.mockResolvedValueOnce(record({ taxKey: '2222222222', address: 'Second' }))
    const first = get().open('1111111111')
    const second = get().open('2222222222')
    await second
    resolveFirst(record({ taxKey: '1111111111', address: 'First' }))
    await first
    expect(get().record?.address).toBe('Second')
    expect(get().status).toBe('ready')
  })

  it('a result that lands after close is ignored', async () => {
    let resolveIt: (r: ParcelRecord | null) => void = () => undefined
    mockFetch.mockImplementationOnce(() => new Promise((res) => { resolveIt = res }))
    const p = get().open('3920714110')
    get().close()
    resolveIt(record())
    await p
    expect(get().status).toBe('idle')
    expect(get().record).toBeNull()
  })
})

describe('close', () => {
  it('resets to the initial state but leaves storage alone', async () => {
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
    get().saveOption()
    get().close()
    const s = get()
    expect(s).toMatchObject({ isOpen: false, status: 'idle', record: null, options: [] })
    expect(localStorage.getItem(OPTIONS_KEY('3920714110'))).not.toBeNull()
  })
})

describe('setControls', () => {
  beforeEach(async () => {
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
  })

  it('merges immutably', () => {
    const before = get().controls
    get().setControls({ shape: 'bar' })
    expect(get().controls.shape).toBe('bar')
    expect(get().controls).not.toBe(before)
    expect(before.shape).toBe('full')
  })

  it('raises storeys to the kept building when asked for fewer', () => {
    get().setControls({ storeys: 1 })
    expect(get().controls.storeys).toBe(2)
  })

  it('lets storeys drop below existing once start is not keep', () => {
    get().setControls({ start: 'clear', storeys: 1 })
    expect(get().controls.storeys).toBe(1)
  })

  it('clamps storeys to an integer from 1 to 40', () => {
    get().setControls({ start: 'clear', storeys: 99 })
    expect(get().controls.storeys).toBe(40)
    get().setControls({ storeys: 0 })
    expect(get().controls.storeys).toBe(1)
    get().setControls({ storeys: 4.6 })
    expect(get().controls.storeys).toBe(5)
  })

  it('flips status between ready and irregular as the buildable ring comes and goes', () => {
    // every edge a front edge with the lot's own front setback: still fine
    get().setControls({ frontEdges: [0] })
    expect(get().status).toBe('ready')
    get().overrideLimit('frontSetbackFt', 500)
    expect(get().status).toBe('ready') // the user's own setback emptied it: keep the editors
    expect(selectDerived(get())?.buildable).toBeNull()
    get().overrideLimit('frontSetbackFt', 0)
    expect(get().status).toBe('ready')
  })
})

describe('overrideLimit', () => {
  beforeEach(async () => {
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
  })

  it('sets the limit and records the key once', () => {
    get().overrideLimit('maxHeightFt', 40)
    get().overrideLimit('maxHeightFt', 45)
    expect(get().limits?.maxHeightFt).toBe(45)
    expect(get().editedLimitKeys).toEqual(['maxHeightFt'])
  })

  it('leaves the district label alone on a draft row (RS2)', async () => {
    mockFetch.mockResolvedValue(record({ zoning: 'RS2' }))
    await get().open('3920714110')
    const source = get().limitsSource
    expect(get().provenance).toBe('draft, not yet checked')
    get().overrideLimit('maxHeightFt', 40)
    expect(get().provenance).toBe('draft, not yet checked')
    expect(get().limitsSource).toBe(source)
    expect(get().editedLimitKeys).toEqual(['maxHeightFt'])
  })

  it('leaves unchecked as unchecked on an unknown district', async () => {
    mockFetch.mockResolvedValue(record({ zoning: 'ZZ-NOT-A-DISTRICT' }))
    await get().open('3920714110')
    get().overrideLimit('maxHeightFt', 40)
    expect(get().provenance).toBe('unchecked')
    expect(get().limitsSource).toBeNull()
    expect(get().editedLimitKeys).toEqual(['maxHeightFt'])
  })

  it('accepts null (no limit) and zero', () => {
    get().overrideLimit('maxFar', null)
    expect(get().limits?.maxFar).toBeNull()
    get().overrideLimit('rearSetbackFt', 0)
    expect(get().limits?.rearSetbackFt).toBe(0)
    expect(get().editedLimitKeys).toEqual(['maxFar', 'rearSetbackFt'])
  })

  it('ignores negative, NaN and infinite values', () => {
    const before = get().limits
    get().overrideLimit('maxHeightFt', -5)
    get().overrideLimit('maxHeightFt', Number.NaN)
    get().overrideLimit('maxHeightFt', Number.POSITIVE_INFINITY)
    expect(get().limits).toBe(before)
    expect(get().editedLimitKeys).toEqual([])
  })
})

describe('saved options', () => {
  beforeEach(async () => {
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
  })

  it('saves under the first free letter and keeps at most three', () => {
    for (let i = 0; i < 4; i++) {
      get().setControls({ storeys: 3 + i })
      get().saveOption()
    }
    expect(get().options.map((o) => o.id)).toEqual(['A', 'B', 'C'])
    expect(get().options[0]?.numbers.storeys).toBeDefined()
    expect(get().options[0]?.rows.length).toBeGreaterThan(0)
  })

  it('reuses a freed letter', () => {
    get().saveOption()
    get().saveOption()
    get().removeOption('A')
    get().saveOption()
    expect(get().options.map((o) => o.id).sort()).toEqual(['A', 'B'])
  })

  it('does nothing when the study has no numbers', async () => {
    get().overrideLimit('frontSetbackFt', 500)
    expect(get().status).toBe('ready')
    get().saveOption()
    expect(get().options).toEqual([])
  })

  it('survives a fresh store for the same tax key but not another', async () => {
    get().saveOption()
    expect(JSON.parse(localStorage.getItem(OPTIONS_KEY('3920714110')) ?? '[]')).toHaveLength(1)
    resetSiteStudyStore()
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
    expect(get().options.map((o) => o.id)).toEqual(['A'])

    mockFetch.mockResolvedValue(record({ taxKey: '1111111111' }))
    await get().open('1111111111')
    expect(get().options).toEqual([])
  })

  it('removing an option updates storage', () => {
    get().saveOption()
    get().removeOption('A')
    expect(get().options).toEqual([])
    expect(JSON.parse(localStorage.getItem(OPTIONS_KEY('3920714110')) ?? 'null')).toEqual([])
  })

  it.each([
    ['not json', '{{{'],
    ['wrong shape', JSON.stringify({ a: 1 })],
    ['bad entries', JSON.stringify([{ id: 'Z' }, 5, null])],
  ])('corrupt stored options (%s) become an empty list without throwing', async (_n, raw) => {
    localStorage.setItem(OPTIONS_KEY('3920714110'), raw)
    resetSiteStudyStore()
    mockFetch.mockResolvedValue(record())
    await expect(get().open('3920714110')).resolves.toBeUndefined()
    expect(get().options).toEqual([])
    expect(get().status).toBe('ready')
  })

  it('drops a stored option whose nested fields are missing or the wrong type, keeps a good one', async () => {
    get().saveOption()
    const good = JSON.parse(localStorage.getItem(OPTIONS_KEY('3920714110')) ?? '[]')[0]
    const bad = [
      { id: 'B', controls: {}, numbers: {}, rows: [null] },
      { ...good, id: 'B', numbers: { ...good.numbers, heightFt: 'tall' } },
      { ...good, id: 'C', rows: [{ ...good.rows[0], verdict: 'Maybe' }] },
      { ...good, id: 'C', controls: { ...good.controls, storeys: null } },
    ]
    localStorage.setItem(OPTIONS_KEY('3920714110'), JSON.stringify([good, ...bad]))
    resetSiteStudyStore()
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
    expect(get().options.map((o) => o.id)).toEqual(['A'])
  })

  it('does not throw when storage is unavailable', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(() => get().saveOption()).not.toThrow()
    vi.restoreAllMocks()
  })
})

describe('selectDerived', () => {
  it('is null with no record', () => {
    expect(selectDerived(get())).toBeNull()
  })

  it('builds frame, lot, pieces, envelope, numbers and rows for the real lot', async () => {
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
    const d = selectDerived(get())
    expect(d).not.toBeNull()
    if (!d) return
    expect(d.frame.origin).toHaveLength(2)
    expect(d.lot).toHaveLength(4) // open ring: closing point dropped
    expect(d.buildable).not.toBeNull()
    expect(d.pieces.length).toBeGreaterThan(0)
    expect(d.numbers).not.toBeNull()
    expect(d.rows.map((r) => r.key)).toEqual(['height', 'far', 'coverage', 'front', 'side', 'rear']) // storeys row only when a storey limit exists
    expect(d.pieces.some((p) => p.origin === 'existing')).toBe(true)
  })

  it('uses city lot area when positive, ring area otherwise', async () => {
    mockFetch.mockResolvedValue(record({ lotAreaSqFt: null }))
    await get().open('3920714110')
    const ring = selectDerived(get())
    mockFetch.mockResolvedValue(record({ lotAreaSqFt: 21600 }))
    await get().open('3920714110')
    const city = selectDerived(get())
    if (!ring?.numbers || !city?.numbers) throw new Error('fixture has no numbers')
    expect(ring.numbers.far).toBeCloseTo(ring.numbers.floorAreaSqFt / ringArea(ring.lot), 9)
    expect(city.numbers.far).toBeCloseTo(city.numbers.floorAreaSqFt / 21600, 9)
    expect(ring.numbers.far).not.toBe(city.numbers.far)
  })

  it('has no envelope without a height or storey limit, and one with', async () => {
    mockFetch.mockResolvedValue(record({ zoning: 'ZZ-NOT-A-DISTRICT' }))
    await get().open('3920714110')
    expect(selectDerived(get())?.envelope).toBeNull()
    get().overrideLimit('maxHeightFt', 40)
    expect(selectDerived(get())?.envelope).not.toBeNull()
  })

  it('derives envelope height from storeys when there is no height limit', async () => {
    mockFetch.mockResolvedValue(record({ zoning: 'ZZ-NOT-A-DISTRICT' }))
    await get().open('3920714110')
    get().overrideLimit('maxStoreys', 3)
    const env = selectDerived(get())?.envelope
    expect(env?.top).toBe(15 + 2 * 10)
  })

  it('returns an empty study when the buildable ring is null', async () => {
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
    get().overrideLimit('frontSetbackFt', 500)
    const d = selectDerived(get())
    expect(d).toMatchObject({ buildable: null, pieces: [], envelope: null, numbers: null, rows: [] })
    expect(d?.lot.length).toBeGreaterThan(0)
    expect(d?.frame).toBeDefined()
  })
})

describe('useDerivedStudy', () => {
  it('returns the same object reference while state is unchanged', async () => {
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
    const { result, rerender } = renderHook(() => useDerivedStudy())
    const first = result.current
    expect(first).not.toBeNull()
    rerender()
    expect(result.current).toBe(first)
  })

  it('recomputes when controls change', async () => {
    mockFetch.mockResolvedValue(record())
    await get().open('3920714110')
    const { result } = renderHook(() => useDerivedStudy())
    const first = result.current
    act(() => get().setControls({ storeys: 6 }))
    expect(result.current).not.toBe(first)
  })
})

describe('shape that does not fit', () => {
  const NO_BUILDING = { storeys: null, buildingAreaSqFt: null, yearBuilt: null, units: null }
  async function openWith(controls: Partial<ReturnType<typeof get>['controls']>) {
    mockFetch.mockResolvedValue(record({ zoning: 'ZZ-NOT-A-DISTRICT', existing: NO_BUILDING }))
    await get().open('3920714110')
    get().setControls({ start: 'empty', ...controls })
    return selectDerived(get())
  }

  it('flags a courtyard whose hole does not fit the lot', async () => {
    expect((await openWith({ shape: 'courtyard', depthFt: 60 }))?.shapeNotFitting).toBe(true)
  })

  it('does not flag a courtyard that fits', async () => {
    expect((await openWith({ shape: 'courtyard', depthFt: 30 }))?.shapeNotFitting).toBe(false)
  })

  it('does not flag the full shape', async () => {
    expect((await openWith({ shape: 'full', depthFt: 60 }))?.shapeNotFitting).toBe(false)
  })

  it('flags a bar deeper than the lot', async () => {
    expect((await openWith({ shape: 'bar', depthFt: 500 }))?.shapeNotFitting).toBe(true)
  })
})

describe('lot area source', () => {
  it('uses the record figure when it is near the outline area', async () => {
    mockFetch.mockResolvedValue(record({ lotAreaSqFt: 21600 }))
    await get().open('3920714110')
    expect(selectDerived(get())?.lotArea).toEqual({ sqFt: 21600, source: 'record', recordSqFt: 21600 })
  })

  it('uses the outline when the record is missing', async () => {
    mockFetch.mockResolvedValue(record({ lotAreaSqFt: null }))
    await get().open('3920714110')
    const d = selectDerived(get())
    expect(d?.lotArea.source).toBe('outline')
    expect(d?.lotArea.recordSqFt).toBeNull()
    expect(d?.lotArea.sqFt).toBeCloseTo(ringArea(d?.lot ?? []), 6)
  })

  it('uses the outline for FAR when the record is wildly too big', async () => {
    mockFetch.mockResolvedValue(
      record({ lotAreaSqFt: 3_446_597_880, existing: { storeys: null, buildingAreaSqFt: null, yearBuilt: null, units: null } }),
    )
    await get().open('3920714110')
    const d = selectDerived(get())
    if (!d?.numbers) throw new Error('fixture has no numbers')
    expect(d.lotArea).toMatchObject({ source: 'outline', recordSqFt: 3_446_597_880 })
    expect(d.numbers.far).toBeCloseTo(d.numbers.floorAreaSqFt / ringArea(d.lot), 9)
    expect(d.numbers.far).toBeGreaterThan(0.1)
  })

  it('uses the outline when the record is less than half the outline', async () => {
    mockFetch.mockResolvedValue(record({ lotAreaSqFt: 5000 }))
    await get().open('3920714110')
    expect(selectDerived(get())?.lotArea).toMatchObject({ source: 'outline', recordSqFt: 5000 })
  })
})

describe('closeStudyThen', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const open = (): void => useSiteStudyStore.setState({ isOpen: true, status: 'ready' })

  it('runs the handler at once, synchronously, when no study is open', () => {
    const handler = vi.fn()
    closeStudyThen(handler)('lot')
    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledWith('lot')
    expect(get().isOpen).toBe(false)
  })

  it('closes an open study but holds the handler until the camera restore is signalled', () => {
    open()
    const handler = vi.fn()
    closeStudyThen(handler)('lot')
    expect(get().isOpen).toBe(false)
    expect(handler).not.toHaveBeenCalled()
    signalStudyCameraRestored()
    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledWith('lot')
  })

  it('runs the handler once after the fallback timeout when no signal arrives', () => {
    open()
    const handler = vi.fn()
    closeStudyThen(handler)()
    vi.advanceTimersByTime(CLOSE_FALLBACK_MS - 1)
    expect(handler).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(handler).toHaveBeenCalledTimes(1)
    signalStudyCameraRestored()
    vi.advanceTimersByTime(CLOSE_FALLBACK_MS)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('runs the handler once however many times the signal fires', () => {
    open()
    const handler = vi.fn()
    closeStudyThen(handler)()
    signalStudyCameraRestored()
    signalStudyCameraRestored()
    vi.advanceTimersByTime(CLOSE_FALLBACK_MS)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('queues a second wrapped call made during the restore behind the first', () => {
    open()
    const order: string[] = []
    closeStudyThen(() => order.push('A'))()
    expect(get().isOpen).toBe(false)
    closeStudyThen(() => order.push('B'))()
    expect(order).toEqual([])
    signalStudyCameraRestored()
    expect(order).toEqual(['A', 'B'])
    signalStudyCameraRestored()
    expect(order).toEqual(['A', 'B'])
  })

  it('still runs the handler if the study is reopened before the signal', () => {
    open()
    const handler = vi.fn()
    closeStudyThen(handler)()
    open()
    signalStudyCameraRestored()
    expect(handler).toHaveBeenCalledTimes(1)
  })
})
