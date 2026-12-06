import { useTranslation } from 'react-i18next'
import { WALL_KINDS } from '../model/types'
import { useEditor } from '../store/editorStore'
import { toolsForLayer } from '../store/types'

export function Toolbar() {
  const { t } = useTranslation()
  const active = useEditor((s) => s.tool)
  const wallKind = useEditor((s) => s.wallKind)
  const wallsVisible = useEditor((s) => s.wallsVisible)
  const demolishedVisible = useEditor((s) => s.demolishedVisible)
  const layer = useEditor((s) => s.layer)
  return (
    <aside className="toolbar" aria-label={t('tools.label')}>
      {toolsForLayer(layer).map((id) => (
        <button
          key={id}
          className="tool-button"
          aria-pressed={active === id}
          onClick={() => useEditor.getState().setTool(id)}
        >
          {t(`tools.${id}`)}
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
      <label className="field--inline">
        <input
          type="checkbox"
          checked={wallsVisible}
          onChange={(e) => useEditor.getState().setWallsVisible(e.target.checked)}
        />
        {t('tools.showWalls')}
      </label>
      {layer.kind === 'variant' && (
        <label className="field--inline">
          <input
            type="checkbox"
            checked={demolishedVisible}
            onChange={(e) => useEditor.getState().setDemolishedVisible(e.target.checked)}
          />
          {t('tools.showDemolished')}
        </label>
      )}
      {layer.kind === 'base' && (
        <button
          className="tool-button"
          onClick={() => useEditor.getState().setDialog({ kind: 'upload' })}
        >
          {t('tools.upload')}
        </button>
      )}
    </aside>
  )
}
