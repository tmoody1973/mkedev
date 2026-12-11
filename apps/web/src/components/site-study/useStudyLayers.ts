'use client'

import { useEffect, useRef } from 'react'
import type { AnyLayer, GeoJSONSource, LngLatLike, Map as MapboxMap } from 'mapbox-gl'
import { useMap } from '@/contexts/MapContext'
import { signalStudyCameraRestored, useDerivedStudy, useSiteStudyStore, type DerivedStudy } from '@/stores/siteStudyStore'
import { frontEdgeLines, lotOutline, piecesToFeatureCollection } from './studyFeatures'

export const STUDY_IDS = {
  blocksSource: 'site-study-blocks',
  frontSource: 'site-study-front',
  lotSource: 'site-study-lot',
  blocks: 'site-study-blocks',
  envelope: 'site-study-envelope',
  front: 'site-study-front',
  clip: 'site-study-clip',
} as const

const LAYER_IDS = [STUDY_IDS.clip, STUDY_IDS.front, STUDY_IDS.envelope, STUDY_IDS.blocks]
const SOURCE_IDS = [STUDY_IDS.blocksSource, STUDY_IDS.frontSource, STUDY_IDS.lotSource]
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
const STUDY_PITCH = 60
const FIT_PADDING = 80
const FIT_MAX_ZOOM = 17.5
const SETTLE_MS = 16 // lets MapContainer's own style.load handler start its flyTo first
const NOT_READY = /not done loading|not loaded|style is not/i
const RESTORE_EASE_MS = 800
const SAFETY_MS = 2500 // run the camera move anyway if the app's animation never reports moveend

/**
 * After the next style.load, run `move` once the app's own camera animation has finished.
 * MapContainer's style.load handler calls setCenter/setZoom (which fire moveend at once) and then
 * flyTo, so we first let that handler finish, then wait for the map to stop moving.
 * Returns a cleanup that removes every listener and timer.
 */
function runAfterAppCamera(map: MapboxMap, move: () => void): () => void {
  let done = false
  let settleTimer: ReturnType<typeof setTimeout> | undefined
  const cleanup = (): void => {
    map.off('style.load', onLoad)
    map.off('moveend', run)
    clearTimeout(settleTimer)
    clearTimeout(safetyTimer)
  }
  function run(): void {
    if (done) return
    done = true
    cleanup()
    move()
  }
  function onLoad(): void {
    settleTimer = setTimeout(() => {
      if (map.isMoving()) map.once('moveend', run)
      else run()
    }, SETTLE_MS)
  }
  // Started now, not after style.load, so the move still runs if the style never reports loading.
  const safetyTimer = setTimeout(run, SAFETY_MS)
  map.once('style.load', onLoad)
  return cleanup
}

function ensureSource(map: MapboxMap, id: string): void {
  if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: EMPTY })
}

function ensureLayer(map: MapboxMap, layer: AnyLayer): void {
  if (!map.getLayer(layer.id)) map.addLayer(layer)
}

/** Idempotent: safe to call again after a style swap or when everything already exists. */
export function addStudyLayers(map: MapboxMap, hideBasemapBuildings: boolean): void {
  SOURCE_IDS.forEach((id) => ensureSource(map, id))
  // ponytail: slot 'top' is the Standard style's draw-above-everything slot; unverified, check in task 9.
  ensureLayer(map, {
    id: STUDY_IDS.blocks,
    type: 'fill-extrusion',
    source: STUDY_IDS.blocksSource,
    slot: 'top',
    filter: ['==', ['get', 'kind'], 'block'],
    paint: {
      'fill-extrusion-height': ['get', 'height'],
      'fill-extrusion-base': ['get', 'base'],
      'fill-extrusion-color': ['get', 'color'],
      'fill-extrusion-opacity': 0.9,
    },
  })
  ensureLayer(map, {
    id: STUDY_IDS.envelope,
    type: 'fill-extrusion',
    source: STUDY_IDS.blocksSource,
    slot: 'top',
    filter: ['==', ['get', 'kind'], 'envelope'],
    paint: {
      'fill-extrusion-height': ['get', 'height'],
      'fill-extrusion-base': ['get', 'base'],
      'fill-extrusion-color': ['get', 'color'],
      'fill-extrusion-opacity': 0.15,
    },
  })
  ensureLayer(map, {
    id: STUDY_IDS.front,
    type: 'line',
    source: STUDY_IDS.frontSource,
    slot: 'top',
    paint: { 'line-color': '#ef4444', 'line-width': 4 },
  })

  if (hideBasemapBuildings) {
    try {
      // ponytail: clip layers hide basemap buildings inside the lot on Standard only; unproven in this app.
      ensureLayer(map, {
        id: STUDY_IDS.clip,
        type: 'clip',
        source: STUDY_IDS.lotSource,
        layout: { 'clip-layer-types': ['symbol', 'model'], 'clip-layer-scope': ['basemap'] },
      })
    } catch (error) {
      // Style without clip support (2D style): leave the basemap buildings visible.
      console.warn('[site-study] clip layer not added; basemap buildings stay visible', error)
    }
  } else if (map.getLayer(STUDY_IDS.clip)) {
    map.removeLayer(STUDY_IDS.clip)
  }
}

