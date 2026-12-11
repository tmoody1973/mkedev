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

const refineMock = vi.fn()
vi.mock('convex/react', () => ({
  useAction: () => refineMock,
}))

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConvexError } from 'convex/values'
import { RefineBox } from '@/components/visualizer/RefineBox'
import { useVisualizerStore } from '@/stores/visualizerStore'

describe('RefineBox', () => {
  beforeEach(() => {
    localStorage.clear()
    refineMock.mockReset()
    useVisualizerStore.setState(useVisualizerStore.getInitialState(), true)
    useVisualizerStore.setState({ generatedImage: 'data:image/png;base64,A', refineSteps: ['data:image/png;base64,A'] })
  })

  it('disables Refine for empty or whitespace input and never calls the action', async () => {
    render(<RefineBox />)
    const button = screen.getByRole('button', { name: 'Refine' })
    expect(button).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox'), '   ')
    expect(button).toBeDisabled()
    expect(refineMock).not.toHaveBeenCalled()
  })

  it('shows Step back only with two or more steps', () => {
    const { unmount } = render(<RefineBox />)
    expect(screen.queryByRole('button', { name: 'Step back' })).not.toBeInTheDocument()
    unmount()
    useVisualizerStore.setState({ refineSteps: ['data:image/png;base64,A', 'data:image/png;base64,B'] })
    render(<RefineBox />)
    expect(screen.getByRole('button', { name: 'Step back' })).toBeInTheDocument()
  })

  it('shows the server message in an alert when the action rejects', async () => {
    refineMock.mockRejectedValue(new ConvexError({ kind: 'rate_limited', message: 'LIMIT' }))
    render(<RefineBox />)
    await userEvent.type(screen.getByRole('textbox'), 'make it brick')
    await userEvent.click(screen.getByRole('button', { name: 'Refine' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('LIMIT')
  })

  it('pushes the new image on success, trimming the instruction', async () => {
    refineMock.mockResolvedValue({ success: true, generatedImageBase64: 'data:image/png;base64,B' })
    render(<RefineBox />)
    await userEvent.type(screen.getByRole('textbox'), '  add trees  {enter}')
    expect(refineMock).toHaveBeenCalledWith({ imageBase64: 'data:image/png;base64,A', instruction: 'add trees' })
    await vi.waitFor(() => expect(useVisualizerStore.getState().generatedImage).toBe('data:image/png;base64,B'))
  })

  it('shows a message and does not push when no image comes back', async () => {
    refineMock.mockResolvedValue({ success: true, generatedImageBase64: null })
    render(<RefineBox />)
    await userEvent.type(screen.getByRole('textbox'), 'add trees')
    await userEvent.click(screen.getByRole('button', { name: 'Refine' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No image came back. Try again.')
    expect(useVisualizerStore.getState().refineSteps).toHaveLength(1)
  })

  it('ignores a second submit while one is in flight', async () => {
    let resolve: (v: unknown) => void = () => {}
    refineMock.mockReturnValue(new Promise((r) => { resolve = r }))
    render(<RefineBox />)
    await userEvent.type(screen.getByRole('textbox'), 'add trees{enter}')
    await userEvent.keyboard('{enter}')
    expect(refineMock).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolve({ success: true, generatedImageBase64: 'data:image/png;base64,B' })
    })
  })

  it('does not touch the store when the image changed while the refine was in flight', async () => {
    let resolve: (v: unknown) => void = () => {}
    refineMock.mockReturnValue(new Promise((r) => { resolve = r }))
    render(<RefineBox />)
    await userEvent.type(screen.getByRole('textbox'), 'add trees{enter}')
    act(() => {
      useVisualizerStore.setState({ generatedImage: 'data:image/png;base64,Z', refineSteps: ['data:image/png;base64,Z'] })
    })
    await act(async () => {
      resolve({ success: true, generatedImageBase64: 'data:image/png;base64,B' })
    })
    expect(useVisualizerStore.getState().generatedImage).toBe('data:image/png;base64,Z')
    expect(useVisualizerStore.getState().refineSteps).toEqual(['data:image/png;base64,Z'])
  })

  it('is disabled with a note for a saved (https) image and never calls the action', async () => {
    useVisualizerStore.setState({ generatedImage: 'https://x.test/a.png', refineSteps: ['https://x.test/a.png'] })
    render(<RefineBox />)
    expect(screen.getByRole('textbox')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Refine' })).toBeDisabled()
    expect(screen.getByText("Refining a saved image isn't available yet. Use Continue Editing instead.")).toBeInTheDocument()
    await userEvent.keyboard('{enter}')
    expect(refineMock).not.toHaveBeenCalled()
  })
})
