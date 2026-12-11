import { describe, it, expect } from 'vitest'
import { resolveCaptureLocation } from '@/lib/visualizer/streetViewLocation'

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
