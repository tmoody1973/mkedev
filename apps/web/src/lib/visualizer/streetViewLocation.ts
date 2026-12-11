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
