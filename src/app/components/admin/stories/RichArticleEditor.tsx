import {createContext, useContext, useEffect, useMemo, useRef, useState} from 'react'
import {EditorContent, Extension, Node, NodeViewWrapper, ReactNodeViewRenderer, useEditor, useEditorState, type Editor, type NodeViewProps} from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {Placeholder} from '@tiptap/extensions'
import {Bold, Heading2, ImagePlus, Italic, Link2, List, Quote, Redo2, Undo2} from 'lucide-react'

import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {apiUrl} from '@/lib/api'
import {staffStoryMediaPath, type AdminStoryMedia} from '@/lib/storiesAdminApi'
import type {StoryBlock} from '@/lib/storiesApi'
import {blocksToDoc, docToBlocks, IMAGE_NODE, normalizeLink} from '@/lib/storyRichText'

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** Inline photos the node views can show, by media id. */
const InlineMediaContext = createContext<Map<string, AdminStoryMedia>>(new Map())

function StoryImageView({node, selected}: NodeViewProps) {
  const media = useContext(InlineMediaContext).get(String(node.attrs.mediaId ?? ''))
  return <NodeViewWrapper as="figure" data-drag-handle contentEditable={false} className={`my-4 rounded-md p-1 ${selected ? 'ring-2 ring-emerald-400' : ''}`}>
    {media ? <img src={apiUrl(staffStoryMediaPath(media.id))} alt={media.alt_text ?? ''} className="max-h-80 w-full rounded object-cover" draggable={false} />
      : <p className="rounded border border-dashed border-amber-300/40 p-3 text-sm text-amber-300">This photo is missing. Select it and press Delete, or upload it again.</p>}
    <figcaption className="mt-1 text-xs text-zinc-500">{media?.alt_text ? `Alt text: ${media.alt_text}` : 'Add alt text and a caption under Photos & look.'} Drag to move.</figcaption>
  </NodeViewWrapper>
}

/** A photo uploaded to the story, placed between paragraphs. Only our own markup parses as one, so pasted web images never become unverified photos. */
const StoryImage = Node.create({
  name: IMAGE_NODE,
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {mediaId: {default: null, parseHTML: (element) => element.getAttribute('data-story-media'), renderHTML: (attrs) => ({'data-story-media': attrs.mediaId})}}
  },
  parseHTML() { return [{tag: 'figure[data-story-media]'}] },
  renderHTML({HTMLAttributes}) { return ['figure', HTMLAttributes] },
  addNodeView() { return ReactNodeViewRenderer(StoryImageView) },
})

/**
 * Stored text can hold bold, italic or a link on a piece of text, not a mix, so the shortcuts and
 * toolbar keep them exclusive and what the editor shows is what gets saved.
 */
const ExclusiveMarks = Extension.create({
  name: 'exclusiveMarks',
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      'Mod-b': () => toggleBold(this.editor),
      'Mod-i': () => toggleItalic(this.editor),
    }
  },
})

function toggleBold(editor: Editor) {
  return editor.isActive('bold') ? editor.chain().focus().unsetBold().run() : editor.chain().focus().unsetItalic().unsetLink().setBold().run()
}

function toggleItalic(editor: Editor) {
  return editor.isActive('italic') ? editor.chain().focus().unsetItalic().run() : editor.chain().focus().unsetBold().unsetLink().setItalic().run()
}

function imageFiles(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).filter((file) => IMAGE_TYPES.includes(file.type))
}

/**
 * The whole article in one writing area: type or paste the story, format with the toolbar, and
 * drop photos where they belong (or use the Photo button). It saves the same blocks the
 * renderer and API already use.
 */
