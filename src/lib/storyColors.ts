import type {StoryColors} from './storiesApi'

/**
 * Custom story colours. The same contrast rule as the API (api/src/editorial/colors.ts): body text
 * needs 4.5:1 against the background and the accent 3:1, so custom colours stay readable.
 */

export const HEX_COLOR = /^#[0-9a-f]{6}$/i
export const MIN_TEXT_CONTRAST = 4.5
export const MIN_ACCENT_CONTRAST = 3

function channel(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Near-black or near-white, whichever reads better on `background`. */
export function readableOn(background: string): string {
  return contrastRatio('#fafafa', background) >= contrastRatio('#0a0a0b', background) ? '#fafafa' : '#0a0a0b'
}

function mix(a: string, b: string, weightOfA: number): string {
  const [ra, ga, ba] = rgb(a)
  const [rb, gb, bb] = rgb(b)
  const part = (x: number, y: number) => Math.round(x * weightOfA + y * (1 - weightOfA)).toString(16).padStart(2, '0')
  return `#${part(ra, rb)}${part(ga, gb)}${part(ba, bb)}`
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = rgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export type ColorCheck = {text: number; accent: number; textOk: boolean; accentOk: boolean}

export function checkColors(colors: StoryColors): ColorCheck {
  const text = contrastRatio(colors.text, colors.background)
  const accent = contrastRatio(colors.accent, colors.background)
  return {text, accent, textOk: text >= MIN_TEXT_CONTRAST, accentOk: accent >= MIN_ACCENT_CONTRAST}
}

export function validColors(colors: StoryColors | undefined | null): colors is StoryColors {
  return Boolean(colors && HEX_COLOR.test(colors.background) && HEX_COLOR.test(colors.text) && HEX_COLOR.test(colors.accent))
}

/**
 * Every colour the article uses, derived from the three chosen ones. A text or accent colour that
 * fails the contrast rule (only possible for data saved outside the editor) falls back to a
 * readable one rather than showing unreadable text.
 */
export function customTheme(colors: StoryColors) {
  const check = checkColors(colors)
  const text = check.textOk ? colors.text : readableOn(colors.background)
  const accent = check.accentOk ? colors.accent : text
  const softened = mix(text, colors.background, 0.72)
  return {
    background: colors.background,
    text,
    muted: contrastRatio(softened, colors.background) >= MIN_TEXT_CONTRAST ? softened : text,
    accent,
    onAccent: readableOn(accent),
    rule: rgba(text, 0.15),
    surface: rgba(text, 0.05),
    light: luminance(colors.background) > 0.4,
  }
}

/** Starting points for custom colours, all passing the contrast rule. */
export const COLOR_IDEAS: Array<{label: string; colors: StoryColors}> = [
  {label: 'Newsprint', colors: {background: '#f5f1e8', text: '#1c1917', accent: '#b91c1c'}},
  {label: 'Ink & gold', colors: {background: '#111111', text: '#f5f5f4', accent: '#facc15'}},
  {label: 'Deep red', colors: {background: '#2a0a0a', text: '#fef2f2', accent: '#fca5a5'}},
  {label: 'Navy', colors: {background: '#0b1d3a', text: '#f1f5f9', accent: '#fbbf24'}},
  {label: 'Forest', colors: {background: '#0f2417', text: '#ecfdf5', accent: '#86efac'}},
  {label: 'Slate', colors: {background: '#e2e8f0', text: '#0f172a', accent: '#1d4ed8'}},
]
