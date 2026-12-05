import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatLength, formatNumber } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import { updateBackdropDisplay } from '../model/backdrop'
import { DOOR_WIDTH_PRESETS } from '../model/defaults'
import { updateOpenings, type OpeningPatch } from '../model/openings'
import { updateProjectSettings } from '../model/project'
import type { ModelResult } from '../model/result'
import {
  OPENING_KINDS,
  WALL_KINDS,
  type Backdrop,
  type Opening,
  type Project,
  type Wall,
} from '../model/types'
import { wallLength } from '../model/wallMath'
import { applyHeightToAllWalls, deleteElements, updateWalls, type WallPatch } from '../model/walls'
import { useEditor } from '../store/editorStore'

const apply = (op: (p: Project) => ModelResult): boolean => useEditor.getState().apply(op)

interface NumberFieldProps {
  label: string
  values: readonly number[]
  allowZero?: boolean
  suggestions?: readonly number[]
  onCommit(value: number): void
}

/** A whole-number field for one or more items. Differing values show as an empty "Mixed" field. */
function NumberField({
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

function DeleteButton({ ids }: { ids: readonly string[] }) {
  const { t } = useTranslation()
  return (
    <button
      className="danger"
      onClick={() => {
        if (apply((p) => deleteElements(p, ids))) useEditor.getState().setSelection([])
      }}
    >
      {t('props.delete')}
    </button>
  )
}

function WallSection({ walls }: { walls: Wall[] }) {
  const { t } = useTranslation()
  const language = useLanguage()
  const ids = walls.map((w) => w.id)
  const update = (patch: WallPatch) => apply((p) => updateWalls(p, ids, patch))
  const kinds = new Set(walls.map((w) => w.kind))
  const kind = kinds.size === 1 ? walls[0].kind : ''
  return (
    <section className="props-section">
      <h3>{t('props.walls', { count: walls.length })}</h3>
      <label className="field">
        {t('props.kind')}
        <select
          value={kind}
          onChange={(e) => {
            const next = WALL_KINDS.find((k) => k === e.target.value)
            if (next) update({ kind: next })
          }}
        >
          {kind === '' && <option value="">{t('props.mixed')}</option>}
          {WALL_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`wallKind.${k}`)}
            </option>
          ))}
        </select>
      </label>
      <NumberField
        label={t('props.thickness')}
        values={walls.map((w) => w.thickness)}
        onCommit={(thickness) => update({ thickness })}
      />
      <NumberField
        label={t('props.height')}
        values={walls.map((w) => w.height)}
        onCommit={(height) => update({ height })}
      />
      {walls.length === 1 && (
        <div className="field">
          {t('props.length')}
          <output aria-label={t('props.length')}>
            {formatLength(wallLength(walls[0]), language)}
          </output>
        </div>
      )}
      <DeleteButton ids={ids} />
    </section>
  )
}

function OpeningSection({ openings }: { openings: Opening[] }) {
  const { t } = useTranslation()
  const ids = openings.map((o) => o.id)
  const update = (patch: OpeningPatch) => apply((p) => updateOpenings(p, ids, patch))
  const kinds = new Set(openings.map((o) => o.kind))
  const kind = kinds.size === 1 ? openings[0].kind : ''
  const first = openings[0]
  const allDoors = openings.every((o) => o.kind === 'door')
  return (
    <section className="props-section">
      <h3>{t('props.openings', { count: openings.length })}</h3>
      <label className="field">
        {t('props.kind')}
        <select
          value={kind}
          onChange={(e) => {
            const next = OPENING_KINDS.find((k) => k === e.target.value)
            if (next) update({ kind: next })
          }}
        >
          {kind === '' && <option value="">{t('props.mixed')}</option>}
          {OPENING_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`openingKind.${k}`)}
            </option>
          ))}
        </select>
      </label>
      <NumberField
        label={t('props.width')}
        values={openings.map((o) => o.width)}
        suggestions={allDoors ? DOOR_WIDTH_PRESETS : undefined}
        onCommit={(width) => update({ width })}
      />
      <NumberField
        label={t('props.height')}
        values={openings.map((o) => o.height)}
        onCommit={(height) => update({ height })}
      />
      <NumberField
        label={t('props.sill')}
        values={openings.map((o) => o.sill)}
        allowZero
        onCommit={(sill) => update({ sill })}
      />
      {allDoors && (
        <div className="row">
          <button onClick={() => update({ hinge: first.hinge === 'a' ? 'b' : 'a' })}>
            {t('props.flipHinge')}
          </button>
          <button onClick={() => update({ swing: first.swing === 'left' ? 'right' : 'left' })}>
            {t('props.flipSwing')}
          </button>
        </div>
      )}
      <DeleteButton ids={ids} />
    </section>
  )
}

function OpacitySlider({ backdrop }: { backdrop: Backdrop }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(backdrop.opacity)
  const commit = () => {
    if (value !== backdrop.opacity) apply((p) => updateBackdropDisplay(p, { opacity: value }))
  }
  return (
    <label className="field">
      {t('props.opacity')}
      <input
        type="range"
        min={0.1}
        max={1}
        step={0.05}
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </label>
  )
}

function ProjectSection({ project }: { project: Project }) {
  const { t } = useTranslation()
  const language = useLanguage()
  const backdrop = project.backdrop
  return (
    <>
      <section className="props-section">
        <h3>{t('props.project')}</h3>
        <NumberField
          label={t('props.defaultHeight')}
          values={[project.defaultWallHeight]}
          onCommit={(defaultWallHeight) =>
            apply((p) => updateProjectSettings(p, { defaultWallHeight }))
          }
        />
        <button onClick={() => apply((p) => applyHeightToAllWalls(p, p.defaultWallHeight))}>
          {t('props.applyAll')}
        </button>
      </section>
      <section className="props-section">
        <h3>{t('props.scan')}</h3>
        {!backdrop ? (
          <p className="muted">{t('props.noScan')}</p>
        ) : (
          <>
            <label className="field--inline">
              <input
                type="checkbox"
                checked={backdrop.visible}
                onChange={(e) =>
                  apply((p) => updateBackdropDisplay(p, { visible: e.target.checked }))
                }
              />
              {t('props.showScan')}
            </label>
            <OpacitySlider key={backdrop.opacity} backdrop={backdrop} />
            <p className="muted">
              {backdrop.calibrated
                ? t('props.scale', { value: formatNumber(backdrop.mmPerPx, language, 2) })
                : t('props.notCalibrated')}
            </p>
          </>
        )}
        <button onClick={() => useEditor.getState().setDialog({ kind: 'upload' })}>
          {t('props.replaceScan')}
        </button>
      </section>
    </>
  )
}

export function PropertiesPanel() {
  const { t } = useTranslation()
  const project = useEditor((s) => s.history?.present)
  const selection = useEditor((s) => s.selection)
  if (!project) return null

  const walls = project.base.walls.filter((w) => selection.includes(w.id))
  const openings = project.base.openings.filter((o) => selection.includes(o.id))

  return (
    <aside className="properties" aria-label={t('props.title')}>
      <h2>{t('props.title')}</h2>
      {selection.length === 0 && <ProjectSection project={project} />}
      {walls.length > 0 && openings.length === 0 && <WallSection walls={walls} />}
      {openings.length > 0 && walls.length === 0 && <OpeningSection openings={openings} />}
      {walls.length > 0 && openings.length > 0 && (
        <section className="props-section">
          <h3>{t('props.items', { count: walls.length + openings.length })}</h3>
          <DeleteButton ids={[...walls, ...openings].map((item) => item.id)} />
        </section>
      )}
    </aside>
  )
}
