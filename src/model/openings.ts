import { closestPointOnSegment } from '../geometry/segment'
import type { Point } from '../geometry/vec'
import { OPENING_DEFAULTS } from './defaults'
import type { IdGen } from './ids'
import {
  BASE_LAYER,
  layerExists,
  layerStructure,
  resolvePlan,
  withLayerStructure,
  type LayerRef,
} from './layers'
import { fail, isNonNegativeInt, isPositiveInt, ok, type ModelResult } from './result'
import type { Mm, Opening, OpeningKind, Project, Wall } from './types'
import { pointAlongWall, wallLength } from './wallMath'

export function findBaseWall(project: Project, wallId: string): Wall | undefined {
  return project.base.walls.find((w) => w.id === wallId)
}

function overlaps(
  openings: readonly Opening[],
  wallId: string,
  start: number,
  end: number,
  ignoreId?: string,
): boolean {
  return openings.some(
    (o) => o.wallId === wallId && o.id !== ignoreId && start < o.offset + o.width && o.offset < end,
  )
}

/** Offset that centres an opening of this width on `along`, kept on a wall of length `len`. */
function centredOffset(along: number, width: number, len: number): number {
  return Math.max(0, Math.min(Math.round(along - width / 2), Math.floor(len - width)))
}

function withLayerOpenings(project: Project, layer: LayerRef, openings: Opening[]): Project {
  return withLayerStructure(project, layer, { ...layerStructure(project, layer), openings })
}

function replaceOpenings(
  project: Project,
  layer: LayerRef,
  replacements: readonly Opening[],
): Project {
  const byId = new Map(replacements.map((o) => [o.id, o]))
  const own = layerStructure(project, layer).openings
  return withLayerOpenings(
    project,
    layer,
    own.map((o) => byId.get(o.id) ?? o),
  )
}

/** A new opening's size: the project's width for doors and windows, built-in defaults otherwise. */
function newOpeningSize(project: Project, kind: OpeningKind): { width: Mm; height: Mm; sill: Mm } {
  const defaults = OPENING_DEFAULTS[kind]
  if (kind === 'door') return { ...defaults, width: project.defaultDoorWidth }
  if (kind === 'window') return { ...defaults, width: project.defaultWindowWidth }
  return defaults
}

/** Adds an opening to the layer. The wall must stand in the layer's plan. */
export function addOpening(
  project: Project,
  wallId: string,
  kind: OpeningKind,
  along: Mm,
  newId: IdGen,
  layer: LayerRef = BASE_LAYER,
): ModelResult {
  if (!layerExists(project, layer)) return fail('unknownElement')
  const plan = resolvePlan(project, layer)
  const wall = plan.walls.find((w) => w.id === wallId)
  if (!wall) return fail('unknownElement')
  const len = wallLength(wall)
  const size = newOpeningSize(project, kind)
  if (size.width > len) return fail('openingDoesNotFit')
  const offset = centredOffset(along, size.width, len)
  if (overlaps(plan.openings, wallId, offset, offset + size.width)) {
    return fail('openingOverlaps')
  }
  const opening: Opening = {
    id: newId(),
    wallId,
    kind,
    offset,
    width: size.width,
    height: size.height,
    sill: size.sill,
    hinge: 'a',
    swing: 'left',
  }
  return ok(
    withLayerOpenings(project, layer, [...layerStructure(project, layer).openings, opening]),
  )
}

/** Slides one of the layer's own openings along its wall. */
export function moveOpening(
  project: Project,
  openingId: string,
  along: Mm,
  layer: LayerRef = BASE_LAYER,
): ModelResult {
  const opening = layerStructure(project, layer).openings.find((o) => o.id === openingId)
  if (!opening) return fail('unknownElement')
  const plan = resolvePlan(project, layer)
  const wall = plan.walls.find((w) => w.id === opening.wallId)
  if (!wall) return fail('unknownElement')
  const offset = centredOffset(along, opening.width, wallLength(wall))
  if (overlaps(plan.openings, wall.id, offset, offset + opening.width, opening.id)) {
    return fail('openingOverlaps')
  }
  return ok(replaceOpenings(project, layer, [{ ...opening, offset }]))
}

