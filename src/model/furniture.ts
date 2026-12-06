import { pointInBox, type OrientedBox } from '../geometry/orientedBox'
import { add, roundDegrees, roundPoint, type Point } from '../geometry/vec'
import type { IdGen } from './ids'
import { findVariant, replaceVariant } from './layers'
import { fail, isPositiveInt, ok, type ModelResult } from './result'
import type { FurnitureItem, Mm, Project } from './types'

export interface NewFurniture {
  catalogId: string
  /** Centre; rounded to whole millimetres. */
  position: Point
  rotationDeg: number
  width: Mm
  depth: Mm
}

export interface FurniturePatch {
  position?: Point
  rotationDeg?: number
  width?: Mm
  depth?: Mm
  /** Shown on the item; '' or null removes it. */
  label?: string | null
}

/** The item as a turned box: centre, size, and angle. */
export const furnitureBox = (item: FurnitureItem): OrientedBox => ({
  center: item.position,
  width: item.width,
  depth: item.depth,
  rotationDeg: item.rotationDeg,
})

const withoutLabel = (item: FurnitureItem): FurnitureItem => ({
  id: item.id,
  catalogId: item.catalogId,
  position: item.position,
  rotationDeg: item.rotationDeg,
  width: item.width,
  depth: item.depth,
})

const validSize = (n: number | undefined): boolean => n === undefined || isPositiveInt(n)
const validAngle = (n: number | undefined): boolean => n === undefined || Number.isFinite(n)

/** Replaces the plan's furniture with `change(furniture)`, or fails for an unknown plan. */
function withFurniture(
  project: Project,
  variantId: string,
  change: (furniture: FurnitureItem[]) => FurnitureItem[],
): ModelResult {
  const variant = findVariant(project, variantId)
  if (!variant) return fail('unknownElement')
  return ok(replaceVariant(project, { ...variant, furniture: change(variant.furniture) }))
}

export function addFurniture(
  project: Project,
  variantId: string,
  spec: NewFurniture,
  newId: IdGen,
): ModelResult {
  if (!findVariant(project, variantId)) return fail('unknownElement')
  if (
    spec.catalogId === '' ||
    !isPositiveInt(spec.width) ||
    !isPositiveInt(spec.depth) ||
    !Number.isFinite(spec.rotationDeg)
  ) {
    return fail('invalidValue')
  }
  const item: FurnitureItem = {
    id: newId(),
    catalogId: spec.catalogId,
    position: roundPoint(spec.position),
    rotationDeg: roundDegrees(spec.rotationDeg),
    width: spec.width,
    depth: spec.depth,
  }
  return withFurniture(project, variantId, (furniture) => [...furniture, item])
}

export function updateFurniture(
  project: Project,
  variantId: string,
  ids: readonly string[],
  patch: FurniturePatch,
): ModelResult {
  if (!validSize(patch.width) || !validSize(patch.depth) || !validAngle(patch.rotationDeg)) {
    return fail('invalidValue')
  }
  const label = typeof patch.label === 'string' ? patch.label.trim() : patch.label
  const selected = new Set(ids)
  return withFurniture(project, variantId, (furniture) =>
    furniture.map((item) => {
      if (!selected.has(item.id)) return item
      const next: FurnitureItem = {
        ...item,
        position: patch.position ? roundPoint(patch.position) : item.position,
        rotationDeg:
          patch.rotationDeg === undefined ? item.rotationDeg : roundDegrees(patch.rotationDeg),
        width: patch.width ?? item.width,
        depth: patch.depth ?? item.depth,
      }
      if (label === null || label === '') return withoutLabel(next)
      return label === undefined ? next : { ...next, label }
    }),
  )
}

/** Moves the items by `delta`; positions are rounded to whole millimetres. */
export function moveFurniture(
  project: Project,
  variantId: string,
  ids: readonly string[],
  delta: Point,
): ModelResult {
  const selected = new Set(ids)
  return withFurniture(project, variantId, (furniture) =>
    furniture.map((item) =>
      selected.has(item.id) ? { ...item, position: roundPoint(add(item.position, delta)) } : item,
    ),
  )
}

/** Turns each item around its own centre by `degrees`, clockwise on screen. */
export function rotateFurniture(
  project: Project,
  variantId: string,
  ids: readonly string[],
  degrees: number,
): ModelResult {
  if (!Number.isFinite(degrees)) return fail('invalidValue')
  const selected = new Set(ids)
  return withFurniture(project, variantId, (furniture) =>
    furniture.map((item) =>
      selected.has(item.id)
        ? { ...item, rotationDeg: roundDegrees(item.rotationDeg + degrees) }
        : item,
    ),
  )
}

/** The topmost item (last in the list) under p. */
export function findFurnitureAt(items: readonly FurnitureItem[], p: Point): FurnitureItem | null {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    if (pointInBox(furnitureBox(items[i]), p)) return items[i]
  }
  return null
}
