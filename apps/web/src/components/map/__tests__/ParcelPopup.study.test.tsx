import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ParcelPopup } from '../ParcelPopup'
import type { ParcelData } from '../layers/esri-layer-manager'

const PARCEL: ParcelData = { taxKey: '3920714110', address: '777 N Milwaukee St', zoneCode: 'C9F(A)' }

describe('ParcelPopup study button', () => {
  afterEach(cleanup)

  it('has no study button without onStudy', () => {
    render(<ParcelPopup parcel={PARCEL} onClose={vi.fn()} onAskAbout={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Study this site' })).toBeNull()
  })

  it('shows the button on its own and calls onStudy with the parcel, then onClose', async () => {
    const onStudy = vi.fn()
    const onClose = vi.fn()
    render(<ParcelPopup parcel={PARCEL} onClose={onClose} onStudy={onStudy} />)
    await userEvent.click(screen.getByRole('button', { name: 'Study this site' }))
    expect(onStudy).toHaveBeenCalledWith(PARCEL)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
