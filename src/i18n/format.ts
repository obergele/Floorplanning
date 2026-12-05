import type { Language } from './language'

const LOCALES: Record<Language, string> = { fi: 'fi-FI', en: 'en-US' }

export function formatNumber(value: number, language: Language, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat(LOCALES[language], { maximumFractionDigits }).format(value)
}

export const formatLength = (mm: number, language: Language): string =>
  `${formatNumber(Math.round(mm), language)} mm`

export const formatScale = (denominator: number, language: Language): string =>
  `1:${formatNumber(denominator, language)}`

export const formatDate = (iso: string, language: Language): string =>
  new Intl.DateTimeFormat(LOCALES[language], { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  )
