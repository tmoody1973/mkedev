import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Header } from '@/components/shell/Header'
import { MapProvider } from '@/contexts/MapContext'

// =============================================================================
// Test: Header 3D Toggle Button
// Task Group 2 Tests
// =============================================================================

// Mock the UserMenu component since it depends on Clerk
vi.mock('@/components/user-menu', () => ({
  UserMenu: () => <div data-testid="user-menu">User Menu</div>,
}))

// Header reads voice state from VoiceProvider (Gemini Live); stub the hook so the
// shell renders without the real provider.
const mockToggleSession = vi.fn()
vi.mock('@/components/voice', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/voice')>()),
  useVoice: () => ({
    session: { state: 'inactive', isActive: false, error: null, transcript: [], currentTranscript: null },
    toggleSession: mockToggleSession,
  }),
}))

// Header's LayersDropdown reads MapContext
const wrap = (ui: React.ReactElement) => <MapProvider>{ui}</MapProvider>

describe('Header 3D Toggle Button', () => {
  it('renders 3D toggle button with Box icon', () => {
    render(wrap(<Header />))

    const button = screen.getByLabelText('Toggle 3D view')
    expect(button).toBeInTheDocument()
  })

  it('has correct aria-label and aria-pressed attributes', () => {
    const { rerender } = render(wrap(<Header is3DMode={false} />))

    const button = screen.getByLabelText('Toggle 3D view')
    expect(button).toHaveAttribute('aria-pressed', 'false')

    rerender(wrap(<Header is3DMode={true} />))
    expect(button).toHaveAttribute('aria-pressed', 'true')
  })

  it('calls on3DToggle callback when clicked', () => {
    const on3DToggle = vi.fn()
    render(wrap(<Header on3DToggle={on3DToggle} />))

    const button = screen.getByLabelText('Toggle 3D view')
    fireEvent.click(button)

    expect(on3DToggle).toHaveBeenCalledTimes(1)
  })

  it('shows active state (sky-500 bg) when 3D mode is enabled', () => {
    const { rerender } = render(wrap(<Header is3DMode={false} />))

    const button = screen.getByLabelText('Toggle 3D view')

    // When inactive, should have white/stone background
    expect(button.className).toContain('bg-white')
    expect(button.className).not.toContain('bg-sky-500')

    // When active, should have sky-500 background
    rerender(wrap(<Header is3DMode={true} />))
    expect(button.className).toContain('bg-sky-500')
  })
})
