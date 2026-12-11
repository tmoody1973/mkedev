import { describe, expect, it } from 'vitest'
import type { Map as MapboxMap } from 'mapbox-gl'
import { addStudyLayers, removeStudyLayers, STUDY_IDS } from '../useStudyLayers'

function fakeMap(): { map: MapboxMap; sources: Set<string>; layers: Set<string>; calls: string[] } {
  const sources = new Set<string>()
  const layers = new Set<string>()
  const calls: string[] = []
  const fake = {
    getSource: (id: string) => (sources.has(id) ? {} : undefined),
    addSource: (id: string) => { sources.add(id); calls.push(`addSource:${id}`) },
    getLayer: (id: string) => (layers.has(id) ? {} : undefined),
    addLayer: (l: { id: string }) => { layers.add(l.id); calls.push(`addLayer:${l.id}`) },
    removeLayer: (id: string) => { layers.delete(id); calls.push(`removeLayer:${id}`) },
    removeSource: (id: string) => { sources.delete(id); calls.push(`removeSource:${id}`) },
  }
  return { map: fake as unknown as MapboxMap, sources, layers, calls }
}

describe('addStudyLayers', () => {
  it('does not add duplicates when called twice', () => {
    const { map, calls } = fakeMap()
    addStudyLayers(map, false)
    const first = calls.length
    addStudyLayers(map, false)
    expect(calls).toHaveLength(first)
  })

  it('adds the clip layer only when asked', () => {
    const a = fakeMap()
    addStudyLayers(a.map, false)
    expect(a.layers.has(STUDY_IDS.clip)).toBe(false)
    const b = fakeMap()
    addStudyLayers(b.map, true)
    expect(b.layers.has(STUDY_IDS.clip)).toBe(true)
  })

  it('removes the clip layer when it is no longer wanted', () => {
    const { map, layers } = fakeMap()
    addStudyLayers(map, true)
    addStudyLayers(map, false)
    expect(layers.has(STUDY_IDS.clip)).toBe(false)
    expect(layers.has(STUDY_IDS.blocks)).toBe(true)
  })
})

describe('removeStudyLayers', () => {
  it('is safe on an empty map', () => {
    const { map, calls } = fakeMap()
    expect(() => removeStudyLayers(map)).not.toThrow()
    expect(calls).toHaveLength(0)
  })

  it('removes only site-study- ids', () => {
    const { map, layers, sources } = fakeMap()
    layers.add('zoning-fill')
    sources.add('zoning')
    addStudyLayers(map, true)
    removeStudyLayers(map)
    expect([...layers]).toEqual(['zoning-fill'])
    expect([...sources]).toEqual(['zoning'])
  })
})