export type OpeningPatch = Partial<
  Pick<Opening, 'kind' | 'width' | 'height' | 'sill' | 'hinge' | 'swing'>
>

/** Updates the listed openings that belong to the layer; other ids are ignored. */
export function updateOpenings(
  project: Project,
  ids: readonly string[],
  patch: OpeningPatch,
  layer: LayerRef = BASE_LAYER,
): ModelResult {
  if (patch.width !== undefined && !isPositiveInt(patch.width)) return fail('invalidValue')
  if (patch.height !== undefined && !isPositiveInt(patch.height)) return fail('invalidValue')
  if (patch.sill !== undefined && !isNonNegativeInt(patch.sill)) return fail('invalidValue')

  const selected = new Set(ids)
  const plan = resolvePlan(project, layer)
  const walls = new Map(plan.walls.map((w) => [w.id, w]))
  const updated: Opening[] = []
  for (const opening of layerStructure(project, layer).openings) {
    if (!selected.has(opening.id)) continue
    const wall = walls.get(opening.wallId)
    if (!wall) return fail('unknownElement')
    const len = wallLength(wall)
    const kind = patch.kind ?? opening.kind
    const kindDefaults = kind !== opening.kind ? OPENING_DEFAULTS[kind] : undefined
    const width = patch.width ?? opening.width
    if (width > len) return fail('openingDoesNotFit')
    updated.push({
      ...opening,
      kind,
      width,
      height: patch.height ?? kindDefaults?.height ?? opening.height,
      sill: patch.sill ?? kindDefaults?.sill ?? opening.sill,
      hinge: patch.hinge ?? opening.hinge,
      swing: patch.swing ?? opening.swing,
      offset: Math.min(opening.offset, Math.floor(len - width)),
    })
  }

  const byId = new Map(updated.map((o) => [o.id, o]))
  const standing = plan.openings.map((o) => byId.get(o.id) ?? o)
  for (const o of updated) {
    if (overlaps(standing, o.wallId, o.offset, o.offset + o.width, o.id)) {
      return fail('openingOverlaps')
    }
  }
  return ok(replaceOpenings(project, layer, updated))
}

function clampToWalls(openings: Opening[], walls: ReadonlyMap<string, Wall>): Opening[] {
  let changed = false
  const clamped = openings.map((o) => {
    const wall = walls.get(o.wallId)
    if (!wall) return o
    const offset = Math.min(o.offset, Math.max(0, Math.floor(wallLength(wall) - o.width)))
    if (offset === o.offset) return o
    changed = true
    return { ...o, offset }
  })
  return changed ? clamped : openings
}

/** After walls get shorter, pull openings back onto them: in the base and in every plan. */
export function clampOpeningOffsets(project: Project): Project {
  const baseWalls = new Map(project.base.walls.map((w) => [w.id, w]))
  const baseOpenings = clampToWalls(project.base.openings, baseWalls)
  let changed = baseOpenings !== project.base.openings
  const variants = project.variants.map((v) => {
    const walls = new Map(baseWalls)
    for (const w of v.walls) walls.set(w.id, w)
    const openings = clampToWalls(v.openings, walls)
    if (openings === v.openings) return v
    changed = true
    return { ...v, openings }
  })
  if (!changed) return project
  return { ...project, base: { ...project.base, openings: baseOpenings }, variants }
}

export function openingSegment(wall: Wall, opening: Opening): { start: Point; end: Point } {
  return {
    start: pointAlongWall(wall, opening.offset),
    end: pointAlongWall(wall, opening.offset + opening.width),
  }
}

/** The standing opening of the layer's plan under p. */
export function hitTestOpening(
  project: Project,
  p: Point,
  tolerance: number,
  layer: LayerRef = BASE_LAYER,
): Opening | null {
  const plan = resolvePlan(project, layer)
  const walls = new Map(plan.walls.map((w) => [w.id, w]))
  let best: Opening | null = null
  let bestDistance = Infinity
  for (const opening of plan.openings) {
    const wall = walls.get(opening.wallId)
    if (!wall) continue
    const { start, end } = openingSegment(wall, opening)
    const d = closestPointOnSegment(p, start, end).distance
    if (d <= wall.thickness / 2 + tolerance && d < bestDistance) {
      best = opening
      bestDistance = d
    }
  }
  return best
}
