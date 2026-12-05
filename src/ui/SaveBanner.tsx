import { useTranslation } from 'react-i18next'
import { useEditor } from '../store/editorStore'
import { saveProjectFile } from './projectActions'

/** Shown while autosave is failing, so the user knows to save a file instead (spec §11). */
export function SaveBanner() {
  const { t } = useTranslation()
  const failed = useEditor((s) => s.saveStatus === 'error')
  if (!failed) return null
  return (
    <div className="save-banner" role="alert">
      <span>{t('save.failed')}</span>
      <button
        onClick={() => {
          saveProjectFile(null).catch(() =>
            useEditor.getState().showMessage({ key: 'errors.saveFailed', tone: 'error' }),
          )
        }}
      >
        {t('save.download')}
      </button>
    </div>
  )
}
