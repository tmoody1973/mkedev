import { describe, it, expect, beforeEach, vi } from 'vitest'

// Node's global `localStorage` shadows jsdom's; install an in-memory one before the store loads.
vi.hoisted(() => {
  const data = new Map<string, string>()
  const memoryStorage: Storage = {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => {
      data.delete(k)
    },
    setItem: (k, v) => {
      data.set(k, String(v))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage, configurable: true })
})

vi.mock('@/lib/visualizer/fitImage', () => ({
  fitImage: vi.fn(async (d: string) => `fitted:${d}`),
}))
vi.mock('@/lib/visualizer/mapContext', () => ({
  lookupMapContext: vi.fn(async () => ({ address: '500 N Water St', zoneCode: 'C9C', zoneCategory: 'Downtown' })),
}))

import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ImageCapture } from '@/components/visualizer/ImageCapture'
import { useVisualizerStore } from '@/stores/visualizerStore'
import { fitImage } from '@/lib/visualizer/fitImage'

describe('ImageCapture', () => {
  beforeEach(() => {
    localStorage.clear()
    useVisualizerStore.setState(useVisualizerStore.getInitialState(), true)
    vi.mocked(fitImage).mockImplementation(async (d: string) => `fitted:${d}`)
  })

  it('renders the three ways in', () => {
    render(<ImageCapture />)
    expect(screen.getByRole('heading', { name: 'Choose a site' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Map view' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Street View' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument()
    expect(
      screen.getByText('Street View or a photo gives the most realistic result. Map view is best for massing from above.'),
    ).toBeInTheDocument()
  })

  it('disables Map view when there is no pending capture', () => {
    render(<ImageCapture />)
    const btn = screen.getByRole('button', { name: 'Map view' })
    expect(btn).toBeDisabled()
    expect(btn).toHaveAttribute('title', 'Open the visualizer from the map to capture it.')
  })

  it('disables Street View and shows the reason', () => {
    render(<ImageCapture streetViewDisabledReason="Select a parcel on the map first." />)
    expect(screen.getByRole('button', { name: 'Street View' })).toBeDisabled()
    expect(screen.getByText('Select a parcel on the map first.')).toBeInTheDocument()
  })

  it('calls onRequestStreetView', async () => {
    const onRequestStreetView = vi.fn()
    render(<ImageCapture onRequestStreetView={onRequestStreetView} />)
    await userEvent.click(screen.getByRole('button', { name: 'Street View' }))
    expect(onRequestStreetView).toHaveBeenCalledTimes(1)
  })

  it('Map view fits, looks up context, adds and selects the capture', async () => {
    useVisualizerStore.getState().setPendingMapCapture('data:image/png;base64,MAP', [-87.9, 43.04])
    render(<ImageCapture />)
    await userEvent.click(screen.getByRole('button', { name: 'Map view' }))
    await waitFor(() => expect(useVisualizerStore.getState().mode).toBe('edit'))
    const s = useVisualizerStore.getState()
    expect(s.sourceImage).toBe('fitted:data:image/png;base64,MAP')
    expect(s.address).toBe('500 N Water St')
    expect(s.sourceType).toBe('map')
    expect(s.screenshots[0].zoneCategory).toBe('Downtown')
  })

  it('shows an inline alert when fitImage rejects', async () => {
    vi.mocked(fitImage).mockRejectedValueOnce(new Error('That image could not be read. Try a different file.'))
    useVisualizerStore.getState().setPendingMapCapture('data:image/png;base64,MAP')
    render(<ImageCapture />)
    await userEvent.click(screen.getByRole('button', { name: 'Map view' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That image could not be read. Try a different file.')
  })

  it('rejects a non-image upload inline, without window.alert', () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    render(<ImageCapture />)
    const input = screen.getByLabelText('Upload image file') as HTMLInputElement
    const file = new File(['hi'], 'a.txt', { type: 'text/plain' })
    fireEvent.change(input, { target: { files: [file] } })
    expect(screen.getByRole('alert')).toHaveTextContent('Please upload a PNG, JPG, or WebP image.')
    expect(alertSpy).not.toHaveBeenCalled()
  })

  it('no longer mentions the purple camera button', () => {
    render(<ImageCapture />)
    expect(screen.queryByText(/purple camera button/)).not.toBeInTheDocument()
  })
})
