'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import mapboxgl from 'mapbox-gl'
// Measurement tool uses raw map events + Turf.js (no MapboxDraw dependency)
import { MapPin, AlertTriangle, Loader2 } from 'lucide-react'
import {
  useMap,
  MILWAUKEE_CENTER,
  DEFAULT_ZOOM,
  MAP_STYLE_2D,
  MAP_STYLE_3D,
} from '@/contexts/MapContext'
import { ESRILayerLoader } from './layers/ESRILayerLoader'
import { HomesLayerLoader } from './layers/HomesLayerLoader'
import { CommercialPropertiesLayerLoader } from './layers/CommercialPropertiesLayerLoader'
import { DevelopmentSitesLayerLoader } from './layers/DevelopmentSitesLayerLoader'
import { VacantLotsLayerLoader } from './layers/VacantLotsLayerLoader'
import { LayerPanel } from './LayerPanel'
import { ParcelPopup } from './ParcelPopup'
import { HomePopup } from './HomePopup'
import { CommercialPropertyPopup } from './CommercialPropertyPopup'
import { DevelopmentSitePopup } from './DevelopmentSitePopup'
import { VacantLotPopup } from './VacantLotPopup'
import { MapScreenshotButton } from './MapScreenshotButton'
import { MeasurementButton } from './MeasurementButton'
import type { ParcelData } from './layers/esri-layer-manager'
import type { HomeForSale } from './layers/homes-layer-manager'
import type { CommercialProperty } from './layers/commercial-layer-manager'
import type { DevelopmentSite } from './layers/development-sites-layer-manager'
import type { VacantLot } from './layers/vacant-lots-layer-manager'

// Import Mapbox CSS
import 'mapbox-gl/dist/mapbox-gl.css'
// MapboxDraw CSS no longer needed - using custom GeoJSON measurement

// =============================================================================
// Types
// =============================================================================

export interface MapContainerProps {
  /** Custom class name for the container */
  className?: string
  /** Map style URL (defaults to streets-v12) - will be overridden by 3D mode */
  mapStyle?: string
  /** Initial zoom level */
  initialZoom?: number
  /** Initial center coordinates [lng, lat] */
  initialCenter?: [number, number]
  /** Whether to load ESRI layers */
  enableESRILayers?: boolean
  /** Whether to load the homes for sale layer */
  enableHomesLayer?: boolean
  /** Whether to load the commercial properties layer */
  enableCommercialLayer?: boolean
  /** Whether to load the development sites layer */
  enableDevelopmentSitesLayer?: boolean
  /** Whether to load the vacant lots layer */
  enableVacantLotsLayer?: boolean
  /** Whether to show the zoning tooltip on hover */
  showZoningTooltip?: boolean
  /** Whether to show the layer panel */
  showLayerPanel?: boolean
  /** Whether to show the parcel popup on selection */
  showParcelPopup?: boolean
  /** Callback when map finishes loading */
  onMapLoad?: (map: mapboxgl.Map) => void
  /** Callback when map encounters an error */
  onMapError?: (error: Error) => void
  /** Callback when a parcel is selected */
  onParcelSelect?: (parcel: ParcelData) => void
  /** Callback when parcel selection is cleared */
  onParcelClear?: () => void
  /** Callback when user wants to ask about a parcel (sends context to chat) */
  onParcelAsk?: (parcel: ParcelData) => void
  /** Callback when user wants to visualize a parcel */
  onParcelVisualize?: (parcel: ParcelData) => void
  /** Callback when user wants to study a parcel (button hidden when omitted) */
  onParcelStudy?: (parcel: ParcelData) => void
  /** Callback when a home for sale marker is clicked */
  onHomeClick?: (home: HomeForSale) => void
  /** Callback when a commercial property marker is clicked */
  onCommercialPropertyClick?: (property: CommercialProperty) => void
  /** Callback when a development site marker is clicked */
  onDevelopmentSiteClick?: (site: DevelopmentSite) => void
  /** Callback when a vacant lot marker is clicked */
  onVacantLotClick?: (lot: VacantLot) => void
  /** Callback when user wants to analyze a vacant lot */
  onVacantLotAnalyze?: (lot: VacantLot) => void
  /** Callback when user wants to visualize a vacant lot */
  onVacantLotVisualize?: (lot: VacantLot) => void
  /** Callback when user wants to view street view for a vacant lot */
  onVacantLotStreetView?: (lot: VacantLot) => void
}

