import { describe, it, expect } from 'vitest'
import { fitDimensions } from '@/lib/visualizer/fitImage'

describe('fitDimensions', () => {
  it('leaves small images alone', () => {
    expect(fitDimensions(800, 600, 2048)).toEqual({ width: 800, height: 600 })
  })
  it('fits the long side and keeps the ratio', () => {
    expect(fitDimensions(4096, 2048, 2048)).toEqual({ width: 2048, height: 1024 })
  })
  it('handles portrait', () => {
    expect(fitDimensions(3000, 6000, 2048)).toEqual({ width: 1024, height: 2048 })
  })
})
