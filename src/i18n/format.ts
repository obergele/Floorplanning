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

/**
 * One area formatter per language, made on first use. Every pan and zoom formats each room's,
 * apartment's, and panel row's area again, and making a formatter costs far more than using one.
 */
const areaFormats = new Map<Language, Intl.NumberFormat>()

/** Areas are computed in mm² and shown in m² with exactly one decimal: "84,5 m²" / "84.5 m²". */
export function formatArea(mm2: number, language: Language): string {
  let format = areaFormats.get(language)
  if (!format) {
    format = new Intl.NumberFormat(LOCALES[language], {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })
    areaFormats.set(language, format)
  }
  return `${format.format(mm2 / 1_000_000)} m²`
}

/** A length in metres with at most one decimal, for scale bars: "5 m", "0,5 m". */
export const formatMetres = (mm: number, language: Language): string =>
  `${formatNumber(mm / 1000, language, 1)} m`

/** A date without the time, for the title block of an exported plan. */
export const formatDay = (iso: string, language: Language): string =>
  new Intl.DateTimeFormat(LOCALES[language], { dateStyle: 'long' }).format(new Date(iso))
