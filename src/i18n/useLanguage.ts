import { useTranslation } from 'react-i18next'
import type { Language } from './language'

export function useLanguage(): Language {
  const { i18n } = useTranslation()
  return i18n.language === 'fi' ? 'fi' : 'en'
}
