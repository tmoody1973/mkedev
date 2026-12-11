import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { ParcelRecord } from '@/lib/site-study/types'

const mapState = vi.hoisted(() => {
  const listeners = new Set<() => void>()
  const state = {
    map: null as unknown,
    is3DMode: false,
    listeners,
    setIs3DMode: (() => undefined) as (v: boolean) => void,
  }
  return state
})

// A real external store: setIs3DMode flips is3DMode and re-renders the hook, like the app's context.
vi.mock('@/contexts/MapContext', async () => {
  const React = await import('react')
  const subscribe = (l: () => void): (() => void) => {
    mapState.listeners.add(l)
    return () => void mapState.listeners.delete(l)
  }
  return {
    useMap: () => {
      const is3DMode = React.useSyncExternalStore(subscribe, () => mapState.is3DMode)
      return { map: mapState.map, is3DMode, setIs3DMode: (v: boolean) => mapState.setIs3DMode(v) }
    },
  }
})

import { closeStudyThen, resetSiteStudyStore, selectDerived, useSiteStudyStore } from '@/stores/siteStudyStore'
import { STUDY_IDS, updateStudyData, useStudyLayers } from '../useStudyLayers'

type Handler = () => void

const ORIGINAL = { center: { lng: -87.95, lat: 43.01 }, zoom: 12, pitch: 0, bearing: 5 }
const STUDY_CAMERA = { center: { lng: -87.9, lat: 43.04 }, zoom: 18, pitch: 60, bearing: 0 }

function makeFakeMap() {
  const handlers = new Map<string, Set<Handler>>()
  const sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>()
  const layers = new Set<string>()
  const camera = { ...ORIGINAL }
  const state = { moving: false, styleLoaded: true, addSourceFailures: 0 }
  const set = (e: string): Set<Handler> => {
    const s = handlers.get(e) ?? new Set<Handler>()
    handlers.set(e, s)
    return s
  }
  const map = {
    on: (e: string, h: Handler) => void set(e).add(h),
    off: (e: string, h: Handler) =>
      set(e).forEach((x) => {
        if (x === h || (x as Handler & { orig?: Handler }).orig === h) set(e).delete(x)
      }),
    isMoving: () => state.moving,
    once: (e: string, h: Handler) => {
      const wrapped = Object.assign(() => {
        set(e).delete(wrapped)
        h()
      }, { orig: h })
      set(e).add(wrapped)
    },
    isStyleLoaded: () => state.styleLoaded,
    getCenter: () => camera.center,
    getZoom: () => camera.zoom,
    getPitch: () => camera.pitch,
    getBearing: () => camera.bearing,
    easeTo: vi.fn(),
    fitBounds: vi.fn(),
    getSource: (id: string) => sources.get(id),
    addSource: (id: string) => {
      if (state.addSourceFailures > 0) {
        state.addSourceFailures -= 1
        throw new Error('Style is not done loading')
      }
      sources.set(id, { setData: vi.fn() })
    },
    getLayer: (id: string) => (layers.has(id) ? {} : undefined),
    addLayer: (l: { id: string }) => void layers.add(l.id),
    removeLayer: (id: string) => void layers.delete(id),
    removeSource: (id: string) => void sources.delete(id),
  }
  return {
    map,
    sources,
    layers,
    handlers,
    fire: (e: string) => [...set(e)].forEach((h) => h()),
    state,
    moveCameraToStudy: () => Object.assign(camera, STUDY_CAMERA),
    listenerCount: () => [...handlers.values()].reduce((n, s) => n + s.size, 0),
  }
}

