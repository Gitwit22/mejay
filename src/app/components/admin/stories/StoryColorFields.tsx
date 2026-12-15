import {useEffect, useState} from 'react'
import {AlertTriangle, Check} from 'lucide-react'

import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import type {StoryColors} from '@/lib/storiesApi'
import {checkColors, COLOR_IDEAS, customTheme, HEX_COLOR, MIN_ACCENT_CONTRAST, MIN_TEXT_CONTRAST, readableOn} from '@/lib/storyColors'

const FIELDS: Array<{key: keyof StoryColors; label: string; hint: string}> = [
  {key: 'background', label: 'Background', hint: 'The page behind the article.'},
  {key: 'text', label: 'Text', hint: 'Headline and article text.'},
  {key: 'accent', label: 'Accent', hint: 'Links, labels and buttons.'},
]

/** Pick any background, text and accent colour; the contrast check says when text would be hard to read. */
export function StoryColorFields({colors, onChange}: {colors: StoryColors; onChange: (colors: StoryColors) => void}) {
  const check = checkColors(colors)
  const theme = customTheme(colors)
  return <div className="space-y-4">
    <div>
      <p className="mb-2 text-xs text-zinc-400">Start from an idea, then adjust any colour.</p>
      <div className="flex flex-wrap gap-2">{COLOR_IDEAS.map((idea) => <button key={idea.label} type="button" onClick={() => onChange(idea.colors)}
        className="flex items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-xs hover:border-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
        <span aria-hidden="true" className="flex h-4 w-7 overflow-hidden rounded-full ring-1 ring-white/20"><span className="flex-1" style={{background: idea.colors.background}} /><span className="flex-1" style={{background: idea.colors.text}} /><span className="flex-1" style={{background: idea.colors.accent}} /></span>
        {idea.label}
      </button>)}</div>
    </div>
    <div className="grid gap-4 sm:grid-cols-3">{FIELDS.map((field) => <ColorField key={field.key} id={`story-color-${field.key}`} label={field.label} hint={field.hint}
      value={colors[field.key]} onChange={(value) => onChange({...colors, [field.key]: value})} />)}</div>
    {/* The sample shows the colours exactly as picked, so an unreadable choice looks unreadable here. */}
    <div className="rounded-md p-4" style={{background: colors.background, color: colors.text}} aria-label="Colour sample">
      <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{color: colors.accent}}>Commentary</p>
      <p className="mt-1 font-serif text-2xl font-black">Your headline reads like this</p>
      <p className="mt-1 font-serif text-sm" style={{color: check.textOk ? theme.muted : colors.text}}>The teaser and byline use a softer shade of your text colour.</p>
      <p className="mt-2 font-serif">Article text with <span className="underline" style={{color: colors.accent}}>a link</span> in it.</p>
      <span className="mt-3 inline-block rounded-md px-3 py-1.5 text-sm font-bold" style={{background: colors.accent, color: readableOn(colors.accent)}}>Button</span>
    </div>
    <ul className="space-y-1 text-xs">
      <ContrastLine ok={check.textOk} label={`Text contrast ${check.text.toFixed(1)}:1 (needs ${MIN_TEXT_CONTRAST}:1)`} />
      <ContrastLine ok={check.accentOk} label={`Accent contrast ${check.accent.toFixed(1)}:1 (needs ${MIN_ACCENT_CONTRAST}:1)`} />
    </ul>
    {(!check.textOk || !check.accentOk) && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-amber-300/30 bg-amber-300/5 p-3 text-sm text-amber-200">
      <span className="flex-1">These colours are too hard to read together, so the story can't be saved with them yet.</span>
      <Button type="button" size="sm" variant="outline" onClick={() => {
        const text = check.textOk ? colors.text : readableOn(colors.background)
        onChange({...colors, text, accent: checkColors({...colors, text}).accentOk ? colors.accent : text})
      }}>Fix it for me</Button>
    </div>}
  </div>
}

function ContrastLine({ok, label}: {ok: boolean; label: string}) {
  return <li className={`flex items-center gap-1.5 ${ok ? 'text-emerald-300' : 'text-amber-300'}`}>{ok ? <Check className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}{label}</li>
}

/** A colour swatch picker plus a hex field; the hex field only commits complete #rrggbb values. */
function ColorField({id, label, hint, value, onChange}: {id: string; label: string; hint: string; value: string; onChange: (value: string) => void}) {
  const [typed, setTyped] = useState(value)
  useEffect(() => { setTyped(value) }, [value])
  return <div className="space-y-1.5">
    <Label htmlFor={`${id}-hex`}>{label}</Label>
    <div className="flex items-center gap-2">
      <input type="color" aria-label={`${label} colour picker`} value={value} onChange={(event) => onChange(event.target.value.toLowerCase())}
        className="h-9 w-12 shrink-0 cursor-pointer rounded border border-white/10 bg-transparent p-0.5" />
      <Input id={`${id}-hex`} value={typed} maxLength={7} spellCheck={false} aria-invalid={!HEX_COLOR.test(typed)} className="font-mono uppercase"
        onChange={(event) => {
          const next = event.target.value.startsWith('#') ? event.target.value : `#${event.target.value}`
          setTyped(next)
          if (HEX_COLOR.test(next)) onChange(next.toLowerCase())
        }} onBlur={() => setTyped(value)} />
    </div>
    <p className="text-xs text-zinc-500">{hint}</p>
  </div>
}
