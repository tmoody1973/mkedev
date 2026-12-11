import { describe, expect, it } from 'vitest'
import { plural } from '../format'

describe('plural', () => {
  it('uses the singular for exactly one', () => {
    expect(plural(1, 'storey')).toBe('1 storey')
  })

  it('pluralises other counts', () => {
    expect(plural(0, 'storey')).toBe('0 storeys')
    expect(plural(2, 'storey')).toBe('2 storeys')
  })
})