const OUTLINE: ParcelRecord['outline'] = [
  [-87.9071, 43.0408], [-87.9066, 43.0408], [-87.9066, 43.0413], [-87.9071, 43.0413], [-87.9071, 43.0408],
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

const openStore = (patch: Partial<ParcelRecord> = {}): void =>
  useSiteStudyStore.setState({ isOpen: true, status: 'ready', record: record(patch) })
const closeStore = (): void => useSiteStudyStore.setState({ isOpen: false })

let fake: ReturnType<typeof makeFakeMap>
let setIs3DMode: Mock<(v: boolean) => void>

beforeEach(() => {
  vi.useFakeTimers()
  resetSiteStudyStore()
  fake = makeFakeMap()
  mapState.map = fake.map
  mapState.is3DMode = false
  setIs3DMode = vi.fn((v: boolean) => {
    mapState.is3DMode = v
    mapState.listeners.forEach((l) => l())
  })
  mapState.setIs3DMode = setIs3DMode
})

afterEach(() => {
  vi.useRealTimers()
})

const flush = (ms = 200): void => void act(() => void vi.advanceTimersByTime(ms))

describe('useStudyLayers: inactive cases', () => {
  it('does nothing and does not throw when the map is null', () => {
    mapState.map = null
    openStore()
    expect(() => renderHook(() => useStudyLayers())).not.toThrow()
    expect(setIs3DMode).not.toHaveBeenCalled()
  })

  it('adds nothing while the study is closed', () => {
    const { rerender } = renderHook(() => useStudyLayers())
    rerender()
    expect(fake.sources.size).toBe(0)
    expect(fake.layers.size).toBe(0)
    expect(setIs3DMode).not.toHaveBeenCalled()
  })

  it('adds nothing while the study is still loading', () => {
    useSiteStudyStore.setState({ isOpen: true, status: 'loading', record: null })
    renderHook(() => useStudyLayers())
    expect(fake.sources.size).toBe(0)
  })
})

describe('useStudyLayers: open and close', () => {
  it('opening from 2D switches to 3D, then moves the camera to the lot after style.load', () => {
    openStore()
    renderHook(() => useStudyLayers())
    expect(setIs3DMode).toHaveBeenCalledWith(true)
    expect(fake.map.fitBounds).not.toHaveBeenCalled()
    act(() => fake.fire('style.load'))
    flush()
    expect(fake.map.fitBounds).toHaveBeenCalledTimes(1)
    const [bounds, opts] = fake.map.fitBounds.mock.calls[0]
    expect(opts.pitch).toBe(60)
    expect(bounds[0][0]).toBeCloseTo(-87.9071, 4)
    expect(bounds[1][1]).toBeCloseTo(43.0413, 4)
    expect(fake.layers.has(STUDY_IDS.blocks)).toBe(true)
  })

  it('closing after opening from 2D restores the mode and moves the camera only after style.load', () => {
    openStore()
    const { rerender } = renderHook(() => useStudyLayers())
    act(() => fake.fire('style.load'))
    flush()
    fake.moveCameraToStudy()
    setIs3DMode.mockClear()

    act(() => closeStore())
    rerender()
    expect(setIs3DMode).toHaveBeenCalledWith(false)
    expect(fake.map.easeTo).not.toHaveBeenCalled()
    expect(fake.layers.size).toBe(0)

    act(() => fake.fire('style.load'))
    expect(fake.map.easeTo).not.toHaveBeenCalled()
    flush()
    expect(fake.map.easeTo).toHaveBeenCalledTimes(1)
    expect(fake.map.easeTo.mock.calls[0][0]).toMatchObject({
      center: [ORIGINAL.center.lng, ORIGINAL.center.lat],
      zoom: ORIGINAL.zoom,
      pitch: ORIGINAL.pitch,
      bearing: ORIGINAL.bearing,
    })
  })

  it('reopening before the restore has run keeps the original view for the next close', () => {
    openStore()
    const { rerender } = renderHook(() => useStudyLayers())
    act(() => fake.fire('style.load'))
    flush()
    fake.moveCameraToStudy()
    act(() => closeStore())
    rerender()
    // the restore is still waiting for style.load; a second study opens now
    act(() => openStore({ taxKey: '1111111111' }))
    rerender()
    act(() => fake.fire('style.load'))
    flush()
    fake.moveCameraToStudy()
    fake.map.easeTo.mockClear()
    act(() => closeStore())
    rerender()
    act(() => fake.fire('style.load'))
    flush()
    expect(fake.map.easeTo).toHaveBeenCalledTimes(1)
    expect(fake.map.easeTo.mock.calls[0][0]).toMatchObject({
      center: [ORIGINAL.center.lng, ORIGINAL.center.lat],
      zoom: ORIGINAL.zoom,
    })
  })

  it('closing after opening from 3D leaves the mode alone and eases straight back', () => {
    mapState.is3DMode = true
    openStore()
    const { rerender } = renderHook(() => useStudyLayers())
    fake.moveCameraToStudy()
    act(() => closeStore())
    rerender()
    expect(setIs3DMode).not.toHaveBeenCalled()
    expect(fake.map.easeTo).toHaveBeenCalledTimes(1)
    expect(fake.map.easeTo.mock.calls[0][0]).toMatchObject({ zoom: ORIGINAL.zoom, pitch: ORIGINAL.pitch })
  })

  it('signals that the close is done only after the restore ease finishes (moveend)', () => {
    mapState.is3DMode = true
    openStore()
    const { rerender } = renderHook(() => useStudyLayers())
    fake.moveCameraToStudy()
    const action = vi.fn()
    act(() => closeStudyThen(action)())
    rerender()
    expect(fake.map.easeTo).toHaveBeenCalledTimes(1)
    expect(action).not.toHaveBeenCalled()
    act(() => fake.fire('moveend'))
    expect(action).toHaveBeenCalledTimes(1)
    flush(5000)
    expect(action).toHaveBeenCalledTimes(1)
  })

  it('signals after the ease duration even if moveend never comes', () => {
    mapState.is3DMode = true
    openStore()
    const { rerender } = renderHook(() => useStudyLayers())
    const action = vi.fn()
    act(() => closeStudyThen(action)())
    rerender()
    flush(799)
    expect(action).not.toHaveBeenCalled()
    flush(101)
    expect(action).toHaveBeenCalledTimes(1)
  })

  it('signals straight away when there is nothing to restore', () => {
    openStore()
    const action = vi.fn()
    act(() => closeStudyThen(action)()) // no hook mounted yet, so no view was remembered
    expect(action).not.toHaveBeenCalled()
    renderHook(() => useStudyLayers())
    expect(fake.map.easeTo).not.toHaveBeenCalled()
    expect(action).toHaveBeenCalledTimes(1)
  })

  it('a second lot does not overwrite the remembered camera', () => {
    mapState.is3DMode = true
    openStore()
    const { rerender } = renderHook(() => useStudyLayers())
    fake.moveCameraToStudy()
    act(() => openStore({ taxKey: '999', outline: OUTLINE.map(([x, y]) => [x + 0.001, y] as [number, number]) }))
    rerender()
    expect(fake.map.fitBounds).toHaveBeenCalledTimes(2)
    act(() => closeStore())
    rerender()
    expect(fake.map.easeTo.mock.calls[0][0]).toMatchObject({ zoom: ORIGINAL.zoom, pitch: ORIGINAL.pitch })
  })

  it('open from 2D: the fit waits for the app animation to end (moveend), then runs once', () => {
    fake.state.moving = true // the app's flyTo is running
    openStore()
    renderHook(() => useStudyLayers())
    act(() => fake.fire('style.load'))
    flush(1000)
    expect(fake.map.fitBounds).not.toHaveBeenCalled()
    fake.state.moving = false
    act(() => fake.fire('moveend'))
    expect(fake.map.fitBounds).toHaveBeenCalledTimes(1)
    act(() => fake.fire('moveend'))
    flush(5000)
    expect(fake.map.fitBounds).toHaveBeenCalledTimes(1)
  })

  it('open from 2D: the safety timeout runs the fit once if moveend never arrives', () => {
    fake.state.moving = true
    openStore()
    renderHook(() => useStudyLayers())
    act(() => fake.fire('style.load'))
    flush(2000)
    expect(fake.map.fitBounds).not.toHaveBeenCalled()
    flush(1000)
    expect(fake.map.fitBounds).toHaveBeenCalledTimes(1)
    flush(5000)
    expect(fake.map.fitBounds).toHaveBeenCalledTimes(1)
    expect(fake.listenerCount()).toBeLessThanOrEqual(1) // only the sync style.load listener remains
  })

  it('open from 2D: the camera fit still runs once if style.load never fires', () => {
    openStore()
    renderHook(() => useStudyLayers())
    flush(2000)
    expect(fake.map.fitBounds).not.toHaveBeenCalled()
    flush(1000)
    expect(fake.map.fitBounds).toHaveBeenCalledTimes(1)
    flush(5000)
    expect(fake.map.fitBounds).toHaveBeenCalledTimes(1)
  })

  it('close to 2D: easeTo waits for moveend and restores exactly the camera captured before open', () => {
    openStore()
    const { rerender } = renderHook(() => useStudyLayers())
    act(() => fake.fire('style.load'))
    flush()
    fake.moveCameraToStudy() // fit moved the camera during the study
    act(() => closeStore())
    rerender()
    fake.state.moving = true
    act(() => fake.fire('style.load'))
    flush(1000)
    expect(fake.map.easeTo).not.toHaveBeenCalled()
    fake.state.moving = false
    act(() => fake.fire('moveend'))
    expect(fake.map.easeTo).toHaveBeenCalledTimes(1)
    expect(fake.map.easeTo.mock.calls[0][0]).toMatchObject({
      center: [ORIGINAL.center.lng, ORIGINAL.center.lat],
      zoom: ORIGINAL.zoom,
      pitch: ORIGINAL.pitch,
      bearing: ORIGINAL.bearing,
    })
    act(() => fake.fire('moveend'))
    flush(5000)
    expect(fake.map.easeTo).toHaveBeenCalledTimes(1)
  })

  it('remembers the view from the moment the study opens, even while it is still loading', () => {
    useSiteStudyStore.setState({ isOpen: true, status: 'loading', record: null })
    const { rerender } = renderHook(() => useStudyLayers())
    fake.moveCameraToStudy() // something (e.g. a fly-to) moves the map before the record arrives
    act(() => openStore())
    rerender()
    act(() => closeStore())
    rerender()
    flush()
    act(() => fake.fire('style.load'))
    flush()
    expect(fake.map.easeTo.mock.calls[0][0]).toMatchObject({ zoom: ORIGINAL.zoom, pitch: ORIGINAL.pitch })
  })

  it('unmounting while open removes layers, sources and listeners and restores the mode', () => {
    openStore()
    const { unmount } = renderHook(() => useStudyLayers())
    act(() => fake.fire('style.load'))
    flush()
    expect(fake.layers.size).toBeGreaterThan(0)
    setIs3DMode.mockClear()
    unmount()
    expect(fake.layers.size).toBe(0)
    expect(fake.sources.size).toBe(0)
    expect(fake.listenerCount()).toBe(0)
    expect(setIs3DMode).toHaveBeenCalledWith(false)
  })

  it('unmounting before the first style.load clears the pending timers and listeners', () => {
    openStore()
    const { unmount } = renderHook(() => useStudyLayers())
    act(() => fake.fire('style.load'))
    unmount()
    flush()
    expect(fake.map.fitBounds).not.toHaveBeenCalled()
    expect(fake.listenerCount()).toBe(0)
  })
})

describe('useStudyLayers: drawing reliability', () => {
  const blocksData = (): GeoJSON.FeatureCollection | undefined =>
    fake.sources.get(STUDY_IDS.blocksSource)?.setData.mock.calls.at(-1)?.[0]
  const tallest = (fc: GeoJSON.FeatureCollection | undefined): number =>
    Math.max(...(fc?.features ?? []).map((f) => Number(f.properties?.height)))
  const expectedTallest = (): number => {
    const st = useSiteStudyStore.getState()
    const d = selectDerived({ record: st.record, controls: st.controls, assumptions: st.assumptions, limits: st.limits })
    return Math.max(...(d?.pieces ?? []).map((p) => p.top * 0.3048))
  }
  const setStoreys = (storeys: number): void =>
    act(() => useSiteStudyStore.setState({ controls: { ...useSiteStudyStore.getState().controls, storeys } }))

  it('draws immediately even when isStyleLoaded() is false (other sources still loading)', () => {
    fake.state.styleLoaded = false
    mapState.is3DMode = true
    openStore()
    renderHook(() => useStudyLayers())
    expect(fake.layers.has(STUDY_IDS.blocks)).toBe(true)
    expect(blocksData()?.features.length).toBeGreaterThan(0)
  })

  it('a control change calls setData straight away, even when isStyleLoaded() is false', () => {
    mapState.is3DMode = true
    openStore()
    renderHook(() => useStudyLayers())
    fake.state.styleLoaded = false
    const before = fake.sources.get(STUDY_IDS.blocksSource)?.setData.mock.calls.length ?? 0
    setStoreys(9)
    expect(fake.sources.get(STUDY_IDS.blocksSource)?.setData.mock.calls.length).toBeGreaterThan(before)
    expect(tallest(blocksData())).toBeCloseTo(expectedTallest(), 5)
  })

  it('retries on idle after a not-ready error, with the data from a change made while waiting', () => {
    mapState.is3DMode = true
    fake.state.addSourceFailures = 2 // the open attempt and the control-change attempt both fail
    openStore()
    renderHook(() => useStudyLayers())
    expect(fake.layers.size).toBe(0)
    setStoreys(9)
    expect(fake.layers.size).toBe(0)
    act(() => fake.fire('idle'))
    expect(fake.layers.has(STUDY_IDS.blocks)).toBe(true)
    expect(tallest(blocksData())).toBeCloseTo(expectedTallest(), 5)
  })

  it('retries on style.load after a not-ready error', () => {
    mapState.is3DMode = true
    fake.state.addSourceFailures = 1
    openStore()
    renderHook(() => useStudyLayers())
    expect(fake.layers.size).toBe(0)
    act(() => fake.fire('style.load'))
    expect(fake.layers.has(STUDY_IDS.blocks)).toBe(true)
  })

  it('re-adds everything with current data after a style reload wipes the map', () => {
    mapState.is3DMode = true
    openStore()
    renderHook(() => useStudyLayers())
    setStoreys(9)
    fake.layers.clear()
    fake.sources.clear()
    act(() => fake.fire('style.load'))
    expect(fake.layers.has(STUDY_IDS.blocks)).toBe(true)
    expect(tallest(blocksData())).toBeCloseTo(expectedTallest(), 5)
  })

  it('removes the drawn block when the open study stops being ready (another lot is loading)', () => {
    mapState.is3DMode = true
    openStore()
    renderHook(() => useStudyLayers())
    expect(fake.layers.has(STUDY_IDS.blocks)).toBe(true)
    act(() => useSiteStudyStore.setState({ record: null, status: 'loading' }))
    expect(fake.layers.size).toBe(0)
    expect(fake.sources.size).toBe(0)
  })

  it('a pending retry is dropped when the study closes', () => {
    mapState.is3DMode = true
    fake.state.addSourceFailures = 1
    openStore()
    const { rerender } = renderHook(() => useStudyLayers())
    act(() => closeStore())
    rerender()
    act(() => fake.fire('idle'))
    expect(fake.layers.size).toBe(0)
    expect(fake.sources.size).toBe(0)
  })
})

describe('updateStudyData', () => {
  it('calls setData on existing sources and tolerates missing ones', () => {
    const study = selectDerived({
      record: record(),
      controls: useSiteStudyStore.getState().controls,
      assumptions: useSiteStudyStore.getState().assumptions,
      limits: null,
    })
    if (!study) throw new Error('fixture should derive')
    const map = fake.map as unknown as Parameters<typeof updateStudyData>[0]
    expect(() => updateStudyData(map, study, [0])).not.toThrow()
    fake.map.addSource(STUDY_IDS.blocksSource)
    fake.map.addSource(STUDY_IDS.frontSource)
    fake.map.addSource(STUDY_IDS.lotSource)
    updateStudyData(map, study, [0])
    for (const id of [STUDY_IDS.blocksSource, STUDY_IDS.frontSource, STUDY_IDS.lotSource]) {
      expect(fake.sources.get(id)?.setData).toHaveBeenCalledTimes(1)
    }
  })
})
