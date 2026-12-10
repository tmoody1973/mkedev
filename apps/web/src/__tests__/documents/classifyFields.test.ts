import { it, expect } from 'vitest'
import { coerceStringFields } from '@convex/documents/classifyFields'

it('turns numbers into strings and anything else into undefined', () => {
  const input = { lotSize: 4800, buildingHeight: 35, projectAddress: '123 Main St', proposedUse: null }
  const before = { ...input }
  expect(coerceStringFields(input)).toEqual({
    lotSize: '4800', buildingHeight: '35', projectAddress: '123 Main St', proposedUse: undefined,
  })
  expect(input).toEqual(before)
})
