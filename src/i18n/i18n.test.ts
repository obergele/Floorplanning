import { describe, expect, it } from 'vitest'
import { en } from './en'
import { fi } from './fi'
import { formatLength, formatNumber, formatScale } from './format'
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
})
