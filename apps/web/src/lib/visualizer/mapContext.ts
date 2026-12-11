// ESRI endpoint for zoning queries
const ESRI_ZONING_URL =
  'https://milwaukeemaps.milwaukee.gov/arcgis/rest/services/planning/zoning/MapServer/11/query'

export interface MapContext {
  address?: string
  zoneCode?: string
  zoneCategory?: string
}

/**
 * Looks up the street address (Mapbox reverse geocode) and zoning (Milwaukee ESRI)
 * at a point. Never throws; missing pieces are simply left out.
 */
export async function lookupMapContext(lng: number, lat: number): Promise<MapContext> {
  // Reverse geocode to get address (Mapbox)
  let address: string | undefined
  try {
    const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
    if (mapboxToken) {
      const geocodeResponse = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${mapboxToken}&types=address,poi&limit=1`
      )
      const geocodeData = await geocodeResponse.json()
      if (geocodeData.features?.length > 0) {
        address = geocodeData.features[0].place_name
      }
    }
  } catch (err) {
    console.warn('Reverse geocoding failed:', err)
  }

  // Query zoning at point (Milwaukee ESRI)
  let zoneCode: string | undefined
  let zoneCategory: string | undefined
  try {
    const params = new URLSearchParams({
      geometry: `${lng},${lat}`,
      geometryType: 'esriGeometryPoint',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'Zoning,ZoningCategory',
      returnGeometry: 'false',
      f: 'json',
    })
    const zoningResponse = await fetch(`${ESRI_ZONING_URL}?${params}`)
    const zoningData = await zoningResponse.json()
    if (zoningData.features?.length > 0) {
      const attrs = zoningData.features[0].attributes
      zoneCode = attrs.Zoning || attrs.ZONING
      zoneCategory = attrs.ZoningCategory || undefined
    }
  } catch (err) {
    console.warn('Zoning query failed:', err)
  }

  return { address, zoneCode, zoneCategory }
}
