const STORAGE_KEY = 'mkedev.siteStudy'

/**
 * Release switch for the site study. Visiting any page with ?study=on turns it on
 * (remembered in localStorage); ?study=off turns it off. Off on the server and
 * whenever storage is unavailable (private browsing can throw).
 */
export function isSiteStudyEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const param = new URLSearchParams(window.location.search).get('study')
    if (param === 'on') window.localStorage.setItem(STORAGE_KEY, 'on')
    else if (param === 'off') window.localStorage.removeItem(STORAGE_KEY)
    return window.localStorage.getItem(STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}
