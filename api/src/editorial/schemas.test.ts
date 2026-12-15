import {describe, expect, it} from 'vitest'

import {contentBlockSchema, safeHttpUrl, slugify, updateStorySchema} from './schemas'

const base = {expectedVersion: 1, template: 'headliner', title: 'A story', slug: 'a-story'}

describe('editorial content validation', () => {
  it('accepts only http(s) links, inline or as the source', () => {
    expect(safeHttpUrl('https://mejay.app/x')).toBe('https://mejay.app/x')
    for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'mailto:a@b.c', '/relative', 'not a url']) expect(safeHttpUrl(bad)).toBeNull()
    expect(contentBlockSchema.safeParse({type: 'paragraph', text: 'Read [this](https://example.com).'}).success).toBe(true)
    expect(contentBlockSchema.safeParse({type: 'paragraph', text: 'Click [here](javascript:alert(1))'}).success).toBe(false)
    expect(contentBlockSchema.safeParse({type: 'list', items: ['[x](data:text/html,1)']}).success).toBe(false)
    expect(updateStorySchema.safeParse({...base, sourceUrl: 'javascript:alert(1)'}).success).toBe(false)
    expect(updateStorySchema.safeParse({...base, sourceUrl: 'https://news.example/story'}).success).toBe(true)
  })

  it('refuses unknown block types, extra fields and oversized content', () => {
    expect(contentBlockSchema.safeParse({type: 'html', html: '<script>1</script>'}).success).toBe(false)
    expect(contentBlockSchema.safeParse({type: 'paragraph', text: 'x', html: '<b>'}).success).toBe(false)
    expect(contentBlockSchema.safeParse({type: 'paragraph', text: 'x'.repeat(5001)}).success).toBe(false)
    expect(updateStorySchema.safeParse({...base, content: Array.from({length: 201}, () => ({type: 'paragraph', text: 'x'}))}).success).toBe(false)
  })

  it('keeps appearance inside the allowed palette and overlay range', () => {
    expect(updateStorySchema.safeParse({...base, appearance: {palette: 'hot-pink'}}).success).toBe(false)
    expect(updateStorySchema.safeParse({...base, appearance: {overlay: 95}}).success).toBe(false)
    expect(updateStorySchema.parse(base).appearance).toEqual({palette: 'ink', overlay: 55, coverFocal: {x: 50, y: 50}})
  })

  it('accepts readable custom colours and refuses unreadable or malformed ones', () => {
    const custom = (colors: unknown) => updateStorySchema.safeParse({...base, appearance: {palette: 'custom', colors}})
    const parsed = custom({background: '#1B1B3A', text: '#F5F5F5', accent: '#FFB000'})
    expect(parsed.success && parsed.data.appearance).toEqual({palette: 'custom', overlay: 55, coverFocal: {x: 50, y: 50}, colors: {background: '#1b1b3a', text: '#f5f5f5', accent: '#ffb000'}})
    expect(custom(undefined).success).toBe(false)
    expect(custom({background: '#ffffff', text: '#eeeeee', accent: '#6d28d9'}).success).toBe(false)
    expect(custom({background: '#000000', text: '#ffffff', accent: '#111111'}).success).toBe(false)
    expect(custom({background: 'red', text: '#ffffff', accent: '#ffb000'}).success).toBe(false)
    expect(custom({background: '#000000', text: '#ffffff', accent: '#ffb000', extra: '#000000'}).success).toBe(false)
    // Kept, unchecked, while a preset is chosen, so switching back to custom restores them.
    expect(updateStorySchema.safeParse({...base, appearance: {palette: 'paper', colors: {background: '#ffffff', text: '#eeeeee', accent: '#eeeeee'}}}).success).toBe(true)
  })

  it('makes readable slugs and validates edited ones', () => {
    expect(slugify('Détroit Has Something  to Say!')).toBe('detroit-has-something-to-say')
    expect(slugify('***')).toBe('story')
    expect(updateStorySchema.safeParse({...base, slug: 'Bad Slug'}).success).toBe(false)
    expect(updateStorySchema.safeParse({...base, slug: 'double--dash'}).success).toBe(false)
  })
})
