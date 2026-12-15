import {describe, expect, it} from 'vitest'

import {checkColors, COLOR_IDEAS, contrastRatio, customTheme, MIN_TEXT_CONTRAST} from './storyColors'

describe('story colours', () => {
  it('measures contrast like WCAG', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5)
  })

  it('offers only readable colour ideas', () => {
    for (const idea of COLOR_IDEAS) expect(checkColors(idea.colors), idea.label).toMatchObject({textOk: true, accentOk: true})
  })

  it('never renders unreadable text, even for colours saved outside the editor', () => {
    const theme = customTheme({background: '#ffffff', text: '#eeeeee', accent: '#f0f0f0'})
    expect(contrastRatio(theme.text, theme.background)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    expect(theme.accent).toBe(theme.text)
    expect(theme.light).toBe(true)
    expect(customTheme({background: '#111111', text: '#f5f5f4', accent: '#facc15'}).light).toBe(false)
  })

  it('keeps the softened text shade readable', () => {
    for (const idea of COLOR_IDEAS) {
      const theme = customTheme(idea.colors)
      expect(contrastRatio(theme.muted, theme.background), idea.label).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    }
  })
})
