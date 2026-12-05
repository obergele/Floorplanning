export type Language = 'fi' | 'en'

export function detectLanguage(
  stored: string | null,
  browserLanguages: readonly string[],
): Language {
  if (stored === 'fi' || stored === 'en') return stored
  return browserLanguages.some((l) => l.toLowerCase().startsWith('fi')) ? 'fi' : 'en'
}