export function removeStudyLayers(map: MapboxMap): void {
  try {
    LAYER_IDS.forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id)
    })
    SOURCE_IDS.forEach((id) => {
      if (map.getSource(id)) map.removeSource(id)
    })
  } catch {
    // Map or style already torn down; nothing left to remove.
  }
}

function setData(map: MapboxMap, id: string, data: GeoJSON.FeatureCollection): void {
  const source = map.getSource(id) as GeoJSONSource | undefined
  source?.setData(data)
}

export function updateStudyData(map: MapboxMap, study: DerivedStudy, frontEdges: number[]): void {
  setData(map, STUDY_IDS.blocksSource, piecesToFeatureCollection(study.frame, study.pieces, study.envelope))
  setData(map, STUDY_IDS.frontSource, frontEdgeLines(study.frame, study.lot, frontEdges))
  setData(map, STUDY_IDS.lotSource, lotOutline(study.frame, study.lot))
}

interface RememberedView {
  was3D: boolean
  center: LngLatLike
  zoom: number
  pitch: number
  bearing: number
}

function fitLot(map: MapboxMap, study: DerivedStudy): void {
  const lngLats = lotOutline(study.frame, study.lot).features[0].geometry.coordinates[0]
  const lngs = lngLats.map((c) => c[0])
  const lats = lngLats.map((c) => c[1])
  const bounds: [[number, number], [number, number]] = [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ]
  map.fitBounds(bounds, { padding: FIT_PADDING, pitch: STUDY_PITCH, maxZoom: FIT_MAX_ZOOM, duration: 1200 })
}

