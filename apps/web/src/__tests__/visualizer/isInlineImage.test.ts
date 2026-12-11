import { describe, it, expect } from 'vitest'
import { isInlineImage } from '@/lib/visualizer/isInlineImage'

describe('isInlineImage', () => {
  it('is true for data URLs and raw base64', () => {
    expect(isInlineImage('data:image/png;base64,AAA')).toBe(true)
    expect(isInlineImage('AAAA')).toBe(true)
  })
  it('is false for http(s) URLs and null', () => {
    expect(isInlineImage('https://x.test/a.png')).toBe(false)
    expect(isInlineImage('http://x.test/a.png')).toBe(false)
    expect(isInlineImage(null)).toBe(false)
  })
})
