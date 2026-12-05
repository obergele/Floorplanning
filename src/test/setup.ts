import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import i18n from '../i18n'

await i18n.changeLanguage('en')
