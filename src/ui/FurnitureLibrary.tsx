import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  FURNITURE,
  FURNITURE_CATEGORIES,
  FURNITURE_DRAG_TYPE,
  type FurnitureDef,
} from '../catalog/furniture'
import { symbolShapes } from '../catalog/symbols'
import { formatNumber } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import { SymbolShapeElement } from '../render/FurnitureLayer'
import { useEditor } from '../store/editorStore'

/** A small top-down picture of the item, drawn like the plan does. */
function FurnitureIcon({ def }: { def: FurnitureDef }) {
  const pad = Math.max(def.width, def.depth) * 0.05
  return (
    <svg
      className="library-icon"
      viewBox={`${-pad} ${-pad} ${def.width + 2 * pad} ${def.depth + 2 * pad}`}
      aria-hidden="true"
    >
      {symbolShapes(def, def.width, def.depth).map((shape, i) => (
        <SymbolShapeElement
          key={i}
          shape={shape}
          className={i === 0 ? 'furniture-outline' : 'furniture-detail'}
        />
      ))}
    </svg>
  )
}

/**
 * The furniture library, shown with the Furniture tool. A click arms an item for placing (and a
 * second click disarms it); an item can also be dragged onto the plan.
 */
export function FurnitureLibrary() {
  const { t } = useTranslation()
  const language = useLanguage()
  const headingId = useId()
  const armed = useEditor((s) => s.armedFurniture)
  return (
    <section className="props-section" aria-labelledby={headingId}>
      <h3 id={headingId}>{t('furniture.library')}</h3>
      <p className="muted">{t('furniture.libraryHelp')}</p>
      {FURNITURE_CATEGORIES.map((category) => (
        <div key={category} className="library-group">
          <h4>{t(`furniture.categories.${category}`)}</h4>
          <ul className="library-list">
            {FURNITURE.filter((def) => def.category === category).map((def) => (
              <li key={def.id}>
                <button
                  className="library-item"
                  aria-pressed={armed === def.id}
                  draggable
                  onClick={() =>
                    useEditor.getState().armFurniture(armed === def.id ? null : def.id)
                  }
                  onDragStart={(e) => {
                    e.dataTransfer.setData(FURNITURE_DRAG_TYPE, def.id)
                    e.dataTransfer.effectAllowed = 'copy'
                  }}
                >
                  <FurnitureIcon def={def} />
                  <span className="library-name">{t(`furniture.items.${def.id}`)}</span>{' '}
                  <span className="library-size muted">
                    {t('furniture.size', {
                      width: formatNumber(def.width, language),
                      depth: formatNumber(def.depth, language),
                    })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
