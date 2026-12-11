interface LatLng {
  lat: number
  lng: number
}

/**
 * Picks the location to save with a Street View capture, as [lng, lat].
 * Order: where the panorama actually is, then the geocoded address, then the
 * caller's coordinates (only if they are real, not an approximation).
 */
export function resolveCaptureLocation(input: {
  panorama?: LatLng | null
  geocoded?: LatLng | null
  passed?: LatLng | null
  passedIsApproximate: boolean
}): [number, number] | undefined {
  const pick =
    input.panorama ?? input.geocoded ?? (input.passedIsApproximate ? null : input.passed) ?? null
  return pick ? [pick.lng, pick.lat] : undefined
}

/**
 * What a Street View capture is saved with. The zone code is what lets the
 * visualizer load zoning for the picture, so it must travel with the capture.
 */
export function streetViewCaptureDetails(input: {
  address: string
  location: [number, number] | undefined
  zoneCode?: string
}): { address: string; coordinates: [number, number] | undefined; sourceType: 'street_view'; zoneCode?: string } {
  return {
    address: input.address,
    coordinates: input.location,
    sourceType: 'street_view',
    ...(input.zoneCode ? { zoneCode: input.zoneCode } : {}),
  }
}
