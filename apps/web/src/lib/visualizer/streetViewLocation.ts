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
 * Whether a capture was taken where Street View opened. Walking further than
 * about a block means the picture may show a different parcel, so its district
 * no longer applies. Unknown points count as "same": nothing shows a move.
 */
export function isSameSite(start: LatLng | null, capture: [number, number] | undefined, maxMeters = 100): boolean {
  if (!start || !capture) return true
  // ponytail: flat-earth distance, fine at city-block scale
  const dLat = (capture[1] - start.lat) * 111_320
  const dLng = (capture[0] - start.lng) * 111_320 * Math.cos((start.lat * Math.PI) / 180)
  return Math.hypot(dLat, dLng) <= maxMeters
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
