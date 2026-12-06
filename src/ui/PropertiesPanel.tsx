import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { polygonCentroid } from '../geometry/polygon'
import { findEnclosedSpace } from '../geometry/roomFill'
import { formatArea, formatLength, formatNumber } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import { roomArea, summarizeVariant } from '../model/areas'
import { updateBackdropDisplay } from '../model/backdrop'
import { DOOR_WIDTH_PRESETS } from '../model/defaults'
import { newId } from '../model/ids'
import {
  BASE_LAYER,
  findVariant,
  layerStructure,
  resolvePlan,
  variantLayer,
  type LayerRef,
} from '../model/layers'
import { updateOpenings, type OpeningPatch } from '../model/openings'
import { updateProjectSettings } from '../model/project'
import type { ModelResult } from '../model/result'
import { setRoomPolygon, updateRooms, type RoomPatch } from '../model/rooms'
import {
  OPENING_KINDS,
  WALL_KINDS,
  type Backdrop,
  type Opening,
  type Project,
  type Room,
  type Unit,
  type Variant,
  type Wall,
} from '../model/types'
import { addUnit, nextUnitName, UNIT_COLORS, updateUnit, type UnitPatch } from '../model/units'
import { deleteVariant, renameVariant } from '../model/variants'
import { wallLength } from '../model/wallMath'
import { applyHeightToAllWalls, deleteElements, updateWalls, type WallPatch } from '../model/walls'
import { useEditor } from '../store/editorStore'

const apply = (op: (p: Project) => ModelResult): boolean => useEditor.getState().apply(op)

/** Room names offered as suggestions (spec §7). The stored name is plain text. */
const ROOM_PRESETS = [
  'bedroom',
  'livingRoom',
  'kitchen',
  'bathroom',
  'wc',
  'sauna',
  'hallway',
  'walkInCloset',
  'storage',
  'utilityRoom',
] as const

/** The apartment choice when the selected rooms differ. No id is "*" (nanoid alphabet). */
const MIXED = '*'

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

interface TextFieldProps {
  label: string
  value: string
  suggestions?: readonly string[]
  onCommit(value: string): void
}

