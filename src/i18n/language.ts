export type Language = 'fi' | 'en'

/** A stored choice wins; otherwise Finnish or English, whichever the browser lists first. */
export function detectLanguage(
  stored: string | null,
  browserLanguages: readonly string[],
): Language {
  if (stored === 'fi' || stored === 'en') return stored
  for (const tag of browserLanguages) {
    const primary = tag.toLowerCase().split('-')[0]
    if (primary === 'fi' || primary === 'en') return primary
  }
  return 'en'
}
