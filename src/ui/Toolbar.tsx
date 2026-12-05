import { useTranslation } from 'react-i18next'
import { WALL_KINDS } from '../model/types'
import { useEditor } from '../store/editorStore'
import type { ToolId } from '../store/types'

const TOOLS: { id: ToolId; label: string }[] = [
  { id: 'select', label: 'tools.select' },
  { id: 'wall', label: 'tools.wall' },
  { id: 'rectangle', label: 'tools.rectangle' },
  { id: 'door', label: 'tools.door' },
  { id: 'window', label: 'tools.window' },
  { id: 'calibrate', label: 'tools.calibrate' },
  { id: 'straighten', label: 'tools.straighten' },
]

export function Toolbar() {
  const { t } = useTranslation()
  const active = useEditor((s) => s.tool)
  const wallKind = useEditor((s) => s.wallKind)
  return (
    <aside className="toolbar" aria-label={t('tools.label')}>
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          className="tool-button"
          aria-pressed={active === tool.id}
          onClick={() => useEditor.getState().setTool(tool.id)}
        >
          {t(tool.label)}
        </button>
      ))}
      <label className="field">
        {t('tools.wallKind')}
        <select
          value={wallKind}
          onChange={(e) => {
            const kind = WALL_KINDS.find((k) => k === e.target.value)
            if (kind) useEditor.getState().setWallKind(kind)
          }}
        >
          {WALL_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`wallKind.${kind}`)}
            </option>
          ))}
        </select>
      </label>
      <button
        className="tool-button"
        onClick={() => useEditor.getState().setDialog({ kind: 'upload' })}
      >
        {t('tools.upload')}
      </button>
    </aside>
  )
}