/** A name field that saves on Enter or when it loses focus. An empty name restores the old one. */
function TextField({ label, value, suggestions, onCommit }: TextFieldProps) {
  const listId = useId()

  const commit = (input: HTMLInputElement) => {
    const next = input.value.trim()
    if (next === '' || next === value) {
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

/** A colour sample. SVG fill is an attribute, not an inline style, so the CSP allows it. */
function Swatch({ color }: { color: string }) {
  return (
    <svg className="swatch" viewBox="0 0 16 16" aria-hidden="true">
      <rect width="16" height="16" rx="3" fill={color} />
    </svg>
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

function OpeningSection({ openings, layer }: { openings: Opening[]; layer: LayerRef }) {
  const { t } = useTranslation()
  const ids = openings.map((o) => o.id)
  const update = (patch: OpeningPatch) => apply((p) => updateOpenings(p, ids, patch, layer))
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

function PlanSection({ plan }: { plan: Variant }) {
  const { t } = useTranslation()
  const remove = () => {
    // Refused for the last plan: apply then shows errors.lastVariant and the tab stays open.
    if (apply((p) => deleteVariant(p, plan.id))) useEditor.getState().setLayer(BASE_LAYER)
  }
  return (
    <section className="props-section">
      <h3>{t('props.plan')}</h3>
      <TextField
        label={t('props.planName')}
        value={plan.name}
        onCommit={(name) => apply((p) => renameVariant(p, plan.id, name))}
      />
      <button className="danger" onClick={remove}>
        {t('props.deletePlan')}
      </button>
    </section>
  )
}

function ApartmentsSection({ plan }: { plan: Variant }) {
  const { t } = useTranslation()
  const language = useLanguage()
  const activeUnitId = useEditor((s) => s.activeUnitId)
  const summary = summarizeVariant(plan)

  const pick = (unitId: string) => {
    const editor = useEditor.getState()
    editor.setActiveUnit(unitId)
    editor.setSelection([unitId])
  }

  const add = () => {
    const name = nextUnitName(plan, (key, params) => t(key, params))
    const before = new Set(plan.units.map((u) => u.id))
    const editor = useEditor.getState()
    if (!editor.apply((p) => addUnit(p, plan.id, name, newId))) return
    const present = useEditor.getState().history?.present
    const created = present && findVariant(present, plan.id)?.units.find((u) => !before.has(u.id))
    if (created) editor.setActiveUnit(created.id)
  }

  return (
    <section className="props-section">
      <h3>{t('props.apartments')}</h3>
      {summary.units.length === 0 ? (
        <p className="muted">{t('props.noApartments')}</p>
      ) : (
        <ul className="unit-list" aria-label={t('props.apartments')}>
          {summary.units.map(({ unit, area, roomCount }) => (
            <li key={unit.id}>
              <button
                className="unit-row"
                aria-pressed={unit.id === activeUnitId}
                onClick={() => pick(unit.id)}
              >
                <Swatch color={unit.color} />
                <span className="unit-name">{unit.name}</span>
                <span className="unit-area">{formatArea(area, language)}</span>
                <span className="unit-rooms muted">
                  {t('props.roomCount', { count: roomCount })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button onClick={add}>{t('props.addApartment')}</button>
      <dl className="area-summary">
        <div>
          <dt>{t('props.total')}</dt>
          <dd>{formatArea(summary.totalArea, language)}</dd>
        </div>
        <div>
          <dt>{t('props.unassigned')}</dt>
          <dd>{formatArea(summary.unassignedArea, language)}</dd>
        </div>
      </dl>
    </section>
  )
}

function RoomSection({ plan, rooms }: { plan: Variant; rooms: Room[] }) {
  const { t } = useTranslation()
  const language = useLanguage()
  const ids = rooms.map((r) => r.id)
  const update = (patch: RoomPatch) => apply((p) => updateRooms(p, plan.id, ids, patch))
  const single = rooms.length === 1 ? rooms[0] : undefined
  const unitIds = new Set(rooms.map((r) => r.unitId ?? ''))
  const unitValue = unitIds.size === 1 ? (rooms[0].unitId ?? '') : MIXED

  const refit = (room: Room) => {
    const project = useEditor.getState().history?.present
    if (!project) return
    const walls = resolvePlan(project, variantLayer(plan.id)).walls
    const fill = findEnclosedSpace(polygonCentroid(room.polygon), walls)
    if (!fill.ok) {
      // Also when the centre lies inside a wall: either way the walls give no outline to fit.
      useEditor.getState().showMessage({ key: 'messages.refitNotEnclosed', tone: 'warning' })
      return
    }
    const polygon = fill.polygon
    apply((p) => setRoomPolygon(p, plan.id, room.id, polygon))
  }

  return (
    <section className="props-section">
      <h3>{t('props.rooms', { count: rooms.length })}</h3>
      {single && (
        <>
          <TextField
            label={t('props.roomName')}
            value={single.name}
            suggestions={ROOM_PRESETS.map((preset) => t(`rooms.${preset}`))}
            onCommit={(name) => update({ name })}
          />
          <div className="field">
            {t('props.area')}
            <output aria-label={t('props.area')}>{formatArea(roomArea(single), language)}</output>
          </div>
        </>
      )}
      <label className="field">
        {t('props.apartment')}
        <select
          value={unitValue}
          onChange={(e) => {
            const value = e.target.value
            if (value !== MIXED) update({ unitId: value === '' ? null : value })
          }}
        >
          {unitValue === MIXED && <option value={MIXED}>{t('props.mixed')}</option>}
          <option value="">{t('props.noApartment')}</option>
          {plan.units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
      {single && <button onClick={() => refit(single)}>{t('props.refit')}</button>}
      <DeleteButton ids={ids} />
    </section>
  )
}

function UnitSection({ plan, unit }: { plan: Variant; unit: Unit }) {
  const { t } = useTranslation()
  const language = useLanguage()
  const colorGroup = useId()
  const update = (patch: UnitPatch) => apply((p) => updateUnit(p, plan.id, unit.id, patch))
  const summary = summarizeVariant(plan).units.find((s) => s.unit.id === unit.id)
  const project = useEditor((s) => s.history?.present)
  // The stored entrance may be demolished in this plan; it counts as set only while it stands.
  const entranceStands =
    !!project &&
    resolvePlan(project, variantLayer(plan.id)).openings.some(
      (o) => o.id === unit.entranceOpeningId,
    )

  const assignRooms = () => {
    const editor = useEditor.getState()
    editor.setActiveUnit(unit.id)
    editor.setTool('apartment')
  }

  const remove = () => {
    if (apply((p) => deleteElements(p, [unit.id]))) useEditor.getState().setSelection([])
  }

  return (
    <section className="props-section">
      <h3>{t('props.apartment')}</h3>
      <TextField
        label={t('props.apartmentName')}
        value={unit.name}
        onCommit={(name) => update({ name })}
      />
      <fieldset className="swatch-picker">
        <legend>{t('props.color')}</legend>
        {UNIT_COLORS.map((color, i) => (
          <label key={color} className="swatch-option">
            <input
              type="radio"
              name={colorGroup}
              value={color}
              checked={unit.color === color}
              aria-label={t('props.colorN', { n: i + 1 })}
              onChange={() => update({ color })}
            />
            <Swatch color={color} />
          </label>
        ))}
      </fieldset>
      {summary && (
        <div className="field">
          {t('props.area')}
          <output aria-label={t('props.area')}>{formatArea(summary.area, language)}</output>
          <span className="muted">{t('props.roomCount', { count: summary.roomCount })}</span>
        </div>
      )}
      <div className="field">
        {t('props.entrance')}
        <span className="muted">
          {entranceStands ? t('props.entranceSet') : t('props.entranceNone')}
        </span>
        {entranceStands && (
          <button onClick={() => update({ entranceOpeningId: null })}>
            {t('props.clearEntrance')}
          </button>
        )}
      </div>
      <button onClick={assignRooms}>{t('props.assignRooms')}</button>
      <button className="danger" onClick={remove}>
        {t('props.deleteApartment')}
      </button>
    </section>
  )
}

export function PropertiesPanel() {
  const { t } = useTranslation()
  const project = useEditor((s) => s.history?.present)
  const selection = useEditor((s) => s.selection)
  const layer = useEditor((s) => s.layer)
  if (!project) return null

  const plan = layer.kind === 'variant' ? findVariant(project, layer.variantId) : undefined
  // In a plan tab only the plan's own walls and openings can be selected; base ones are locked.
  const own = layerStructure(project, layer)
  const picked = new Set(selection)
  const walls = own.walls.filter((w) => picked.has(w.id))
  const openings = own.openings.filter((o) => picked.has(o.id))
  const rooms = plan ? plan.rooms.filter((r) => picked.has(r.id)) : []
  const units = plan ? plan.units.filter((u) => picked.has(u.id)) : []
  const items = [...walls, ...openings, ...rooms, ...units]
  const only = (list: readonly unknown[]) => list.length > 0 && list.length === items.length

  const view =
    items.length === 0
      ? plan
        ? 'plan'
        : 'project'
      : only(walls)
        ? 'walls'
        : only(openings)
          ? 'openings'
          : only(rooms)
            ? 'rooms'
            : items.length === 1 && units.length === 1
              ? 'unit'
              : 'mixed'

  return (
    <aside className="properties" aria-label={t('props.title')}>
      <h2>{t('props.title')}</h2>
      {view === 'project' && <ProjectSection project={project} />}
      {view === 'plan' && plan && (
        <>
          <PlanSection key={plan.id} plan={plan} />
          <ApartmentsSection plan={plan} />
        </>
      )}
      {view === 'walls' && <WallSection walls={walls} />}
      {view === 'openings' && <OpeningSection openings={openings} layer={layer} />}
      {view === 'rooms' && plan && (
        <RoomSection key={rooms.map((r) => r.id).join()} plan={plan} rooms={rooms} />
      )}
      {view === 'unit' && plan && <UnitSection key={units[0].id} plan={plan} unit={units[0]} />}
      {view === 'mixed' && (
        <section className="props-section">
          <h3>{t('props.items', { count: items.length })}</h3>
          <DeleteButton ids={items.map((item) => item.id)} />
        </section>
      )}
    </aside>
  )
}
