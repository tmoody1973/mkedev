import { describe, it, expect } from 'vitest'
import { resolveCaptureLocation, streetViewCaptureDetails, isSameSite } from '@/lib/visualizer/streetViewLocation'

const pano = { lat: 43.1, lng: -87.1 }
const geo = { lat: 43.2, lng: -87.2 }
const passed = { lat: 43.3, lng: -87.3 }

describe('resolveCaptureLocation', () => {
  it('prefers the panorama position', () => {
    expect(resolveCaptureLocation({ panorama: pano, geocoded: geo, passed, passedIsApproximate: false })).toEqual([-87.1, 43.1])
  })
  it('uses the geocoded point next', () => {
    expect(resolveCaptureLocation({ geocoded: geo, passed, passedIsApproximate: false })).toEqual([-87.2, 43.2])
  })
  it('uses passed coordinates only when not approximate', () => {
    expect(resolveCaptureLocation({ passed, passedIsApproximate: false })).toEqual([-87.3, 43.3])
  })
  it('never uses approximate passed coordinates', () => {
    expect(resolveCaptureLocation({ passed, passedIsApproximate: true })).toBeUndefined()
  })
})

describe('streetViewCaptureDetails', () => {
  it('keeps the zone code so the visualizer can load zoning for the capture', () => {
    expect(streetViewCaptureDetails({ address: '777 N MILWAUKEE ST', location: [-87.9, 43.04], zoneCode: 'C9F(A)' })).toEqual({
      address: '777 N MILWAUKEE ST',
      coordinates: [-87.9, 43.04],
      sourceType: 'street_view',
      zoneCode: 'C9F(A)',
    })
  })
  it('leaves the zone code out when there is none', () => {
    expect(streetViewCaptureDetails({ address: 'A', location: undefined })).toEqual({
      address: 'A',
      coordinates: undefined,
      sourceType: 'street_view',
    })
  })
})

describe('isSameSite', () => {
  const start = { lat: 43.0409, lng: -87.9074 }
  it('is true a few metres along the street', () => {
    expect(isSameSite(start, [-87.9076, 43.0410])).toBe(true)
  })
  it('is false a couple of blocks away', () => {
    expect(isSameSite(start, [-87.9074, 43.0435])).toBe(false)
  })
  it('is true when either point is unknown, since nothing shows the camera moved', () => {
    expect(isSameSite(null, [-87.9, 43.04])).toBe(true)
    expect(isSameSite(start, undefined)).toBe(true)
  })
})
