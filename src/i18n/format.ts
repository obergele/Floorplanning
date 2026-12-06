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

/** Areas are computed in mm² and shown in m² with exactly one decimal: "84,5 m²" / "84.5 m²". */
export function formatArea(mm2: number, language: Language): string {
  const m2 = new Intl.NumberFormat(LOCALES[language], {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(mm2 / 1_000_000)
  return `${m2} m²`
}
