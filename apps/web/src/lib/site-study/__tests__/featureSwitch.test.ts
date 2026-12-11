import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isSiteStudyEnabled } from '../featureSwitch'
import { installMemoryStorage, type MemoryStorage } from './memoryStorage'

function visit(search: string): void {
  window.history.replaceState({}, '', `/${search}`)
}

describe('isSiteStudyEnabled', () => {
  let storage: MemoryStorage
  beforeEach(() => {
    vi.restoreAllMocks()
    storage = installMemoryStorage()
    visit('')
  })

  it('is off by default', () => {
    expect(isSiteStudyEnabled()).toBe(false)
  })

  it('?study=on turns it on and stays on after a reload without the parameter', () => {
    visit('?study=on')
    expect(isSiteStudyEnabled()).toBe(true)
    visit('')
    expect(isSiteStudyEnabled()).toBe(true)
  })

  it('?study=off turns it off', () => {
    visit('?study=on')
    isSiteStudyEnabled()
    visit('?study=off')
    expect(isSiteStudyEnabled()).toBe(false)
    visit('')
    expect(isSiteStudyEnabled()).toBe(false)
  })

  it('ignores other values of study', () => {
    visit('?study=maybe')
    expect(isSiteStudyEnabled()).toBe(false)
  })

  it('returns false when storage throws', () => {
    visit('?study=on')
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('private browsing')
    })
    vi.spyOn(storage, 'getItem').mockImplementation(() => {
      throw new Error('private browsing')
    })
    expect(isSiteStudyEnabled()).toBe(false)
  })

  it('returns false on the server (no window)', () => {
    vi.stubGlobal('window', undefined)
    try {
      expect(isSiteStudyEnabled()).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
