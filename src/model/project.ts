import { DEFAULT_WALL_HEIGHT, OPENING_DEFAULTS } from './defaults'
import type { IdGen } from './ids'
import { fail, isPositiveInt, ok, type ModelResult } from './result'
import { SCHEMA_VERSION, type Mm, type Project, type Variant } from './types'

export interface CreateProjectInput {
  name: string
  /** Localised name of the first variant, e.g. "Current" or "Nykytila". */
  currentVariantName: string
  now: string
  newId: IdGen
}

export function createProject({
  name,
  currentVariantName,
  now,
  newId,
}: CreateProjectInput): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name,
    createdAt: now,
    updatedAt: now,
    northAngle: 0,
    defaultWallHeight: DEFAULT_WALL_HEIGHT,
    defaultDoorWidth: OPENING_DEFAULTS.door.width,
    defaultWindowWidth: OPENING_DEFAULTS.window.width,
    base: { walls: [], openings: [] },
    variants: [emptyVariant(newId(), currentVariantName)],
  }
}

export function emptyVariant(id: string, name: string): Variant {
  return {
    id,
    name,
    demolishedBaseWallIds: [],
    demolishedBaseOpeningIds: [],
    walls: [],
    openings: [],
    units: [],
    rooms: [],
    furniture: [],
  }
}

export interface ProjectSettingsPatch {
  name?: string
  defaultWallHeight?: Mm
  defaultDoorWidth?: Mm
  defaultWindowWidth?: Mm
  northAngle?: number
}

const validMm = (value: Mm | undefined): boolean => value === undefined || isPositiveInt(value)

export function updateProjectSettings(project: Project, patch: ProjectSettingsPatch): ModelResult {
  const name = patch.name === undefined ? project.name : patch.name.trim()
  if (name === '') return fail('invalidValue')
  if (
    !validMm(patch.defaultWallHeight) ||
    !validMm(patch.defaultDoorWidth) ||
    !validMm(patch.defaultWindowWidth)
  ) {
    return fail('invalidValue')
  }
  return ok({
    ...project,
    name,
    defaultWallHeight: patch.defaultWallHeight ?? project.defaultWallHeight,
    defaultDoorWidth: patch.defaultDoorWidth ?? project.defaultDoorWidth,
    defaultWindowWidth: patch.defaultWindowWidth ?? project.defaultWindowWidth,
    northAngle: patch.northAngle ?? project.northAngle,
  })
}

export interface CopyOptions {
  newId: IdGen
  /** Localised text added to the name, e.g. " (copy)". */
  suffix: string
}

/**
 * A copy that can be stored next to the original: it gets a new project id and, if it has a scan,
 * a new image id, because browser storage keys scans by image id across all projects. Only the
 * copy's scan is kept in the returned images.
 */
export function asCopy(
  project: Project,
  images: Record<string, Blob>,
  { newId, suffix }: CopyOptions,
): { project: Project; images: Record<string, Blob> } {
  const copy: Project = { ...project, id: newId(), name: `${project.name}${suffix}` }
  const backdrop = project.backdrop
  if (!backdrop) return { project: copy, images: {} }
  const imageId = newId()
  const scan = images[backdrop.imageId]
  return {
    project: { ...copy, backdrop: { ...backdrop, imageId } },
    images: scan ? { [imageId]: scan } : {},
  }
}

/** Ids of every editable element, used to drop stale ids from the selection. */
export function elementIds(project: Project): Set<string> {
  const ids = new Set<string>()
  for (const wall of project.base.walls) ids.add(wall.id)
  for (const opening of project.base.openings) ids.add(opening.id)
  for (const variant of project.variants) {
    for (const list of [
      variant.walls,
      variant.openings,
      variant.units,
      variant.rooms,
      variant.furniture,
    ]) {
      for (const item of list) ids.add(item.id)
    }
  }
  return ids
}
