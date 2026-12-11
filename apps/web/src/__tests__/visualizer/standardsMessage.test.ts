import { describe, it, expect } from 'vitest'
import { standardsMessage } from '@/lib/visualizer/standardsMessage'

describe('standardsMessage', () => {
  const base = { code: 'LB2', loading: false, failed: false, hasNumbers: false }
  it('says it is looking while a lookup is out', () => {
    expect(standardsMessage({ ...base, loading: true })).toBe('Looking up LB2 standards…')
  })
  it('says the check failed, not that nothing exists', () => {
    expect(standardsMessage({ ...base, failed: true })).toBe("Couldn't check the zoning code for LB2. Close the visualizer and reopen it to try again.")
  })
  it('says none were found when the lookup worked and came back empty', () => {
    expect(standardsMessage(base)).toBe('No dimensional standards found for LB2.')
  })
  it('says nothing when there are numbers or no district', () => {
    expect(standardsMessage({ ...base, hasNumbers: true })).toBeNull()
    expect(standardsMessage({ ...base, code: undefined })).toBeNull()
  })
})
