import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './en'
import { fi } from './fi'
import { detectLanguage, type Language } from './language'

const STORAGE_KEY = 'floorplanning.language'

function storedLanguage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fi: { translation: fi } },
  lng: detectLanguage(storedLanguage(), navigator.languages ?? []),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  initAsync: false,
})

document.documentElement.lang = i18n.language
i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language
})

export function setLanguage(language: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, language)
  } catch {
    // Storage can be unavailable (private windows); the choice then lasts for this session.
  }
  void i18n.changeLanguage(language)
}

export default i18n
