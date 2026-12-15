import {describe, expect, it} from 'vitest'

import type {StoryBlock} from './storiesApi'
import {blocksToDoc, docToBlocks, IMAGE_NODE, serializeInline} from './storyRichText'

/** What the renderer shows for a list of blocks: paragraph blocks render one <p> per non-empty, trimmed line. */
function rendered(blocks: StoryBlock[]): unknown[] {
  return blocks.flatMap((block): unknown[] => {
    if (block.type === 'paragraph') return block.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => ({p: line}))
    if (block.type === 'heading') return block.text.trim() ? [{h: block.text}] : []
    if (block.type === 'list') { const items = block.items.filter((item) => item.trim()); return items.length ? [{list: items}] : [] }
    if (block.type === 'quote') return block.text.trim() ? [{quote: block.text, by: block.attribution ?? null}] : []
    return [{image: block.mediaId}]
  })
}

describe('story rich text conversion', () => {
  it('keeps a pasted article (multi-line paragraph blocks, as stored in production) rendering the same', () => {
    const blocks: StoryBlock[] = [
      {type: 'paragraph', text: 'First line with **bold** and *italic*.\n\nSNAP DOGG: THE PROBLEM GOES DEEPER\nA [link](https://example.com/a) here.  \n'},
      {type: 'paragraph', text: '  Second block line one\nline two'},
    ]
    const roundTrip = docToBlocks(blocksToDoc(blocks))
    expect(rendered(roundTrip)).toEqual(rendered(blocks))
    // Consecutive paragraphs are stored together again, so the block count does not grow.
    expect(roundTrip).toEqual([{type: 'paragraph', text: 'First line with **bold** and *italic*.\nSNAP DOGG: THE PROBLEM GOES DEEPER\nA [link](https://example.com/a) here.\nSecond block line one\nline two'}])
    expect(docToBlocks(blocksToDoc(roundTrip))).toEqual(roundTrip)
  })

  it('round-trips headings, lists, quotes with attribution and photos in order', () => {
    const blocks: StoryBlock[] = [
      {type: 'paragraph', text: 'Intro'},
      {type: 'heading', text: 'Why it matters'},
      {type: 'list', items: ['One **big** point', '', 'Two']},
      {type: 'quote', text: 'Music is the message.', attribution: 'John Blaze'},
      {type: 'image', mediaId: 'media-1'},
      {type: 'paragraph', text: 'Outro'},
    ]
    const roundTrip = docToBlocks(blocksToDoc(blocks))
    expect(roundTrip).toEqual([
      {type: 'paragraph', text: 'Intro'},
      {type: 'heading', text: 'Why it matters'},
      {type: 'list', items: ['One **big** point', 'Two']},
      {type: 'quote', text: 'Music is the message.', attribution: 'John Blaze'},
      {type: 'image', mediaId: 'media-1'},
      {type: 'paragraph', text: 'Outro'},
    ])
  })

  it('starts an empty article with one empty paragraph and saves it as no blocks', () => {
    const doc = blocksToDoc([])
    expect(doc).toEqual({type: 'doc', content: [{type: 'paragraph'}]})
    expect(docToBlocks(doc)).toEqual([])
  })

  it('splits paragraphs into blocks that stay within the 5000-character limit', () => {
    const line = 'x'.repeat(2000)
    const blocks = docToBlocks({type: 'doc', content: [1, 2, 3, 4].map(() => ({type: 'paragraph', content: [{type: 'text', text: line}]}))})
    expect(blocks).toHaveLength(2)
    for (const block of blocks) expect(block.type === 'paragraph' && block.text.length).toBeLessThanOrEqual(5000)
  })

  it('writes editor formatting in the stored syntax and drops what it cannot express safely', () => {
    expect(serializeInline([
      {type: 'text', text: 'Plain '},
      {type: 'text', text: 'bold', marks: [{type: 'bold'}]},
      {type: 'text', text: ' and '},
      {type: 'text', text: 'slanted', marks: [{type: 'italic'}]},
      {type: 'text', text: ' '},
      {type: 'text', text: 'site', marks: [{type: 'link', attrs: {href: 'https://mejay.us/x'}}]},
      {type: 'text', text: ' bad', marks: [{type: 'link', attrs: {href: 'javascript:alert(1)'}}]},
    ])).toBe('Plain **bold** and *slanted* [site](https://mejay.us/x) bad')
  })

  it('turns a typed "— Name" last line of a quote into its attribution, and keeps photos without ids out', () => {
    expect(docToBlocks({type: 'doc', content: [
      {type: 'blockquote', content: [{type: 'paragraph', content: [{type: 'text', text: 'Say it loud'}]}, {type: 'paragraph', content: [{type: 'text', text: '— Someone'}]}]},
      {type: IMAGE_NODE, attrs: {mediaId: null}},
    ]})).toEqual([{type: 'quote', text: 'Say it loud', attribution: 'Someone'}])
  })

  it('keeps nested list items after their parent, and splits lists longer than 30 items', () => {
    const item = (text: string, nested?: string[]) => ({type: 'listItem', content: [
      {type: 'paragraph', content: [{type: 'text', text}]},
      ...(nested ? [{type: 'bulletList', content: nested.map((value) => item(value))}] : []),
    ]})
    expect(docToBlocks({type: 'doc', content: [{type: 'bulletList', content: [item('a', ['a1', 'a2']), item('b')]}]}))
      .toEqual([{type: 'list', items: ['a', 'a1', 'a2', 'b']}])
    const long = docToBlocks({type: 'doc', content: [{type: 'bulletList', content: Array.from({length: 31}, (_, at) => item(`i${at}`))}]})
    expect(long.map((block) => block.type === 'list' && block.items.length)).toEqual([30, 1])
  })
})
