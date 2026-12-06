import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { deleteElements } from '../model/walls'
import { useEditor } from '../store/editorStore'

interface NumberFieldProps {
  label: string
  values: readonly number[]
  allowZero?: boolean
  suggestions?: readonly number[]
  onCommit(value: number): void
}

/** A whole-number field for one or more items. Differing values show as an empty "Mixed" field. */
export function NumberField({
  label,
  values,
  allowZero = false,
  suggestions,
  onCommit,
}: NumberFieldProps) {
  const { t } = useTranslation()
  const listId = useId()
  const shared = values.every((v) => v === values[0]) ? values[0] : undefined
  const display = shared === undefined ? '' : String(shared)

  const commit = (input: HTMLInputElement) => {
    const raw = input.value.trim()
    if (raw === '' || raw === display) return
    const value = Number(raw)
    if (!Number.isInteger(value) || value < 0 || (value === 0 && !allowZero)) {
      useEditor.getState().showMessage({ key: 'errors.invalidValue', tone: 'error' })
      input.value = display
      return
    }
    onCommit(value)
  }

  return (
    <label className="field">
      {label}
      <input
        key={display}
        inputMode="numeric"
        defaultValue={display}
        list={suggestions ? listId : undefined}
        placeholder={shared === undefined ? t('props.mixed') : undefined}
        onBlur={(e) => commit(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(e.currentTarget)
        }}
      />
      {suggestions && (
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </label>
  )
}

interface TextFieldProps {
  label: string
  value: string
  suggestions?: readonly string[]
  /** An empty value is saved (e.g. to remove a label) instead of restoring the old one. */
  allowEmpty?: boolean
  onCommit(value: string): void
}

/** A text field that saves on Enter or when it loses focus. */
export function TextField({
  label,
  value,
  suggestions,
  allowEmpty = false,
  onCommit,
}: TextFieldProps) {
  const listId = useId()

  const commit = (input: HTMLInputElement) => {
    const next = input.value.trim()
    if (next === value || (next === '' && !allowEmpty)) {
      input.value = value
      return
    }
    onCommit(next)
  }

  return (
    <label className="field">
      {label}
      <input
        key={value}
        defaultValue={value}
        list={suggestions ? listId : undefined}
        onBlur={(e) => commit(e.currentTarget)}
        onKeyDown={(e) => {
          // Blurring saves, so Enter and leaving the field share one path and save only once.
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      {suggestions && (
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </label>
  )
}

export function DeleteButton({ ids }: { ids: readonly string[] }) {
  const { t } = useTranslation()
  return (
    <button
      className="danger"
      onClick={() => {
        const editor = useEditor.getState()
        if (editor.apply((p) => deleteElements(p, ids))) editor.setSelection([])
      }}
    >
      {t('props.delete')}
    </button>
  )
}

/** A colour sample. SVG fill is an attribute, not an inline style, so the CSP allows it. */
export function Swatch({ color }: { color: string }) {
  return (
    <svg className="swatch" viewBox="0 0 16 16" aria-hidden="true">
      <rect width="16" height="16" rx="3" fill={color} />
    </svg>
  )
}
