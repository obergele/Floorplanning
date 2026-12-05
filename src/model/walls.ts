import { pointsEqual, roundPoint, type Point } from '../geometry/vec'
import type { IdGen } from './ids'
import { clampOpeningOffsets } from './openings'
import { fail, isPositiveInt, ok, type ModelResult } from './result'
import type { Mm, Opening, Project, Unit, Wall, WallKind } from './types'

export interface WallSpec {
  kind: WallKind
  thickness: Mm
  height: Mm
}

export type WallPatch = Partial<Pick<Wall, 'kind' | 'thickness' | 'height'>>

const validSpec = (spec: WallSpec): boolean =>
  isPositiveInt(spec.thickness) && isPositiveInt(spec.height)

const withBaseWalls = (project: Project, walls: Wall[]): Project => ({
  ...project,
  base: { ...project.base, walls },
})

export function addWall(
  project: Project,
  a: Point,
  b: Point,
  spec: WallSpec,
  newId: IdGen,
): ModelResult {
  const start = roundPoint(a)
  const end = roundPoint(b)
  if (pointsEqual(start, end)) return fail('zeroLengthWall')
  if (!validSpec(spec)) return fail('invalidValue')
  const wall: Wall = { id: newId(), a: start, b: end, ...spec }
  return ok(withBaseWalls(project, [...project.base.walls, wall]))
}

export function addRectangle(
  project: Project,
  c1: Point,
  c2: Point,
  spec: WallSpec,
  newId: IdGen,
): ModelResult {
  const p = roundPoint(c1)
  const q = roundPoint(c2)
  if (p.x === q.x || p.y === q.y) return fail('degenerateRectangle')
  if (!validSpec(spec)) return fail('invalidValue')
  const corners: Point[] = [p, { x: q.x, y: p.y }, q, { x: p.x, y: q.y }]
  const walls: Wall[] = corners.map((corner, i) => ({
    id: newId(),
    a: corner,
    b: corners[(i + 1) % 4],
    ...spec,
  }))
  return ok(withBaseWalls(project, [...project.base.walls, ...walls]))
}

export function updateWalls(
  project: Project,
  ids: readonly string[],
  patch: WallPatch,
): ModelResult {
  if (patch.thickness !== undefined && !isPositiveInt(patch.thickness)) return fail('invalidValue')
  if (patch.height !== undefined && !isPositiveInt(patch.height)) return fail('invalidValue')
  const selected = new Set(ids)
  // A key given as undefined means "no change", not "clear the value".
  const changes = Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as WallPatch
  const update = (w: Wall): Wall => (selected.has(w.id) ? { ...w, ...changes } : w)
  return ok({
    ...project,
    base: { ...project.base, walls: project.base.walls.map(update) },
    variants: project.variants.map((v) => ({ ...v, walls: v.walls.map(update) })),
  })
}

/** Moves every base wall end that lies exactly at `from`, so joined walls stay joined. */
export function moveWallEndpoint(project: Project, from: Point, to: Point): ModelResult {
  const target = roundPoint(to)
  let moved = false
  const walls = project.base.walls.map((w) => {
    const atA = pointsEqual(w.a, from)
    const atB = pointsEqual(w.b, from)
    if (!atA && !atB) return w
    moved = true
    return { ...w, a: atA ? target : w.a, b: atB ? target : w.b }
  })
  if (!moved) return fail('unknownElement')
  if (walls.some((w) => pointsEqual(w.a, w.b))) return fail('zeroLengthWall')
  return ok(clampOpeningOffsets(withBaseWalls(project, walls)))
}

const withoutEntrance = (unit: Unit): Unit => ({ id: unit.id, name: unit.name, color: unit.color })

/** Deletes walls and openings by id. Openings on deleted walls go too, as do references to them. */
export function deleteElements(project: Project, ids: readonly string[]): ModelResult {
  const doomed = new Set(ids)
  const allWalls = [...project.base.walls, ...project.variants.flatMap((v) => v.walls)]
  const removedWalls = new Set(allWalls.filter((w) => doomed.has(w.id)).map((w) => w.id))
  const keep = (o: Opening): boolean => !doomed.has(o.id) && !removedWalls.has(o.wallId)
  const allOpenings = [...project.base.openings, ...project.variants.flatMap((v) => v.openings)]
  const removedOpenings = new Set(allOpenings.filter((o) => !keep(o)).map((o) => o.id))

  return ok({
    ...project,
    base: {
      walls: project.base.walls.filter((w) => !removedWalls.has(w.id)),
      openings: project.base.openings.filter(keep),
    },
    variants: project.variants.map((v) => ({
      ...v,
      walls: v.walls.filter((w) => !removedWalls.has(w.id)),
      openings: v.openings.filter(keep),
      demolishedBaseWallIds: v.demolishedBaseWallIds.filter((id) => !removedWalls.has(id)),
      demolishedBaseOpeningIds: v.demolishedBaseOpeningIds.filter((id) => !removedOpenings.has(id)),
      units: v.units.map((u) =>
        u.entranceOpeningId !== undefined && removedOpenings.has(u.entranceOpeningId)
          ? withoutEntrance(u)
          : u,
      ),
    })),
  })
}

/** Sets every wall (base and all variants) and the project default to `height`. */
export function applyHeightToAllWalls(project: Project, height: Mm): ModelResult {
  if (!isPositiveInt(height)) return fail('invalidValue')
  const setHeight = (w: Wall): Wall => ({ ...w, height })
  return ok({
    ...project,
    defaultWallHeight: height,
    base: { ...project.base, walls: project.base.walls.map(setHeight) },
    variants: project.variants.map((v) => ({ ...v, walls: v.walls.map(setHeight) })),
  })
}
