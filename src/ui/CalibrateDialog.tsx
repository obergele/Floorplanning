import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { calibrateBackdrop } from '../model/backdrop'
import type { Point } from '../model/types'
import { useEditor } from '../store/editorStore'

export function CalibrateDialog({ p1, p2 }: { p1: Point; p2: Point }) {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const length = Number(value.trim())
    if (!Number.isInteger(length) || length <= 0) {
      setError(t('errors.invalidValue'))
      return
    }
    const editor = useEditor.getState()
    const applied = editor.apply((p) => calibrateBackdrop(p, p1, p2, length))
    editor.setDialog(null)
    if (applied) {
      editor.setTool('wall')
      editor.showMessage({ key: 'messages.calibrated', tone: 'info' })
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="calibrate-title"
        onSubmit={submit}
      >
        <h2 id="calibrate-title">{t('calibrate.title')}</h2>
        <p>{t('calibrate.body')}</p>
        <label className="field">
          {t('calibrate.length')}
          <input
            autoFocus
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={() => useEditor.getState().setDialog(null)}>
            {t('calibrate.cancel')}
          </button>
          <button type="submit" className="primary">
            {t('calibrate.apply')}
          </button>
        </div>
      </form>
    </div>
  )
}
