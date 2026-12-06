import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { newId } from '../model/ids'
import { variantLayer } from '../model/layers'
import { addVariant, nextVariantName, type NewVariant } from '../model/variants'
import { useEditor } from '../store/editorStore'

/** The "Start from" value for a plan that starts from the structure alone. */
const BLANK = ''

export function NewVariantDialog() {
  const { t } = useTranslation()
  const project = useEditor((s) => s.history?.present)
  const [name, setName] = useState(() =>
    project ? nextVariantName(project, (key, params) => t(key, params)) : '',
  )
  const [copyFrom, setCopyFrom] = useState(BLANK)
  if (!project) return null

  const close = () => useEditor.getState().setDialog(null)

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (name.trim() === '') return
    const id = newId()
    const spec: NewVariant = copyFrom === BLANK ? { id, name } : { id, name, copyFrom }
    const editor = useEditor.getState()
    // A failure (for example a plan deleted meanwhile) is shown by apply; keep the dialog open.
    if (!editor.apply((p) => addVariant(p, spec, newId))) return
    editor.setDialog(null)
    editor.setLayer(variantLayer(id))
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-variant-title"
        onSubmit={submit}
      >
        <h2 id="new-variant-title">{t('newVariant.title')}</h2>
        <label className="field">
          {t('newVariant.name')}
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
        <label className="field">
          {t('newVariant.startFrom')}
          <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
            <option value={BLANK}>{t('newVariant.blank')}</option>
            {project.variants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {t('newVariant.copyOf', { name: variant.name })}
              </option>
            ))}
          </select>
        </label>
        <div className="dialog-actions">
          <button type="button" onClick={close}>
            {t('newVariant.cancel')}
          </button>
          <button type="submit" className="primary" disabled={name.trim() === ''}>
            {t('newVariant.create')}
          </button>
        </div>
      </form>
    </div>
  )
}
