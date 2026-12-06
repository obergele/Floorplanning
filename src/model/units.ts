import type { IdGen } from './ids'
import { findVariant, replaceVariant, resolvePlan, variantLayer } from './layers'
import { fail, ok, type ModelResult } from './result'
import { updateRooms } from './rooms'
import type { Project, Unit, Variant } from './types'
import { letters } from './variants'

/** Apartment colours, in the order new apartments get them. */
export const UNIT_COLORS: readonly string[] = [
  '#2563eb',
  '#db2777',
  '#16a34a',
  '#ea580c',
  '#7c3aed',
  '#0891b2',
  '#ca8a04',
  '#dc2626',
]

const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** Adds an apartment with the first palette colour the plan does not use yet. */
export function addUnit(
  project: Project,
  variantId: string,
  name: string,
  newId: IdGen,
): ModelResult {
  const variant = findVariant(project, variantId)
  if (!variant) return fail('unknownElement')
  const trimmed = name.trim()
  if (trimmed === '') return fail('invalidValue')
  const used = new Set(variant.units.map((u) => u.color))
  const color =
    UNIT_COLORS.find((c) => !used.has(c)) ?? UNIT_COLORS[variant.units.length % UNIT_COLORS.length]
  const unit: Unit = { id: newId(), name: trimmed, color }
  return ok(replaceVariant(project, { ...variant, units: [...variant.units, unit] }))
}

export interface UnitPatch {
  name?: string
  /** "#rrggbb". */
  color?: string
}

/** The apartment with these entrances; an empty list leaves the field out. */
export function withEntrances(unit: Unit, ids: readonly string[]): Unit {
  const bare: Unit = { id: unit.id, name: unit.name, color: unit.color }
  return ids.length === 0 ? bare : { ...bare, entranceOpeningIds: [...ids] }
}

export function updateUnit(
  project: Project,
  variantId: string,
  unitId: string,
  patch: UnitPatch,
): ModelResult {
  const variant = findVariant(project, variantId)
  const unit = variant?.units.find((u) => u.id === unitId)
  if (!variant || !unit) return fail('unknownElement')
  const name = patch.name?.trim()
  if (name === '') return fail('invalidValue')
  if (patch.color !== undefined && !HEX_COLOR.test(patch.color)) return fail('invalidValue')
  const next: Unit = { ...unit, name: name ?? unit.name, color: patch.color ?? unit.color }
  return ok(
    replaceVariant(project, {
      ...variant,
      units: variant.units.map((u) => (u.id === unitId ? next : u)),
    }),
  )
}

/**
 * Adds a door standing in the plan to the apartment's entrances, or removes it if it already is
 * one. A door is the entrance of one apartment at most, so adding it takes it from any other.
 */
export function toggleEntrance(
  project: Project,
  variantId: string,
  unitId: string,
  openingId: string,
): ModelResult {
  const variant = findVariant(project, variantId)
  const unit = variant?.units.find((u) => u.id === unitId)
  if (!variant || !unit) return fail('unknownElement')
  const plan = resolvePlan(project, variantLayer(variantId))
  const opening = plan.openings.find((o) => o.id === openingId)
  if (!opening) return fail('unknownElement')
  if (opening.kind !== 'door') return fail('notADoor')
  const removing = (unit.entranceOpeningIds ?? []).includes(openingId)
  const units = variant.units.map((u) => {
    const ids = u.entranceOpeningIds ?? []
    const others = ids.filter((id) => id !== openingId)
    if (u.id === unitId) return withEntrances(u, removing ? others : [...ids, openingId])
    return others.length === ids.length ? u : withEntrances(u, others)
  })
  return ok(replaceVariant(project, { ...variant, units }))
}

/** Removes all of the apartment's entrances. */
export function clearEntrances(project: Project, variantId: string, unitId: string): ModelResult {
  const variant = findVariant(project, variantId)
  if (!variant?.units.some((u) => u.id === unitId)) return fail('unknownElement')
  return ok(
    replaceVariant(project, {
      ...variant,
      units: variant.units.map((u) => (u.id === unitId ? withEntrances(u, []) : u)),
    }),
  )
}

/** Adds the room to the apartment, or removes it if it already belongs to it. */
export function toggleRoomInUnit(
  project: Project,
  variantId: string,
  roomId: string,
  unitId: string,
): ModelResult {
  const variant = findVariant(project, variantId)
  const room = variant?.rooms.find((r) => r.id === roomId)
  if (!variant || !room || !variant.units.some((u) => u.id === unitId)) {
    return fail('unknownElement')
  }
  return updateRooms(project, variantId, [roomId], {
    unitId: room.unitId === unitId ? null : unitId,
  })
}

/**
 * Default name for a new apartment: the first "Apartment A", "Apartment B", ... (then AA after Z)
 * that no apartment of the plan uses yet.
 */
export function nextUnitName(
  variant: Variant,
  t: (key: string, params: Record<string, string>) => string,
): string {
  const taken = new Set(variant.units.map((u) => u.name))
  for (let i = 0; ; i += 1) {
    const name = t('units.defaultName', { letter: letters(i) })
    if (!taken.has(name)) return name
  }
}