export function RichArticleEditor({blocks, onChange, inlineImages, onUploadInline, uploading}: {
  blocks: StoryBlock[]
  onChange: (blocks: StoryBlock[]) => void
  inlineImages: AdminStoryMedia[]
  onUploadInline: (file: File) => Promise<string | null>
  uploading: boolean
}) {
  // The editor owns the text while it is open; the draft is only told about real changes.
  const initial = useRef({blocks, normalized: JSON.stringify(docToBlocks(blocksToDoc(blocks)))})
  const lastSent = useRef(initial.current.normalized)
  const onChangeRef = useRef(onChange)
  const uploadRef = useRef(onUploadInline)
  useEffect(() => { onChangeRef.current = onChange; uploadRef.current = onUploadInline })
  const [linkEditing, setLinkEditing] = useState(false)
  const [linkValue, setLinkValue] = useState('')
  const [linkError, setLinkError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const editorRef = useRef<Editor | null>(null)

  /** Uploads photos one by one and puts each after the paragraph at `at` (the drop point or the cursor). */
  const insertPhotos = async (files: File[], at?: number) => {
    let position = at
    for (const file of files) {
      const mediaId = await uploadRef.current(file)
      const editor = editorRef.current
      if (!mediaId || !editor || editor.isDestroyed) continue
      const doc = editor.state.doc
      const $pos = doc.resolve(Math.min(position ?? editor.state.selection.to, doc.content.size))
      const insertAt = $pos.depth > 0 ? $pos.after(1) : $pos.pos
      editor.chain().insertContentAt(insertAt, {type: IMAGE_NODE, attrs: {mediaId}}).run()
      position = insertAt + 1
    }
  }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {levels: [2]},
        code: false,
        codeBlock: false,
        horizontalRule: false,
        orderedList: false,
        strike: false,
        underline: false,
        link: {openOnClick: false, autolink: true, defaultProtocol: 'https', isAllowedUri: (url) => Boolean(normalizeLink(url))},
      }),
      Placeholder.configure({placeholder: 'Write or paste your article here. Drop photos where you want them.'}),
      StoryImage,
      ExclusiveMarks,
    ],
    content: blocksToDoc(blocks),
    editorProps: {
      attributes: {class: 'story-editor-body min-h-[28rem] px-5 py-4 focus:outline-none', 'aria-label': 'Article', role: 'textbox', 'aria-multiline': 'true'},
      handleDrop: (view, event, _slice, moved) => {
        const files = imageFiles(event.dataTransfer?.files)
        if (moved || files.length === 0) return false
        event.preventDefault()
        setDragging(false)
        const at = view.posAtCoords({left: event.clientX, top: event.clientY})?.pos
        void insertPhotos(files, at)
        return true
      },
      handlePaste: (_view, event) => {
        const files = imageFiles(event.clipboardData?.files)
        if (files.length === 0) return false
        event.preventDefault()
        void insertPhotos(files)
        return true
      },
    },
    onUpdate: ({editor: current}) => {
      const next = docToBlocks(current.getJSON())
      const serialized = JSON.stringify(next)
      if (serialized === lastSent.current) return
      lastSent.current = serialized
      // Back to how it opened: hand back the original blocks so the draft is no longer "unsaved".
      onChangeRef.current(serialized === initial.current.normalized ? initial.current.blocks : next)
    },
  })
  useEffect(() => { editorRef.current = editor }, [editor])

  const active = useEditorState({
    editor,
    selector: ({editor: current}) => current ? {
      bold: current.isActive('bold'), italic: current.isActive('italic'), link: current.isActive('link'),
      heading: current.isActive('heading'), list: current.isActive('bulletList'), quote: current.isActive('blockquote'),
      canUndo: current.can().undo(), canRedo: current.can().redo(),
    } : null,
  })
  const mediaById = useMemo(() => new Map(inlineImages.map((media) => [media.id, media])), [inlineImages])

  if (!editor || !active) return null

  const openLink = () => {
    setLinkValue(String(editor.getAttributes('link').href ?? ''))
    setLinkError(null)
    setLinkEditing(true)
  }
  const applyLink = () => {
    if (!linkValue.trim()) { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setLinkEditing(false); return }
    const href = normalizeLink(linkValue)
    if (!href) { setLinkError('Links must be web addresses (https://…).'); return }
    if (editor.state.selection.empty && !editor.isActive('link')) { setLinkError('Select the words to link first.'); return }
    editor.chain().focus().extendMarkRange('link').unsetBold().unsetItalic().setLink({href}).run()
    setLinkEditing(false)
  }

  const tool = (label: string, Icon: typeof Bold, pressed: boolean, run: () => void, disabled = false) =>
    <Button key={label} type="button" size="icon" variant="ghost" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled}
      className={`h-9 w-9 ${pressed ? 'bg-emerald-400/15 text-emerald-300' : 'text-zinc-300'}`} onMouseDown={(event) => event.preventDefault()} onClick={run}><Icon className="h-4 w-4" /></Button>

  return <div className={`story-editor rounded-md border bg-white/[0.02] ${dragging ? 'border-emerald-400' : 'border-white/10'}`}
    onDragEnter={(event) => { if (event.dataTransfer.types.includes('Files')) setDragging(true) }}
    onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as globalThis.Node | null)) setDragging(false) }}
    onDrop={() => setDragging(false)}>
    <div role="toolbar" aria-label="Formatting" className="sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded-t-md border-b border-white/10 bg-[#0f0f12] px-2 py-1.5">
      {tool('Bold', Bold, active.bold, () => toggleBold(editor))}
      {tool('Italic', Italic, active.italic, () => toggleItalic(editor))}
      {tool('Link', Link2, active.link, openLink)}
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/10" />
      {tool('Subheading', Heading2, active.heading, () => editor.chain().focus().toggleHeading({level: 2}).run())}
      {tool('Bulleted list', List, active.list, () => editor.chain().focus().toggleBulletList().run())}
      {tool('Quote', Quote, active.quote, () => editor.chain().focus().toggleBlockquote().run())}
      <Button asChild size="sm" variant="ghost" className="h-9 gap-1.5 text-zinc-300"><label className="cursor-pointer"><ImagePlus className="h-4 w-4" />{uploading ? 'Uploading…' : 'Photo'}
        <input className="sr-only" type="file" multiple accept={IMAGE_TYPES.join(',')} disabled={uploading} onChange={(event) => {
          const files = imageFiles(event.target.files)
          event.target.value = ''
          if (files.length) void insertPhotos(files)
        }} /></label></Button>
      <span className="ml-auto flex">
        {tool('Undo', Undo2, false, () => editor.chain().focus().undo().run(), !active.canUndo)}
        {tool('Redo', Redo2, false, () => editor.chain().focus().redo().run(), !active.canRedo)}
      </span>
    </div>
    {linkEditing && <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2">
      <Input autoFocus aria-label="Link address" placeholder="https://example.com" value={linkValue} className="h-8 max-w-md flex-1"
        onChange={(event) => setLinkValue(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); applyLink() } if (event.key === 'Escape') setLinkEditing(false) }} />
      <Button type="button" size="sm" onClick={applyLink}>Apply</Button>
      {active.link && <Button type="button" size="sm" variant="ghost" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setLinkEditing(false) }}>Remove link</Button>}
      <Button type="button" size="sm" variant="ghost" onClick={() => setLinkEditing(false)}>Cancel</Button>
      {linkError && <p role="alert" className="w-full text-xs text-red-300">{linkError}</p>}
    </div>}
    <InlineMediaContext.Provider value={mediaById}><EditorContent editor={editor} /></InlineMediaContext.Provider>
    <p aria-live="polite" className="border-t border-white/10 px-4 py-2 text-xs text-zinc-500">{uploading ? 'Uploading photo…' : 'Drop or paste photos into the article (JPEG, PNG or WebP, at least 800 x 600). A short line in ALL CAPS shows as a subheading.'}</p>
  </div>
}
