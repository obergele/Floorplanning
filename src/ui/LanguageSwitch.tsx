import { useTranslation } from 'react-i18next'
import { setLanguage } from '../i18n'
import { useLanguage } from '../i18n/useLanguage'

export function LanguageSwitch() {
  const { t } = useTranslation()
  const language = useLanguage()
  return (
    <label className="language-switch">
      <span className="visually-hidden">{t('language.label')}</span>
      <select value={language} onChange={(e) => setLanguage(e.target.value === 'fi' ? 'fi' : 'en')}>
        <option value="fi">{t('language.fi')}</option>
        <option value="en">{t('language.en')}</option>
      </select>
    </label>
  )
}
