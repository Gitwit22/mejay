/**
 * Colour contrast for custom story colours (WCAG 2 relative luminance). The editor and the
 * renderer use the same rule (src/lib/storyColors.ts), so a custom colour scheme can only be
 * saved when its text stays readable.
 */

export const HEX_COLOR = /^#[0-9a-f]{6}$/i
/** Body text against the page background: WCAG AA for normal text. */
export const MIN_TEXT_CONTRAST = 4.5
/** Accent (links, kicker, buttons) against the page background: WCAG AA for large text and UI parts. */
export const MIN_ACCENT_CONTRAST = 3

function channel(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
