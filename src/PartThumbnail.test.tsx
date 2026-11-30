import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PartThumbnail } from './PartThumbnail'

describe('PartThumbnail', () => {
  it('uses a placeholder when no image is available', () => {
    const { container } = render(<PartThumbnail imageUrl={null} partNumber="3001" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(container.querySelector('.part-thumbnail-placeholder')).toBeInTheDocument()
  })

  it('replaces a broken image with a placeholder', () => {
    const { container } = render(<PartThumbnail imageUrl="https://example.com/image.jpg" partNumber="3001" />)
    const button = screen.getByRole('button', { name: 'Preview part 3001' })
    fireEvent.error(button.querySelector('img')!)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(container.querySelector('.part-thumbnail-placeholder')).toBeInTheDocument()
  })
})
