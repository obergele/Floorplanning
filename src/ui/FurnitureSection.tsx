import { useTranslation } from 'react-i18next'
import { furnitureDefFor } from '../catalog/furniture'
import { rotateFurniture, updateFurniture, type FurniturePatch } from '../model/furniture'
import type { FurnitureItem, Variant } from '../model/types'
import { useEditor } from '../store/editorStore'
import { DeleteButton, NumberField, TextField } from './fields'

/** Properties of one or more selected furniture items (decision 7). */
export function FurnitureSection({ plan, items }: { plan: Variant; items: FurnitureItem[] }) {
  const { t } = useTranslation()
  const ids = items.map((f) => f.id)
  const editor = useEditor.getState
  const update = (patch: FurniturePatch) =>
    editor().apply((p) => updateFurniture(p, plan.id, ids, patch))
  const single = items.length === 1 ? items[0] : undefined
  return (
    <section className="props-section">
      <h3>{t('props.furniture', { count: items.length })}</h3>
      {single && (
        <>
          <div className="field">
            {t('props.kind')}
            <output aria-label={t('props.kind')}>
              {t(`furniture.items.${furnitureDefFor(single.catalogId).id}`)}
            </output>
          </div>
          <TextField
            label={t('props.label')}
            value={single.label ?? ''}
            allowEmpty
            onCommit={(label) => update({ label })}
          />
        </>
      )}
      <NumberField
        label={t('props.width')}
        values={items.map((f) => f.width)}
        onCommit={(width) => update({ width })}
      />
      <NumberField
        label={t('props.depth')}
        values={items.map((f) => f.depth)}
        onCommit={(depth) => update({ depth })}
      />
      <NumberField
        label={t('props.rotation')}
        values={items.map((f) => Math.round(f.rotationDeg) % 360)}
        allowZero
        onCommit={(rotationDeg) => update({ rotationDeg })}
      />
      <button onClick={() => editor().apply((p) => rotateFurniture(p, plan.id, ids, 90))}>
        {t('props.rotate90')}
      </button>
      <DeleteButton ids={ids} />
    </section>
  )
}
