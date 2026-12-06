import { describe, expect, it } from 'vitest'
import { en } from './en'
import { fi } from './fi'
import { formatArea, formatLength, formatNumber, formatScale } from './format'
import i18n from './index'
import { detectLanguage } from './language'

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : keys(v as object, `${prefix}${k}.`),
  )
}

describe('translations', () => {
  it('has exactly the same keys in Finnish and English', () => {
    expect(keys(fi).sort()).toEqual(keys(en).sort())
  })

  it('has no empty texts', () => {
    const empty = (obj: object): boolean =>
      Object.values(obj).some((v) => (typeof v === 'string' ? v.trim() === '' : empty(v as object)))
    expect(empty(en)).toBe(false)
    expect(empty(fi)).toBe(false)
  })

  it('fills in the placeholders and plurals of the plan texts', () => {
    const tEn = i18n.getFixedT('en')
    const tFi = i18n.getFixedT('fi')
    expect(tEn('variants.defaultName', { letter: 'B' })).toBe('Plan B')
    expect(tEn('units.defaultName', { letter: 'A' })).toBe('Apartment A')
    expect(tEn('rooms.defaultName', { n: 2 })).toBe('Room 2')
    expect(tEn('props.roomCount', { count: 1 })).toBe('1 room')
    expect(tEn('props.roomCount', { count: 3 })).toBe('3 rooms')
    expect(tEn('props.rooms', { count: 2 })).toBe('2 rooms selected')
    expect(tEn('props.colorN', { n: 2 })).toBe('Colour 2')
    expect(tFi('props.roomCount', { count: 1 })).toBe('1 huone')
    expect(tFi('props.roomCount', { count: 3 })).toBe('3 huonetta')
    expect(tFi('newVariant.copyOf', { name: 'Nykytila' })).toBe('Kopio suunnitelmasta ”Nykytila”')
    expect(tFi('props.colorN', { n: 2 })).toBe('Väri 2')
  })

  it('has the refit message for a room that is no longer enclosed', () => {
    expect(en.messages.refitNotEnclosed).toBe(
      "This room is no longer enclosed by walls, so it can't be refitted.",
    )
    expect(fi.messages.refitNotEnclosed).toBe(
      'Huone ei ole enää seinien rajaama, joten sitä ei voi sovittaa seiniin.',
    )
  })
})

describe('detectLanguage', () => {
  it('prefers a stored choice, then the browser languages', () => {
    expect(detectLanguage('en', ['fi-FI'])).toBe('en')
    expect(detectLanguage(null, ['sv-FI', 'fi-FI'])).toBe('fi')
    expect(detectLanguage(null, ['de-DE'])).toBe('en')
    expect(detectLanguage('xx', [])).toBe('en')
  })

  it('uses Finnish only if the browser prefers it to English', () => {
    expect(detectLanguage(null, ['en-US', 'fi-FI'])).toBe('en')
    expect(detectLanguage(null, ['FI', 'en'])).toBe('fi')
    expect(detectLanguage(null, ['de-DE', 'en-GB', 'fi'])).toBe('en')
  })
})

describe('formatting', () => {
  it('formats lengths for each language', () => {
    expect(formatLength(12450, 'fi')).toMatch(/^12\s450 mm$/)
    expect(formatLength(12450, 'en')).toBe('12,450 mm')
    expect(formatLength(999.6, 'en')).toBe('1,000 mm')
  })

  it('formats decimals with the local separator', () => {
    expect(formatNumber(84.5, 'fi', 1)).toBe('84,5')
    expect(formatNumber(84.5, 'en', 1)).toBe('84.5')
  })

  it('formats scales', () => {
    expect(formatScale(100, 'en')).toBe('1:100')
  })

  it('formats areas in square metres with exactly one decimal', () => {
    expect(formatArea(84_500_000, 'fi')).toBe('84,5 m²')
    expect(formatArea(84_500_000, 'en')).toBe('84.5 m²')
    expect(formatArea(20_000_000, 'en')).toBe('20.0 m²')
    expect(formatArea(20_000_000, 'fi')).toBe('20,0 m²')
    expect(formatArea(0, 'en')).toBe('0.0 m²')
  })

  it('formats areas the same on every call, also after switching language', () => {
    const first = formatArea(84_500_000, 'en')
    expect(formatArea(84_500_000, 'en')).toBe(first)
    expect(formatArea(84_500_000, 'fi')).toBe('84,5 m²')
    expect(formatArea(84_500_000, 'en')).toBe('84.5 m²')
    expect(formatArea(84_500_000, 'fi')).toBe('84,5 m²')
  })

  it('rounds areas to one decimal and groups thousands', () => {
    expect(formatArea(12_345_678, 'en')).toBe('12.3 m²')
    expect(formatArea(12_960_000, 'en')).toBe('13.0 m²')
    expect(formatArea(1_234_500_000, 'en')).toBe('1,234.5 m²')
    expect(formatArea(1_234_500_000, 'fi')).toMatch(/^1\s234,5 m²$/)
  })
})