// =============================================================================
// Component
// =============================================================================

export function MapContainer({
  className = '',
  mapStyle,
  initialZoom = DEFAULT_ZOOM,
  initialCenter = MILWAUKEE_CENTER,
  enableESRILayers = true,
  enableHomesLayer = true,
  enableCommercialLayer = true,
  enableDevelopmentSitesLayer = true,
  enableVacantLotsLayer = true,
  showZoningTooltip = true,
  showLayerPanel = true,
  showParcelPopup = true,
  onMapLoad,
  onMapError,
  onParcelSelect,
  onParcelClear,
  onParcelAsk,
  onParcelVisualize,
  onParcelStudy,
  onHomeClick,
  onCommercialPropertyClick,
  onDevelopmentSiteClick,
  onVacantLotClick,
  onVacantLotAnalyze,
  onVacantLotVisualize,
  onVacantLotStreetView,
}: MapContainerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<mapboxgl.Map | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedParcel, setSelectedParcel] = useState<ParcelData | null>(null)
  const [selectedHome, setSelectedHome] = useState<HomeForSale | null>(null)
  const [selectedCommercialProperty, setSelectedCommercialProperty] = useState<CommercialProperty | null>(null)
  const [selectedDevelopmentSite, setSelectedDevelopmentSite] = useState<DevelopmentSite | null>(null)
  const [selectedVacantLot, setSelectedVacantLot] = useState<VacantLot | null>(null)
  const [isStyleChanging, setIsStyleChanging] = useState(false)

  const {
    setMap,
    setIsMapLoaded,
    setMapError,
    setSelectedParcelId,
    is3DMode,
    animateTo3DView,
    animateTo2DView,
    marker,
    isMeasuring,
    setIsMeasuring,
    setMeasurement,
  } = useMap()

  // Ref to track the Mapbox marker instance
  const markerInstanceRef = useRef<mapboxgl.Marker | null>(null)

  // Measurement tool state: collected polygon vertices
  const measurePointsRef = useRef<[number, number][]>([])
  const measureCleanupRef = useRef<(() => void) | null>(null)

  // Determine the style URL based on 3D mode (prop overrides if provided)
  const effectiveStyle = mapStyle ?? (is3DMode ? MAP_STYLE_3D : MAP_STYLE_2D)

  // Handle parcel selection from ESRI layers
  const handleParcelSelect = useCallback(
    (parcel: ParcelData) => {
      setSelectedParcel(parcel)
      setSelectedParcelId(parcel.taxKey || null)
      onParcelSelect?.(parcel)
    },
    [setSelectedParcelId, onParcelSelect]
  )

  // Handle parcel clear
  const handleParcelClear = useCallback(() => {
    setSelectedParcel(null)
    setSelectedParcelId(null)
    onParcelClear?.()
  }, [setSelectedParcelId, onParcelClear])

  // Handle popup close
  const handlePopupClose = useCallback(() => {
    setSelectedParcel(null)
    // Note: We don't clear the map selection here, just the popup
    // The visual highlight remains until user clicks elsewhere
  }, [])

  // Handle "Ask about this parcel" action
  const handleAskAboutParcel = useCallback(
    (parcel: ParcelData) => {
      onParcelAsk?.(parcel)
      // Close popup after asking
      setSelectedParcel(null)
    },
    [onParcelAsk]
  )

  // Handle home click from layer
  const handleHomeClick = useCallback(
    (home: HomeForSale) => {
      // Close other popups
      setSelectedParcel(null)
      setSelectedCommercialProperty(null)
      setSelectedDevelopmentSite(null)
      setSelectedVacantLot(null)
      // Show home popup
      setSelectedHome(home)
      onHomeClick?.(home)
    },
    [onHomeClick]
  )

  // Handle home popup close
  const handleHomePopupClose = useCallback(() => {
    setSelectedHome(null)
  }, [])

  // Handle commercial property click from layer
  const handleCommercialPropertyClick = useCallback(
    (property: CommercialProperty) => {
      // Close other popups
      setSelectedParcel(null)
      setSelectedHome(null)
      setSelectedDevelopmentSite(null)
      setSelectedVacantLot(null)
      // Show commercial property popup
      setSelectedCommercialProperty(property)
      onCommercialPropertyClick?.(property)
    },
    [onCommercialPropertyClick]
  )

  // Handle commercial property popup close
  const handleCommercialPropertyPopupClose = useCallback(() => {
    setSelectedCommercialProperty(null)
  }, [])

  // Handle development site click from layer
  const handleDevelopmentSiteClick = useCallback(
    (site: DevelopmentSite) => {
      // Close other popups
      setSelectedParcel(null)
      setSelectedHome(null)
      setSelectedCommercialProperty(null)
      setSelectedVacantLot(null)
      // Show development site popup
      setSelectedDevelopmentSite(site)
      onDevelopmentSiteClick?.(site)
    },
    [onDevelopmentSiteClick]
  )

  // Handle development site popup close
  const handleDevelopmentSitePopupClose = useCallback(() => {
    setSelectedDevelopmentSite(null)
  }, [])

  // Handle vacant lot click from layer
  const handleVacantLotClick = useCallback(
    (lot: VacantLot) => {
      // Close other popups
      setSelectedParcel(null)
      setSelectedHome(null)
      setSelectedCommercialProperty(null)
      setSelectedDevelopmentSite(null)
      // Show vacant lot popup
      setSelectedVacantLot(lot)
      onVacantLotClick?.(lot)
    },
    [onVacantLotClick]
  )

  // Handle vacant lot popup close
  const handleVacantLotPopupClose = useCallback(() => {
    setSelectedVacantLot(null)
  }, [])

  // Handle analyze vacant lot
  const handleAnalyzeVacantLot = useCallback(
    (lot: VacantLot) => {
      onVacantLotAnalyze?.(lot)
      setSelectedVacantLot(null)
    },
    [onVacantLotAnalyze]
  )

  // Handle visualize vacant lot
  const handleVisualizeVacantLot = useCallback(
    (lot: VacantLot) => {
      onVacantLotVisualize?.(lot)
      setSelectedVacantLot(null)
    },
    [onVacantLotVisualize]
  )

  // Handle street view for vacant lot
  const handleVacantLotStreetView = useCallback(
    (lot: VacantLot) => {
      onVacantLotStreetView?.(lot)
      // Don't close popup - let the modal overlay it
    },
    [onVacantLotStreetView]
  )

  // Initial map setup
  useEffect(() => {
    // Check for Mapbox access token
    const accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
    if (!accessToken) {
      const tokenError =
        'Mapbox access token is not configured. Please set NEXT_PUBLIC_MAPBOX_TOKEN in your environment variables.'
      setError(tokenError)
      setMapError(tokenError)
      setIsLoading(false)
      return undefined
    }

    // Don't initialize if container is not ready or map already exists
    if (!mapContainerRef.current || mapInstanceRef.current) {
      return undefined
    }

    // Set the access token
    mapboxgl.accessToken = accessToken

    try {
      // Initialize the map with the effective style
      const map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: effectiveStyle,
        center: initialCenter,
        zoom: initialZoom,
        attributionControl: true,
        preserveDrawingBuffer: true,
      })

      mapInstanceRef.current = map

      // Add navigation controls
      map.addControl(
        new mapboxgl.NavigationControl({
          visualizePitch: true,
        }),
        'top-right'
      )

      // Add scale control
      map.addControl(
        new mapboxgl.ScaleControl({
          maxWidth: 100,
          unit: 'imperial',
        }),
        'bottom-right'
      )

      // Handle map load event
      const handleMapLoaded = () => {
        // Force a resize to ensure the map renders correctly
        // This fixes issues where the container has incorrect dimensions during initial render
        map.resize()

        setIsLoading(false)
        setIsMapLoaded(true)
        setMap(map)
        onMapLoad?.(map)
      }

      map.on('load', handleMapLoaded)

      // Also trigger resize on 'idle' for slower style loads
      map.once('idle', () => {
        map.resize()
      })

      // Check if map is already loaded (can happen with cached styles or fast loads)
      // This handles the race condition where 'load' fires before we attach the listener
      if (map.loaded()) {
        handleMapLoaded()
      }

      // Handle map error event
      map.on('error', (e) => {
        const errorMessage =
          e.error?.message || 'An error occurred while loading the map'
        setError(errorMessage)
        setMapError(errorMessage)
        setIsLoading(false)
        onMapError?.(new Error(errorMessage))
      })

      // Cleanup on unmount
      return () => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove()
          mapInstanceRef.current = null
          setMap(null)
          setIsMapLoaded(false)
        }
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Failed to initialize map'
      setError(errorMessage)
      setMapError(errorMessage)
      setIsLoading(false)
      onMapError?.(err instanceof Error ? err : new Error(errorMessage))
      return undefined
    }
    // Note: effectiveStyle is intentionally excluded - style changes are handled separately
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    initialZoom,
    initialCenter,
    setMap,
    setIsMapLoaded,
    setMapError,
    onMapLoad,
    onMapError,
  ])

  // Track previous 3D mode to detect changes
  const prev3DModeRef = useRef(is3DMode)

  // Handle marker from chat/context - renders a pin at the specified location
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || isLoading) return

    // Remove existing marker if any
    if (markerInstanceRef.current) {
      markerInstanceRef.current.remove()
      markerInstanceRef.current = null
    }

    // Add new marker if coordinates are provided
    if (marker?.coordinates && Array.isArray(marker.coordinates) && marker.coordinates.length >= 2) {
      const [lng, lat] = marker.coordinates

      // Validate coordinates
      if (
        typeof lng === 'number' &&
        typeof lat === 'number' &&
        !isNaN(lng) &&
        !isNaN(lat)
      ) {
        // Create marker element with custom styling
        const el = document.createElement('div')
        el.className = 'chat-marker'
        el.innerHTML = `
          <div style="
            width: 32px;
            height: 32px;
            background: #0ea5e9;
            border: 3px solid white;
            border-radius: 50% 50% 50% 0;
            transform: rotate(-45deg);
            box-shadow: 0 2px 8px rgba(0,0,0,0.3);
            display: flex;
            align-items: center;
            justify-content: center;
          ">
            <div style="
              width: 8px;
              height: 8px;
              background: white;
              border-radius: 50%;
              transform: rotate(45deg);
            "></div>
          </div>
        `

        // Create and add the marker
        const newMarker = new mapboxgl.Marker({
          element: el,
          anchor: 'bottom',
        })
          .setLngLat([lng, lat])
          .addTo(map)

        // Add popup with label if provided
        if (marker.label) {
          const popup = new mapboxgl.Popup({
            offset: 25,
            closeButton: false,
            closeOnClick: false,
          }).setHTML(`
            <div style="
              font-family: system-ui, -apple-system, sans-serif;
              font-size: 14px;
              font-weight: 600;
              padding: 4px 8px;
            ">${marker.label}</div>
          `)
          newMarker.setPopup(popup).togglePopup()
        }

        markerInstanceRef.current = newMarker
      }
    }
  }, [marker, isLoading])

  // Handle measurement mode: custom click-based polygon drawing with GeoJSON layers
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || isLoading) return

    // Cleanup previous measurement session
    const cleanup = () => {
      if (measureCleanupRef.current) {
        measureCleanupRef.current()
        measureCleanupRef.current = null
      }
      measurePointsRef.current = []
    }

    if (isMeasuring) {
      // Already active? Skip
      if (measureCleanupRef.current) return

      // Dynamically import Turf
      Promise.all([
        import('@turf/area'),
        import('@turf/length'),
      ]).then(([areaModule, lengthModule]) => {
        const currentMap = mapInstanceRef.current
        if (!currentMap) return

        const turfArea = areaModule.default
        const turfLength = lengthModule.default
        const points: [number, number][] = []
        measurePointsRef.current = points

        const MEASURE_SOURCE = 'measurement-source'
        const MEASURE_FILL = 'measurement-fill'
        const MEASURE_LINE = 'measurement-line'
        const MEASURE_POINTS = 'measurement-points'

        // Add GeoJSON source for measurement polygon
        currentMap.addSource(MEASURE_SOURCE, {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        })

        // Polygon fill (semi-transparent sky blue)
        currentMap.addLayer({
          id: MEASURE_FILL,
          type: 'fill',
          source: MEASURE_SOURCE,
          filter: ['==', '$type', 'Polygon'],
          paint: {
            'fill-color': '#0ea5e9',
            'fill-opacity': 0.2,
          },
        })

        // Polygon/line outline
        currentMap.addLayer({
          id: MEASURE_LINE,
          type: 'line',
          source: MEASURE_SOURCE,
          paint: {
            'line-color': '#0ea5e9',
            'line-width': 3,
            'line-dasharray': [2, 1],
          },
        })

        // Vertex points
        currentMap.addLayer({
          id: MEASURE_POINTS,
          type: 'circle',
          source: MEASURE_SOURCE,
          filter: ['==', '$type', 'Point'],
          paint: {
            'circle-radius': 6,
            'circle-color': '#ffffff',
            'circle-stroke-color': '#0ea5e9',
            'circle-stroke-width': 2,
          },
        })

        // Update the GeoJSON source with current points
        const updateSource = () => {
          const source = currentMap.getSource(MEASURE_SOURCE) as mapboxgl.GeoJSONSource | undefined
          if (!source) return

          const features: GeoJSON.Feature[] = []

          // Add vertex point features
          for (const pt of points) {
            features.push({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: pt },
              properties: {},
            })
          }

          if (points.length >= 2) {
            // Draw a line through all points
            features.push({
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: [...points],
              },
              properties: {},
            })
          }

          if (points.length >= 3) {
            // Close the polygon
            const closed = [...points, points[0]]
            features.push({
              type: 'Feature',
              geometry: {
                type: 'Polygon',
                coordinates: [closed],
              },
              properties: {},
            })

            // Calculate area and perimeter
            const polygon: GeoJSON.Feature<GeoJSON.Polygon> = {
              type: 'Feature',
              geometry: { type: 'Polygon', coordinates: [closed] },
              properties: {},
            }

            const areaSqM = turfArea(polygon)
            const areaSqFt = areaSqM * 10.7639
            const perimeterKm = turfLength(polygon, { units: 'kilometers' })
            const perimeterFt = perimeterKm * 3280.84

            setMeasurement({
              areaSqFt: Math.round(areaSqFt),
              areaAcres: Math.round((areaSqFt / 43560) * 100) / 100,
              perimeterFt: Math.round(perimeterFt),
            })
          } else {
            setMeasurement(null)
          }

          source.setData({ type: 'FeatureCollection', features })
        }

        // Click handler: add a vertex
        const handleClick = (e: mapboxgl.MapMouseEvent) => {
          e.preventDefault()
          points.push([e.lngLat.lng, e.lngLat.lat])
          console.log(`[measurement] Point ${points.length}: [${e.lngLat.lng.toFixed(5)}, ${e.lngLat.lat.toFixed(5)}]`)
          updateSource()
        }

        // Double-click handler: finish polygon (prevent zoom)
        const handleDblClick = (e: mapboxgl.MapMouseEvent) => {
          e.preventDefault()
          // Remove the duplicate last point added by the second click of dblclick
          if (points.length > 3) {
            points.pop()
            updateSource()
          }
          console.log('[measurement] Polygon complete with', points.length, 'vertices')
          // Remove click handler so no more points are added
          currentMap.off('click', handleClick)
        }

        currentMap.on('click', handleClick)
        currentMap.on('dblclick', handleDblClick)

        // Store cleanup function
        measureCleanupRef.current = () => {
          currentMap.off('click', handleClick)
          currentMap.off('dblclick', handleDblClick)
          try { currentMap.removeLayer(MEASURE_POINTS) } catch { /* */ }
          try { currentMap.removeLayer(MEASURE_LINE) } catch { /* */ }
          try { currentMap.removeLayer(MEASURE_FILL) } catch { /* */ }
          try { currentMap.removeSource(MEASURE_SOURCE) } catch { /* */ }
        }

        console.log('[measurement] Ready - click to place vertices, double-click to finish')
      }).catch((err) => {
        console.error('[measurement] Failed to load Turf.js:', err)
      })
    } else {
      cleanup()
      setMeasurement(null)
    }

    return () => {
      // Only cleanup if we're unmounting, not on every re-render
      // The cleanup for toggling off is handled in the else branch above
    }
  }, [isMeasuring, isLoading, setMeasurement])

  // Handle Escape key to exit measurement mode
  useEffect(() => {
    if (!isMeasuring) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMeasuring(false)
        setMeasurement(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isMeasuring, setIsMeasuring, setMeasurement])

  // Clean up measurement on style change
  useEffect(() => {
    if (isStyleChanging && measureCleanupRef.current) {
      measureCleanupRef.current()
      measureCleanupRef.current = null
      measurePointsRef.current = []
      if (isMeasuring) {
        setIsMeasuring(false)
        setMeasurement(null)
      }
    }
  }, [isStyleChanging, isMeasuring, setIsMeasuring, setMeasurement])

  // Handle 3D mode style switching and camera animation
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || isLoading) return

    // Only trigger if 3D mode actually changed
    if (prev3DModeRef.current === is3DMode) return
    prev3DModeRef.current = is3DMode

    // Set flag to indicate style is changing
    setIsStyleChanging(true)

    // Get current camera state before style change
    const currentCenter = map.getCenter()
    const currentZoom = map.getZoom()

    // Determine the new style
    const newStyle = is3DMode ? MAP_STYLE_3D : MAP_STYLE_2D

    // Handle style load event
    const handleStyleLoad = () => {
      // Restore center and zoom (with validation to prevent NaN corruption)
      const lng = currentCenter.lng
      const lat = currentCenter.lat
      if (!isNaN(lng) && !isNaN(lat) && lng !== 0 && lat !== 0) {
        map.setCenter([lng, lat])
      } else {
        // Fallback to Milwaukee center if coordinates are invalid
        map.setCenter([-87.9065, 43.0389])
      }
      if (!isNaN(currentZoom) && currentZoom > 0) {
        map.setZoom(currentZoom)
      }

      // Animate camera after style loads
      if (is3DMode) {
        animateTo3DView()
      } else {
        animateTo2DView()
      }

      // Style change complete
      setIsStyleChanging(false)
    }

    // Listen for style load
    map.once('style.load', handleStyleLoad)

    // Switch to the new style
    map.setStyle(newStyle)
  }, [is3DMode, isLoading, animateTo3DView, animateTo2DView])

  // Always render the map container - overlay loading/error states on top
  return (
    <div
      className={`relative h-full ${className}`}
      data-testid="map-container"
    >
      {/* Map container - always rendered so ref is attached */}
      <div
        ref={mapContainerRef}
        className={`absolute inset-0 z-0 ${isMeasuring ? 'measurement-active' : ''}`}
        style={{ width: '100%', height: '100%' }}
        data-testid="mapbox-container"
      />

      {/* Force crosshair cursor when measuring - overrides all programmatic cursor changes */}
      {isMeasuring && (
        <style>{`
          .measurement-active canvas,
          .measurement-active .mapboxgl-canvas {
            cursor: crosshair !important;
          }
        `}</style>
      )}

      {/* Loading overlay */}
      {isLoading && !error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-100 dark:bg-neutral-800 z-10">
          <div className="w-20 h-20 mb-4 rounded-lg bg-sky-100 dark:bg-sky-900 flex items-center justify-center border-2 border-black dark:border-white">
            <Loader2 className="w-10 h-10 text-sky-600 dark:text-sky-400 animate-spin" />
          </div>
          <p className="font-sans text-neutral-600 dark:text-neutral-400 text-center px-4">
            Loading map...
          </p>
        </div>
      )}

      {/* Error overlay */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-100 dark:bg-neutral-800 p-6 z-10">
          <div className="w-20 h-20 mb-4 rounded-lg bg-red-100 dark:bg-red-900 flex items-center justify-center border-2 border-black dark:border-white">
            <AlertTriangle className="w-10 h-10 text-red-600 dark:text-red-400" />
          </div>
          <p className="font-sans font-semibold text-neutral-900 dark:text-neutral-50 text-center mb-2">
            {error.includes('PMTiles') ? 'Map Tiles Unavailable' :
             error.includes('Mapbox') ? 'Map Failed to Load' :
             error.includes('fetch') ? 'Network Error' :
             'Map Error'}
          </p>
          <p className="font-sans text-sm text-neutral-600 dark:text-neutral-400 text-center max-w-md mb-4">
            {error.includes('fetch')
              ? 'Could not connect to the map server. Please check your internet connection.'
              : error}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white font-medium text-sm rounded border-2 border-black shadow-[2px_2px_0_0_black] hover:translate-x-[-1px] hover:translate-y-[-1px] active:translate-x-[1px] active:translate-y-[1px] transition-all"
          >
            Refresh Page
          </button>
          <p className="font-sans text-xs text-neutral-500 dark:text-neutral-500 text-center mt-4">
            {error.includes('PMTiles') && 'Service: PMTiles (Cloudflare R2)'}
            {error.includes('Mapbox') && 'Service: Mapbox GL'}
            {error.includes('arcgis') && 'Service: Milwaukee ESRI'}
          </p>
        </div>
      )}

      {/* ESRI layers, controls, and popup - only show when map is loaded */}
      {!isLoading && !error && (
        <>
          {enableESRILayers && (
            <ESRILayerLoader
              onParcelSelect={handleParcelSelect}
              onParcelClear={handleParcelClear}
              showZoningTooltip={showZoningTooltip}
              isStyleChanging={isStyleChanging}
            />
          )}
          {enableHomesLayer && (
            <HomesLayerLoader
              onHomeClick={handleHomeClick}
              isStyleChanging={isStyleChanging}
            />
          )}
          {enableCommercialLayer && (
            <CommercialPropertiesLayerLoader
              onPropertyClick={handleCommercialPropertyClick}
              isStyleChanging={isStyleChanging}
            />
          )}
          {enableDevelopmentSitesLayer && (
            <DevelopmentSitesLayerLoader
              onSiteClick={handleDevelopmentSiteClick}
              isStyleChanging={isStyleChanging}
            />
          )}
          {enableVacantLotsLayer && (
            <VacantLotsLayerLoader
              onLotClick={handleVacantLotClick}
              isStyleChanging={isStyleChanging}
            />
          )}
          {showLayerPanel && <LayerPanel />}
          <MeasurementButton />
          <MapScreenshotButton />
          {showParcelPopup && selectedParcel && (
            <ParcelPopup
              parcel={selectedParcel}
              onClose={handlePopupClose}
              onAskAbout={onParcelAsk ? handleAskAboutParcel : undefined}
              onVisualize={onParcelVisualize}
              onStudy={onParcelStudy}
            />
          )}
          {selectedHome && (
            <HomePopup
              home={selectedHome}
              onClose={handleHomePopupClose}
            />
          )}
          {selectedCommercialProperty && (
            <CommercialPropertyPopup
              property={selectedCommercialProperty}
              onClose={handleCommercialPropertyPopupClose}
            />
          )}
          {selectedDevelopmentSite && (
            <DevelopmentSitePopup
              site={selectedDevelopmentSite}
              onClose={handleDevelopmentSitePopupClose}
            />
          )}
          {selectedVacantLot && (
            <VacantLotPopup
              lot={selectedVacantLot}
              onClose={handleVacantLotPopupClose}
              onAnalyze={onVacantLotAnalyze ? handleAnalyzeVacantLot : undefined}
              onVisualize={onVacantLotVisualize ? handleVisualizeVacantLot : undefined}
              onOpenStreetView={onVacantLotStreetView ? handleVacantLotStreetView : undefined}
            />
          )}
        </>
      )}
    </div>
  )
}

// =============================================================================
// Placeholder Component (for when MapProvider is not available)
// =============================================================================

export function MapPlaceholder({ className = '' }: { className?: string }) {
  return (
    <div
      className={`relative flex flex-col h-full bg-neutral-200 dark:bg-neutral-900 ${className}`}
      data-testid="map-placeholder"
    >
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-100 dark:bg-neutral-800">
        <div className="w-20 h-20 mb-4 rounded-lg bg-neutral-200 dark:bg-neutral-700 flex items-center justify-center border-2 border-black dark:border-white">
          <MapPin className="w-10 h-10 text-neutral-500 dark:text-neutral-400" />
        </div>
        <p className="font-sans text-neutral-600 dark:text-neutral-400 text-center px-4">
          Map will render here
        </p>
        <p className="font-sans text-neutral-500 dark:text-neutral-500 text-sm mt-2">
          Mapbox + ESRI ArcGIS layers
        </p>
      </div>
    </div>
  )
}
