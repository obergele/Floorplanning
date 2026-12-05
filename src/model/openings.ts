import { closestPointOnSegment } from '../geometry/segment'
import type { Point } from '../geometry/vec'
import { OPENING_DEFAULTS } from './defaults'
import type { IdGen } from './ids'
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

function replaceOpenings(project: Project, replacements: readonly Opening[]): Project {
  const byId = new Map(replacements.map((o) => [o.id, o]))
  return {
    ...project,
    base: { ...project.base, openings: project.base.openings.map((o) => byId.get(o.id) ?? o) },
  }
}

export function addOpening(
  project: Project,
  wallId: string,
  kind: OpeningKind,
  along: Mm,
  newId: IdGen,
): ModelResult {
  const wall = findBaseWall(project, wallId)
  if (!wall) return fail('unknownElement')
  const len = wallLength(wall)
  const defaults = OPENING_DEFAULTS[kind]
  if (defaults.width > len) return fail('openingDoesNotFit')
  const offset = centredOffset(along, defaults.width, len)
  if (overlaps(project.base.openings, wallId, offset, offset + defaults.width)) {
    return fail('openingOverlaps')
  }
  const opening: Opening = {
    id: newId(),
    wallId,
    kind,
    offset,
    width: defaults.width,
    height: defaults.height,
    sill: defaults.sill,
    hinge: 'a',
    swing: 'left',
  }
  return ok({
    ...project,
    base: { ...project.base, openings: [...project.base.openings, opening] },
  })
}

export function moveOpening(project: Project, openingId: string, along: Mm): ModelResult {
  const opening = project.base.openings.find((o) => o.id === openingId)
  const wall = opening && findBaseWall(project, opening.wallId)
  if (!opening || !wall) return fail('unknownElement')
  const offset = centredOffset(along, opening.width, wallLength(wall))
  if (overlaps(project.base.openings, wall.id, offset, offset + opening.width, opening.id)) {
    return fail('openingOverlaps')
  }
  return ok(replaceOpenings(project, [{ ...opening, offset }]))
}

export type OpeningPatch = Partial<
  Pick<Opening, 'kind' | 'width' | 'height' | 'sill' | 'hinge' | 'swing'>
>

export function updateOpenings(
  project: Project,
  ids: readonly string[],
  patch: OpeningPatch,
): ModelResult {
  if (patch.width !== undefined && !isPositiveInt(patch.width)) return fail('invalidValue')
  if (patch.height !== undefined && !isPositiveInt(patch.height)) return fail('invalidValue')
  if (patch.sill !== undefined && !isNonNegativeInt(patch.sill)) return fail('invalidValue')

  const selected = new Set(ids)
  const updated: Opening[] = []
  for (const opening of project.base.openings) {
    if (!selected.has(opening.id)) continue
    const wall = findBaseWall(project, opening.wallId)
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

  const next = replaceOpenings(project, updated)
  for (const o of updated) {
    if (overlaps(next.base.openings, o.wallId, o.offset, o.offset + o.width, o.id)) {
      return fail('openingOverlaps')
    }
  }
  return ok(next)
}

/** After a wall gets shorter, pull its openings back so they stay on the wall. */
export function clampOpeningOffsets(project: Project): Project {
  const walls = new Map(project.base.walls.map((w) => [w.id, w]))
  let changed = false
  const openings = project.base.openings.map((o) => {
    const wall = walls.get(o.wallId)
    if (!wall) return o
    const offset = Math.min(o.offset, Math.max(0, Math.floor(wallLength(wall) - o.width)))
    if (offset === o.offset) return o
    changed = true
    return { ...o, offset }
  })
  return changed ? { ...project, base: { ...project.base, openings } } : project
}

export function openingSegment(wall: Wall, opening: Opening): { start: Point; end: Point } {
  return {
    start: pointAlongWall(wall, opening.offset),
    end: pointAlongWall(wall, opening.offset + opening.width),
  }
}

export function hitTestOpening(project: Project, p: Point, tolerance: number): Opening | null {
  let best: Opening | null = null
  let bestDistance = Infinity
  for (const opening of project.base.openings) {
    const wall = findBaseWall(project, opening.wallId)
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