export function useStudyLayers(): void {
  const { map, is3DMode, setIs3DMode } = useMap()
  const isOpen = useSiteStudyStore((s) => s.isOpen)
  const status = useSiteStudyStore((s) => s.status)
  const record = useSiteStudyStore((s) => s.record)
  const start = useSiteStudyStore((s) => s.controls.start)
  const frontEdges = useSiteStudyStore((s) => s.controls.frontEdges)
  const study = useDerivedStudy()
  const remembered = useRef<RememberedView | null>(null)
  const modeRef = useRef({ is3DMode, setIs3DMode })
  const active = Boolean(map) && isOpen && (status === 'ready' || status === 'irregular') && study !== null
  const hide = start === 'clear' || start === 'keep'
  const studyRef = useRef(study)
  const latest = useRef({ study, hide, frontEdges })
  // Latest values for effects that must not re-run when they change.
  useEffect(() => {
    modeRef.current = { is3DMode, setIs3DMode }
    studyRef.current = study
    latest.current = { study, hide, frontEdges }
  })


  // Drawing: attempt it, never gate on isStyleLoaded() (false whenever ANY source is loading).
  // A failed attempt retries on the next style.load or idle. The retry always draws the latest data.
  const drawRef = useRef<() => void>(() => undefined)
  useEffect(() => {
    if (!map || !active) return
    let idlePending = false
    const onIdle = (): void => {
      idlePending = false
      draw()
    }
    function draw(): void {
      const { study: current, hide: hideBuildings, frontEdges: edges } = latest.current
      if (!current) return
      try {
        addStudyLayers(map as MapboxMap, hideBuildings)
        updateStudyData(map as MapboxMap, current, edges)
      } catch (error) {
        if (!NOT_READY.test(error instanceof Error ? error.message : '')) {
          console.warn('[site-study] could not draw the study layers', error)
        }
        if (!idlePending) {
          idlePending = true
          ;(map as MapboxMap).once('idle', onIdle)
        }
      }
    }
    drawRef.current = draw
    map.on('style.load', draw)
    return () => {
      drawRef.current = () => undefined
      map.off('style.load', draw)
      map.off('idle', onIdle)
      // The study went inactive while still open (another lot loading, or a failed load): drop the old block.
      removeStudyLayers(map)
    }
  }, [map, active])

  // Any change to the study data redraws straight away.
  useEffect(() => {
    if (active) drawRef.current()
  }, [active, study, hide, frontEdges])

  // Remember the user's view the moment the study opens: before any mode switch or fit.
  useEffect(() => {
    if (!map || !isOpen || remembered.current) return
    const c = map.getCenter()
    remembered.current = {
      was3D: modeRef.current.is3DMode,
      center: [c.lng, c.lat],
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    }
  }, [map, isOpen])

  // Tilt in once the study is drawable; re-fit only when a different lot is opened.
  useEffect(() => {
    if (!map || !active) return
    const fit = (): void => {
      if (studyRef.current) fitLot(map, studyRef.current)
    }
    if (modeRef.current.is3DMode) {
      fit()
      return
    }
    modeRef.current.setIs3DMode(true)
    // The style swap runs MapContainer's own camera animation; fit after it.
    return runAfterAppCamera(map, fit)
  }, [map, active, record])

  // Close: strip layers, restore mode and camera, then tell closeStudyThen the camera is free.
  useEffect(() => {
    if (!map || isOpen) return
    if (!remembered.current) {
      signalStudyCameraRestored() // nothing to restore
      return
    }
    const prev = remembered.current
    removeStudyLayers(map)
    let cancelEaseWait: (() => void) | undefined
    // Done = the ease ended (moveend), or a hair over its duration if moveend never comes.
    const target = map
    const signalWhenEaseEnds = (): (() => void) => {
      const finish = (): void => {
        cleanup()
        signalStudyCameraRestored()
      }
      const timer = setTimeout(finish, RESTORE_EASE_MS + 100)
      function cleanup(): void {
        clearTimeout(timer)
        target.off('moveend', finish)
      }
      target.once('moveend', finish) // after easeTo, so an interrupted move's moveend is not mistaken for ours
      return cleanup
    }
    // Forget the view only once the restore has run, so a reopen before then keeps the original.
    const restoreCamera = (): void => {
      remembered.current = null
      try {
        map.easeTo({ center: prev.center, zoom: prev.zoom, pitch: prev.pitch, bearing: prev.bearing, duration: RESTORE_EASE_MS })
      } catch (error) {
        console.warn('[site-study] could not restore the camera', error)
        signalStudyCameraRestored()
        return
      }
      cancelEaseWait = signalWhenEaseEnds()
    }
    let cancelAppWait: (() => void) | undefined
    if (modeRef.current.is3DMode === prev.was3D) {
      restoreCamera()
    } else {
      // The style swap runs MapContainer's own camera animation on style.load; restore after it.
      modeRef.current.setIs3DMode(prev.was3D)
      cancelAppWait = runAfterAppCamera(map, restoreCamera)
    }
    return () => {
      cancelAppWait?.()
      cancelEaseWait?.()
    }
  }, [map, isOpen])

  // Unmount: never leave layers behind or the user's saved 2D/3D preference changed.
  useEffect(() => {
    return () => {
      if (!map) return
      removeStudyLayers(map)
      const prev = remembered.current
      remembered.current = null
      if (prev) modeRef.current.setIs3DMode(prev.was3D)
      signalStudyCameraRestored() // never leave a queued action waiting on a hook that is gone
    }
  }, [map])
}
