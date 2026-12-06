import type { IdGen } from './ids'
import { findVariant, replaceVariant } from './layers'
import { emptyVariant } from './project'
import { fail, ok, type ModelResult } from './result'
import type { Project, Room, Unit, Variant } from './types'

export interface NewVariant {
  id: string
  name: string
  /** An existing plan to copy. Without it the new plan starts from the structure only. */
  copyFrom?: string
}

/**
 * A copy with fresh ids for everything it owns. References between copied elements (opening →
 * plan wall, room → apartment, apartment → plan door) follow the copies; references to base
 * elements and the demolition lists stay as they are.
 */
function copyVariant(source: Variant, id: string, name: string, newId: IdGen): Variant {
  const fresh = new Map<string, string>()
  const renew = (oldId: string): string => {
    const next = newId()
    fresh.set(oldId, next)
    return next
  }
  const follow = (oldId: string): string => fresh.get(oldId) ?? oldId

  const walls = source.walls.map((w) => ({ ...w, id: renew(w.id) }))
  const openings = source.openings.map((o) => ({ ...o, id: renew(o.id), wallId: follow(o.wallId) }))
  const units = source.units.map((u) => {
    const unit: Unit = { ...u, id: renew(u.id) }
    if (u.entranceOpeningIds !== undefined) {
      unit.entranceOpeningIds = u.entranceOpeningIds.map(follow)
    }
    return unit
  })
  const rooms = source.rooms.map((r) => {
    const room: Room = { ...r, id: renew(r.id) }
    if (r.unitId !== undefined) room.unitId = follow(r.unitId)
    return room
  })
  const furniture = source.furniture.map((f) => ({ ...f, id: renew(f.id) }))

  return {
    id,
    name,
    demolishedBaseWallIds: [...source.demolishedBaseWallIds],
    demolishedBaseOpeningIds: [...source.demolishedBaseOpeningIds],
    walls,
    openings,
    units,
    rooms,
    furniture,
  }
}

/** Adds a plan after the others: empty, or a copy of `copyFrom`. */
export function addVariant(project: Project, spec: NewVariant, newId: IdGen): ModelResult {
  const name = spec.name.trim()
  if (name === '' || findVariant(project, spec.id)) return fail('invalidValue')
  let variant = emptyVariant(spec.id, name)
  if (spec.copyFrom !== undefined) {
    const source = findVariant(project, spec.copyFrom)
    if (!source) return fail('unknownElement')
    variant = copyVariant(source, spec.id, name, newId)
  }
  return ok({ ...project, variants: [...project.variants, variant] })
}

export function renameVariant(project: Project, variantId: string, name: string): ModelResult {
  const variant = findVariant(project, variantId)
  if (!variant) return fail('unknownElement')
  const trimmed = name.trim()
  if (trimmed === '') return fail('invalidValue')
  return ok(replaceVariant(project, { ...variant, name: trimmed }))
}

/** A project always keeps at least one plan. */
export function deleteVariant(project: Project, variantId: string): ModelResult {
  if (!findVariant(project, variantId)) return fail('unknownElement')
  if (project.variants.length === 1) return fail('lastVariant')
  return ok({ ...project, variants: project.variants.filter((v) => v.id !== variantId) })
}

const toggled = (ids: readonly string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]

/** Marks a base wall or base opening for removal in the plan, or keeps it again. */
export function toggleDemolition(
  project: Project,
  variantId: string,
  elementId: string,
): ModelResult {
  const variant = findVariant(project, variantId)
  if (!variant) return fail('unknownElement')
  if (project.base.walls.some((w) => w.id === elementId)) {
    return ok(
      replaceVariant(project, {
        ...variant,
        demolishedBaseWallIds: toggled(variant.demolishedBaseWallIds, elementId),
      }),
    )
  }
  if (project.base.openings.some((o) => o.id === elementId)) {
    return ok(
      replaceVariant(project, {
        ...variant,
        demolishedBaseOpeningIds: toggled(variant.demolishedBaseOpeningIds, elementId),
      }),
    )
  }
  return fail('unknownElement')
}

/** Whether the plan marks this base wall or base opening for removal. */
export function isDemolished(project: Project, variantId: string, elementId: string): boolean {
  const variant = findVariant(project, variantId)
  if (!variant) return false
  return (
    variant.demolishedBaseWallIds.includes(elementId) ||
    variant.demolishedBaseOpeningIds.includes(elementId)
  )
}

/** 0 → A, 25 → Z, 26 → AA, 27 → AB … */
export function letters(index: number): string {
  let n = index
  let text = ''
  do {
    text = String.fromCharCode(65 + (n % 26)) + text
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return text
}

/**
 * Default name for a new plan: "Plan A" while the project has one plan, then "Plan B", … — the
 * first such name from there on that no plan uses yet.
 */
export function nextVariantName(
  project: Project,
  t: (key: string, params: Record<string, string>) => string,
): string {
  const taken = new Set(project.variants.map((v) => v.name))
  for (let i = Math.max(0, project.variants.length - 1); ; i += 1) {
    const name = t('variants.defaultName', { letter: letters(i) })
    if (!taken.has(name)) return name
  }
}
