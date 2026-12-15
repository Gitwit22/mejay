import type {JSONContent} from '@tiptap/react'

import {parseInline, safeHttpUrl} from './storyInline'
import type {StoryBlock} from './storiesApi'

/**
 * Converts between the stored article format (a list of blocks whose text uses **bold**,
 * *italic* and [text](https://link)) and the rich editor's document. Storage, validation and the
 * public renderer are unchanged: the editor is only a friendlier way to write the same blocks.
 *
 * The conversion keeps what readers see identical. A paragraph block holding several lines renders
 * one <p> per line, so the editor shows one paragraph per line, and saving joins consecutive
 * paragraphs back into blocks of up to PARAGRAPH_MAX characters (the API limit, which also keeps
 * long articles well under the 200-block cap).
 */

/** Limits enforced by the API (api/src/editorial/schemas.ts). */
const PARAGRAPH_MAX = 5000
const LIST_ITEMS_MAX = 30

export const IMAGE_NODE = 'storyImage'

const ATTRIBUTION_LINE = /^[—–-]{1,2}\s*(.+)$/

function lines(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
}

function inlineNodes(text: string): JSONContent[] {
  return parseInline(text).filter((token) => token.text).map((token) => {
    if (token.type === 'bold') return {type: 'text', text: token.text, marks: [{type: 'bold'}]}
    if (token.type === 'italic') return {type: 'text', text: token.text, marks: [{type: 'italic'}]}
    if (token.type === 'link') return {type: 'text', text: token.text, marks: [{type: 'link', attrs: {href: token.href}}]}
    return {type: 'text', text: token.text}
  })
}

function paragraph(text: string): JSONContent {
  const content = inlineNodes(text)
  return content.length ? {type: 'paragraph', content} : {type: 'paragraph'}
}

function plainParagraph(text: string): JSONContent {
  return text ? {type: 'paragraph', content: [{type: 'text', text}]} : {type: 'paragraph'}
}

export function blocksToDoc(blocks: StoryBlock[]): JSONContent {
  const content: JSONContent[] = []
  for (const block of blocks) {
    switch (block.type) {
      case 'paragraph':
        for (const line of lines(block.text)) content.push(paragraph(line))
        break
      case 'heading':
        if (block.text.trim()) content.push({type: 'heading', attrs: {level: 2}, content: [{type: 'text', text: block.text}]})
        break
      case 'list': {
        const items = block.items.filter((item) => item.trim())
        if (items.length) content.push({type: 'bulletList', content: items.map((item) => ({type: 'listItem', content: [paragraph(item)]}))})
        break
      }
      case 'quote': {
        if (!block.text.trim()) break
        const quoteLines = lines(block.text).map(plainParagraph)
        if (block.attribution?.trim()) quoteLines.push(plainParagraph(`— ${block.attribution.trim()}`))
        content.push({type: 'blockquote', content: quoteLines})
        break
      }
      case 'image':
        content.push({type: IMAGE_NODE, attrs: {mediaId: block.mediaId}})
        break
    }
  }
  return {type: 'doc', content: content.length ? content : [{type: 'paragraph'}]}
}

/** Inline content back to the stored text syntax. Formatting that syntax cannot express is written as plain text. */
export function serializeInline(nodes: JSONContent[] | undefined): string {
  let out = ''
  for (const node of nodes ?? []) {
    if (node.type === 'hardBreak') { out += '\n'; continue }
    if (node.type !== 'text' || !node.text) { out += textOf(node); continue }
    const text = node.text
    const marks = new Set((node.marks ?? []).map((mark) => mark.type))
    const link = node.marks?.find((mark) => mark.type === 'link')
    const href = link ? safeHttpUrl(String(link.attrs?.href ?? '')) : null
    if (href && text.length <= 200 && !/[\]\n]/.test(text)) out += `[${text}](${href})`
    else if (marks.has('bold') && !/[*\n]/.test(text)) out += `**${text}**`
    else if (marks.has('italic') && !/[*\n]/.test(text)) out += `*${text}*`
    else out += text
  }
  return out
}

function textOf(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? ''
  if (node.type === 'hardBreak') return '\n'
  return (node.content ?? []).map(textOf).join('')
}

function listItems(list: JSONContent): string[] {
  const items: string[] = []
  for (const item of list.content ?? []) {
    const parts: string[] = []
    const nested: string[] = []
    for (const child of item.content ?? []) {
      // A nested list has no stored equivalent: its items follow their parent in the same list.
      if (child.type === 'bulletList' || child.type === 'orderedList') nested.push(...listItems(child))
      else parts.push(child.type === 'paragraph' ? serializeInline(child.content) : textOf(child))
    }
    const text = parts.join(' ').replace(/\s*\n\s*/g, ' ').trim()
    if (text) items.push(text)
    items.push(...nested)
  }
  return items
}

export function docToBlocks(doc: JSONContent): StoryBlock[] {
  const blocks: StoryBlock[] = []
  let pending = ''
  const flush = () => {
    if (pending) blocks.push({type: 'paragraph', text: pending})
    pending = ''
  }
  const addParagraph = (text: string) => {
    const joined = lines(text).join('\n')
    if (!joined) return
    if (pending && pending.length + 1 + joined.length > PARAGRAPH_MAX) flush()
    pending = pending ? `${pending}\n${joined}` : joined
  }

  for (const node of doc.content ?? []) {
    switch (node.type) {
      case 'paragraph':
        addParagraph(serializeInline(node.content))
        break
      case 'heading': {
        const text = textOf(node).replace(/\s+/g, ' ').trim()
        if (text) { flush(); blocks.push({type: 'heading', text}) }
        break
      }
      case 'bulletList':
      case 'orderedList': {
        const items = listItems(node)
        if (!items.length) break
        flush()
        for (let at = 0; at < items.length; at += LIST_ITEMS_MAX) blocks.push({type: 'list', items: items.slice(at, at + LIST_ITEMS_MAX)})
        break
      }
      case 'blockquote': {
        const quoteLines = (node.content ?? []).flatMap((child) => lines(textOf(child)))
        let attribution: string | undefined
        const trailing = quoteLines.length > 1 ? ATTRIBUTION_LINE.exec(quoteLines[quoteLines.length - 1]) : null
        if (trailing) { attribution = trailing[1].trim(); quoteLines.pop() }
        if (!quoteLines.length) break
        flush()
        blocks.push(attribution ? {type: 'quote', text: quoteLines.join('\n'), attribution} : {type: 'quote', text: quoteLines.join('\n')})
        break
      }
      case IMAGE_NODE: {
        const mediaId = typeof node.attrs?.mediaId === 'string' ? node.attrs.mediaId : ''
        if (mediaId) { flush(); blocks.push({type: 'image', mediaId}) }
        break
      }
      default:
        addParagraph(textOf(node))
    }
  }
  flush()
  return blocks
}

/** A typed address as a safe link: https:// is added when no scheme is given; anything but http(s) is refused. */
export function normalizeLink(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? safeHttpUrl(trimmed) : safeHttpUrl(`https://${trimmed}`)
}
