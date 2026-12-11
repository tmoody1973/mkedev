import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ZoningCheckCard } from '@/components/visualizer/ZoningCheckCard'

const FIXED = 'A conceptual read of this picture, not a zoning decision.'

describe('ZoningCheckCard', () => {
  it('renders nothing when there is no check and nothing in flight', () => {
    const { container } = render(<ZoningCheckCard check={null} isChecking={false} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the in-flight line while checking', () => {
    render(<ZoningCheckCard check={null} isChecking />)
    expect(screen.getByText('Reading the render against zoning…')).toBeInTheDocument()
  })

  it('shows a failing height and the fixed line', () => {
    render(
      <ZoningCheckCard
        check={{ estimatedStories: 5, heightFits: 'no', setbacksFit: 'yes', summary: 'Too tall.' }}
        isChecking={false}
      />
    )
    expect(screen.getByText('Appears not to fit')).toBeInTheDocument()
    expect(screen.getByText('Appears to fit')).toBeInTheDocument()
    expect(screen.getByText('About 5')).toBeInTheDocument()
    expect(screen.getByText('Too tall.')).toBeInTheDocument()
    expect(screen.getByText(FIXED)).toBeInTheDocument()
  })

  it("says Can't tell when stories are unknown", () => {
    render(
      <ZoningCheckCard
        check={{ estimatedStories: null, heightFits: 'unclear', setbacksFit: 'unclear', summary: 's' }}
        isChecking={false}
      />
    )
    expect(screen.getByText("Can't tell")).toBeInTheDocument()
    expect(screen.getAllByText("Can't tell from this picture")).toHaveLength(2)
  })
})
