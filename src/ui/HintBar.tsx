import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { formatScale } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import {
  fitBounds,
  projectBounds,
  scaleDenominator,
  zoomToScale,
  type Size,
} from '../render/viewport'
import { useEditor } from '../store/editorStore'
import type { Message, TextRef } from '../store/types'

const MESSAGE_MS = 5000

/** Extra class per message tone. Hints and info messages keep the plain style. */
const TONE_CLASS: Record<Message['tone'], string> = {
  info: '',
  warning: ' hint--warning',
  error: ' hint--error',
}

export function HintBar({ hint, size }: { hint: TextRef; size: Size }) {
  const { t } = useTranslation()
  const language = useLanguage()
  const message = useEditor((s) => s.message)
  const zoom = useEditor((s) => s.viewport.zoom)

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => useEditor.getState().showMessage(null), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [message])

  const shown = message ?? hint

  const changeZoom = (value: string) => {
    const editor = useEditor.getState()
    if (value === 'fit') {
      const project = editor.history?.present
      if (project) editor.setViewport(fitBounds(projectBounds(project), size))
      return
    }
    editor.setViewport(zoomToScale(editor.viewport, Number(value), size))
  }

  return (
    <footer className="hintbar">
      <p className={`hint${message ? TONE_CLASS[message.tone] : ''}`} role="status">
        {t(shown.key, shown.params ?? {})}
      </p>
      <label className="zoom">
        {t('zoom.label')}
        <select value="" onChange={(e) => changeZoom(e.target.value)}>
          <option value="" disabled>
            {formatScale(scaleDenominator(zoom), language)}
          </option>
          <option value="50">1:50</option>
          <option value="100">1:100</option>
          <option value="200">1:200</option>
          <option value="fit">{t('zoom.fit')}</option>
        </select>
      </label>
    </footer>
  )
}
