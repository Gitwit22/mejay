import {render, screen} from '@testing-library/react'
import {describe, expect, it, vi} from 'vitest'

import type {AdminStoryMedia} from '@/lib/storiesAdminApi'
import {RichArticleEditor} from './RichArticleEditor'

const photo = {id: 'm1', role: 'inline', alt_text: 'Crowd at the show'} as AdminStoryMedia

describe('RichArticleEditor', () => {
  it('opens a saved draft in one writing area without marking it changed', async () => {
    const onChange = vi.fn()
    render(<RichArticleEditor blocks={[
      {type: 'paragraph', text: 'Opening line with **bold**.\n\nWHAT HAPPENS NEXT\nClosing line with a [link](https://example.com/).'},
      {type: 'image', mediaId: 'm1'},
      {type: 'image', mediaId: 'gone'},
    ]} onChange={onChange} inlineImages={[photo]} onUploadInline={vi.fn()} uploading={false} />)

    const article = screen.getByRole('textbox', {name: 'Article'})
    expect(article.querySelectorAll('p')).toHaveLength(3)
    expect(screen.getByText('bold').tagName).toBe('STRONG')
    expect(screen.getByText('link').closest('a')).toHaveAttribute('href', 'https://example.com/')
    expect(await screen.findByAltText('Crowd at the show')).toBeInTheDocument()
    expect(screen.getByText(/This photo is missing/)).toBeInTheDocument()
    expect(screen.getByRole('toolbar', {name: 'Formatting'})).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })
})
