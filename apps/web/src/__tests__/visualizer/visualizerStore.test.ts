import { describe, it, expect, beforeEach, vi } from 'vitest'

// Node 26 ships its own `localStorage` global that is undefined without a flag and
// shadows jsdom's. Install an in-memory one before the store (which persists to it) loads.
vi.hoisted(() => {
  const data = new Map<string, string>()
  const memoryStorage: Storage = {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => {
      data.delete(k)
    },
    setItem: (k, v) => {
      data.set(k, String(v))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage, configurable: true })
})

import { useVisualizerStore } from '@/stores/visualizerStore'

describe('visualizerStore', () => {
  beforeEach(() => {
    localStorage.clear()
    useVisualizerStore.setState(useVisualizerStore.getInitialState(), true)
  })

  it('reset keeps in-session captures', () => {
    const s = useVisualizerStore.getState()
    s.addScreenshot('data:image/jpeg;base64,AAA', { sourceType: 'upload' })
    s.setPrompt('x')
    s.reset()
    expect(useVisualizerStore.getState().screenshots).toHaveLength(1)
    expect(useVisualizerStore.getState().prompt).toBe('')
  })

  it('startOptions makes pending slots and enters generate mode', () => {
    useVisualizerStore.getState().startOptions(3)
    const st = useVisualizerStore.getState()
    expect(st.options).toEqual([{ status: 'pending' }, { status: 'pending' }, { status: 'pending' }])
    expect(st.mode).toBe('generate')
  })

  it('startOptions returns increasing run ids', () => {
    const s = useVisualizerStore.getState()
    const a = s.startOptions(1)
    const b = s.startOptions(1)
    expect(b).toBeGreaterThan(a)
  })

  it('setOption from a stale run is ignored after a second startOptions', () => {
    const s = useVisualizerStore.getState()
    const old = s.startOptions(1)
    s.startOptions(1)
    s.setOption(0, { status: 'done', image: 'OLD' }, old)
    expect(useVisualizerStore.getState().options).toEqual([{ status: 'pending' }])
  })

  it('setOption from before a reset leaves options empty', () => {
    const s = useVisualizerStore.getState()
    const old = s.startOptions(1)
    s.reset()
    s.setOption(0, { status: 'done', image: 'OLD' }, old)
    expect(useVisualizerStore.getState().options).toEqual([])
  })

  it('finishOptions only unlocks Generate for the current run', () => {
    const s = useVisualizerStore.getState()
    const old = s.startOptions(1)
    const cur = s.startOptions(1)
    s.setIsGenerating(true)
    s.finishOptions(old)
    expect(useVisualizerStore.getState().isGenerating).toBe(true)
    s.finishOptions(cur)
    expect(useVisualizerStore.getState().isGenerating).toBe(false)
  })

  it('chooseOption ignores pending and failed slots', () => {
    const s = useVisualizerStore.getState()
    const id = s.startOptions(2)
    s.setOption(1, { status: 'failed', message: 'm' }, id)
    s.chooseOption(0)
    s.chooseOption(1)
    expect(useVisualizerStore.getState().mode).toBe('generate')
  })

  it('choose, refine, step back', () => {
    const s = useVisualizerStore.getState()
    const id = s.startOptions(1)
    s.setOption(0, { status: 'done', image: 'A' }, id)
    s.chooseOption(0)
    s.pushRefine('B')
    expect(useVisualizerStore.getState().generatedImage).toBe('B')
    s.stepBackRefine()
    expect(useVisualizerStore.getState().generatedImage).toBe('A')
    s.stepBackRefine()
    expect(useVisualizerStore.getState().refineSteps).toEqual(['A'])
  })

  it('a new refine clears the old zoning check', () => {
    const s = useVisualizerStore.getState()
    const id = s.startOptions(1)
    s.setOption(0, { status: 'done', image: 'A' }, id)
    s.chooseOption(0)
    s.setZoningCheck({ estimatedStories: 3, heightFits: 'yes', setbacksFit: 'yes', summary: 's' })
    s.pushRefine('B')
    expect(useVisualizerStore.getState().zoningCheck).toBeNull()
  })

  it('does not persist captures', () => {
    useVisualizerStore.getState().addScreenshot('data:image/jpeg;base64,AAA', {})
    const stored = localStorage.getItem('mkedev-visualizer')
    expect(stored).not.toBeNull() // proves the persist middleware wrote to the stub
    expect(stored).not.toContain('AAA')
  })

  it('addScreenshot returns the new id', () => {
    const id = useVisualizerStore.getState().addScreenshot('data:image/jpeg;base64,AAA', {})
    expect(id).toBe(useVisualizerStore.getState().screenshots[0].id)
  })

  it('setPendingMapCapture sets image and center, center defaults to null', () => {
    const s = useVisualizerStore.getState()
    expect(s.pendingMapCenter).toBeNull()
    s.setPendingMapCapture('img', [-87.9, 43.0])
    expect(useVisualizerStore.getState().pendingMapCapture).toBe('img')
    expect(useVisualizerStore.getState().pendingMapCenter).toEqual([-87.9, 43.0])
    s.setPendingMapCapture(null)
    expect(useVisualizerStore.getState().pendingMapCapture).toBeNull()
    expect(useVisualizerStore.getState().pendingMapCenter).toBeNull()
  })

  it('openVisualizer() opens in capture mode even with a leftover source image', () => {
    useVisualizerStore.getState().setSourceImage('stale')
    useVisualizerStore.getState().closeVisualizer()
    useVisualizerStore.getState().openVisualizer()
    expect(useVisualizerStore.getState().isOpen).toBe(true)
    expect(useVisualizerStore.getState().mode).toBe('capture')
  })

  it("openVisualizer('edit') opens in edit mode when a source image is set", () => {
    useVisualizerStore.getState().setSourceImage('img')
    useVisualizerStore.getState().closeVisualizer()
    useVisualizerStore.getState().openVisualizer('edit')
    expect(useVisualizerStore.getState().mode).toBe('edit')
  })

  it("openVisualizer('edit') falls back to capture when there is no source image", () => {
    useVisualizerStore.getState().openVisualizer('edit')
    expect(useVisualizerStore.getState().mode).toBe('capture')
  })

  it('setSourceImage clears a mask painted on the previous image', () => {
    useVisualizerStore.getState().setSourceImage('A')
    useVisualizerStore.getState().setMaskImage('MASK')
    useVisualizerStore.getState().setSourceImage('B')
    expect(useVisualizerStore.getState().maskImage).toBeNull()
  })

  it('selectScreenshot clears a mask painted on the previous image', () => {
    const s = useVisualizerStore.getState()
    const id = s.addScreenshot('img')
    s.setMaskImage('MASK')
    s.selectScreenshot(id)
    expect(useVisualizerStore.getState().maskImage).toBeNull()
  })

  it('a mask set after setSourceImage survives (gallery load order)', () => {
    useVisualizerStore.getState().setSourceImage('B')
    useVisualizerStore.getState().setMaskImage('M')
    expect(useVisualizerStore.getState().maskImage).toBe('M')
  })

  it('selectScreenshot sets zoning category from the capture', () => {
    const s = useVisualizerStore.getState()
    const id = s.addScreenshot('img', { zoneCode: 'RM4', zoneCategory: 'residential' })
    s.selectScreenshot(id)
    expect(useVisualizerStore.getState().zoningContext).toEqual({
      zoningDistrict: 'RM4',
      zoningCategory: 'residential',
    })
  })

  describe('district standards', () => {
    it('merges numbers when the code matches', () => {
      const s = useVisualizerStore.getState()
      s.setZoningContext({ zoningDistrict: 'LB2' })
      s.applyDistrictStandards('LB2', { maxHeight: 45, setbacks: { front: 0, side: 3, rear: 20 } }, ['Ch 295'])
      const st = useVisualizerStore.getState()
      expect(st.zoningContext?.maxHeight).toBe(45)
      expect(st.zoningContext?.setbacks).toEqual({ front: 0, side: 3, rear: 20 })
      expect(st.zoningSources).toEqual(['Ch 295'])
    })
    it('ignores a different code', () => {
      const s = useVisualizerStore.getState()
      s.setZoningContext({ zoningDistrict: 'RS6' })
      s.applyDistrictStandards('LB2', { maxHeight: 45 }, ['x'])
      expect(useVisualizerStore.getState().zoningContext?.maxHeight).toBeUndefined()
      expect(useVisualizerStore.getState().zoningSources).toEqual([])
    })
    it('does not overwrite a value already set', () => {
      const s = useVisualizerStore.getState()
      s.setZoningContext({ zoningDistrict: 'LB2', maxHeight: 30 })
      s.applyDistrictStandards('LB2', { maxHeight: 45, maxStories: 3 }, [])
      const z = useVisualizerStore.getState().zoningContext
      expect(z?.maxHeight).toBe(30)
      expect(z?.maxStories).toBe(3)
    })
    it('an explicit undefined in the context does not beat a looked-up value', () => {
      const s = useVisualizerStore.getState()
      s.setZoningContext({ zoningDistrict: 'LB2', maxHeight: undefined })
      s.applyDistrictStandards('LB2', { maxHeight: 45 }, ['x'])
      expect(useVisualizerStore.getState().zoningContext?.maxHeight).toBe(45)
    })
    it('leaves the sources empty when nothing usable was found', () => {
      const s = useVisualizerStore.getState()
      s.setZoningContext({ zoningDistrict: 'LB2' })
      s.applyDistrictStandards('LB2', {}, ['Ch 295'])
      expect(useVisualizerStore.getState().zoningSources).toEqual([])
    })
    it('setZoningContext clears the sources', () => {
      const s = useVisualizerStore.getState()
      s.setZoningContext({ zoningDistrict: 'LB2' })
      s.applyDistrictStandards('LB2', { maxHeight: 45 }, ['x'])
      s.setZoningContext({ zoningDistrict: 'RS6' })
      expect(useVisualizerStore.getState().zoningSources).toEqual([])
    })
  })

  describe('stale zoning verdicts and late refines', () => {
    const check = { estimatedStories: 3, heightFits: 'yes' as const, setbacksFit: 'yes' as const, summary: 's' }

    it('setGeneratedImage clears the zoning check, even for null', () => {
      useVisualizerStore.setState({ zoningCheck: check, isCheckingZoning: true })
      useVisualizerStore.getState().setGeneratedImage('B')
      expect(useVisualizerStore.getState().zoningCheck).toBeNull()
      expect(useVisualizerStore.getState().isCheckingZoning).toBe(false)
      useVisualizerStore.setState({ zoningCheck: check, isCheckingZoning: true })
      useVisualizerStore.getState().setGeneratedImage(null)
      expect(useVisualizerStore.getState().zoningCheck).toBeNull()
      expect(useVisualizerStore.getState().isCheckingZoning).toBe(false)
    })

    it('chooseOption clears the zoning check', () => {
      useVisualizerStore.setState({ zoningCheck: check, options: [{ status: 'done', image: 'X' }] })
      useVisualizerStore.getState().chooseOption(0)
      expect(useVisualizerStore.getState().zoningCheck).toBeNull()
    })

    it('loadVisualization clears the check and resets refine history to that image', () => {
      useVisualizerStore.setState({
        zoningCheck: check,
        zoningSources: ['old source'],
        refineSteps: ['old1', 'old2'],
        visualizations: [
          { id: 'v1', sourceImage: 'S', generatedImage: 'G', prompt: 'p' },
        ] as unknown as ReturnType<typeof useVisualizerStore.getState>['visualizations'],
      })
      useVisualizerStore.getState().loadVisualization('v1')
      const st = useVisualizerStore.getState()
      expect(st.zoningCheck).toBeNull()
      expect(st.refineSteps).toEqual(['G'])
      expect(st.zoningSources).toEqual([])
    })

    it('pushRefineFrom pushes only when the current image is still the source', () => {
      useVisualizerStore.setState({ generatedImage: 'A', refineSteps: ['A'] })
      expect(useVisualizerStore.getState().pushRefineFrom('A', 'B')).toBe(true)
      expect(useVisualizerStore.getState().generatedImage).toBe('B')
      expect(useVisualizerStore.getState().refineSteps).toEqual(['A', 'B'])
      expect(useVisualizerStore.getState().pushRefineFrom('A', 'C')).toBe(false)
      expect(useVisualizerStore.getState().generatedImage).toBe('B')
      expect(useVisualizerStore.getState().refineSteps).toEqual(['A', 'B'])
    })
  
    it('setGeneratedImage resets refine history to just that image, or empty for null', () => {
      useVisualizerStore.setState({ generatedImage: 'A', refineSteps: ['A'] })
      useVisualizerStore.getState().pushRefine('B')
      useVisualizerStore.getState().pushRefine('C')
      useVisualizerStore.getState().setGeneratedImage('X')
      expect(useVisualizerStore.getState().refineSteps).toEqual(['X'])
      useVisualizerStore.getState().setGeneratedImage(null)
      expect(useVisualizerStore.getState().refineSteps).toEqual([])
    })
  })
})
