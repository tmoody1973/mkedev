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

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OptionsGrid } from '@/components/visualizer/OptionsGrid'
import { useVisualizerStore } from '@/stores/visualizerStore'

const BUSY = 'The AI service is busy right now. Wait a minute and try again.'

describe('OptionsGrid', () => {
  beforeEach(() => {
    localStorage.clear()
    useVisualizerStore.setState(useVisualizerStore.getInitialState(), true)
  })

  it('shows done, pending and failed tiles and lets the user choose', async () => {
    useVisualizerStore.setState({
      mode: 'generate',
      options: [
        { status: 'done', image: 'data:image/png;base64,A' },
        { status: 'pending' },
        { status: 'failed', message: BUSY },
      ],
    })
    render(<OptionsGrid />)
    expect(screen.getAllByRole('button', { name: 'Use this one' })).toHaveLength(1)
    expect(screen.getByText(/Nano Banana 3/)).toBeInTheDocument()
    expect(screen.getByText(BUSY)).toBeInTheDocument()
    expect(screen.getByText('Options appear as they finish, usually within a minute.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back to editing' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Use this one' }))
    expect(useVisualizerStore.getState().mode).toBe('result')
  })

  it('offers Back to editing when every option failed', async () => {
    useVisualizerStore.setState({
      mode: 'generate',
      options: [1, 2, 3].map(() => ({ status: 'failed' as const, message: BUSY })),
    })
    render(<OptionsGrid />)
    await userEvent.click(screen.getByRole('button', { name: 'Back to editing' }))
    expect(useVisualizerStore.getState().mode).toBe('edit')
  })
})
