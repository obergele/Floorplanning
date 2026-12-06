import { useTranslation } from 'react-i18next'
import { useEditor } from '../store/editorStore'

/**
 * Confirms a save to a file. Saving again writes to the same file without asking where, so
 * without this the Save button would seem to do nothing.
 */
export function SavedDialog({ name, downloaded }: { name: string; downloaded: boolean }) {
  const { t } = useTranslation()
  const close = () => useEditor.getState().setDialog(null)
  return (
    <div className="dialog-backdrop" role="presentation">
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="saved-title"
        aria-describedby="saved-text"
        onSubmit={(e) => {
          e.preventDefault()
          close()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close()
        }}
      >
        <h2 id="saved-title">{t('savedFile.title')}</h2>
        <p id="saved-text">
          {t(downloaded ? 'savedFile.downloaded' : 'savedFile.toFile', { name })}
        </p>
        <div className="dialog-actions">
          <button type="submit" className="primary" autoFocus>
            {t('savedFile.ok')}
          </button>
        </div>
      </form>
    </div>
  )
}
