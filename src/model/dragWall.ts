import { closestPointOnSegment, intersectLines, projectOnLine } from '../geometry/segment'
import {
  add,
  cross,
  distance,
  dot,
  leftNormal,
  normalize,
  pointsEqual,
  roundPoint,
  scale,
  sub,
  type Point,
} from '../geometry/vec'
import { findStandingWall, findVariant, replaceVariant, resolvePlan, type LayerRef } from './layers'
import { fail, ok, type ModelResult } from './result'
import { setRoomPolygon } from './rooms'
import type { Opening, Project, Variant, Wall } from './types'
import { wallDirection, wallLength } from './wallMath'

/** A wall end this close (mm) to another wall's end or centre line is attached to it. */
export const ATTACH_TOLERANCE = 1
/** A moved or stretched wall stays at least this long (mm). */
export const MIN_WALL_LENGTH = 10
/** Walls whose directions differ by less than this (sine of the angle) lie on one line. */
const SAME_LINE = 0.01
/** A wall must cross the dragged wall's line at least this steeply (sine) to slide or stretch. */
const ACROSS = 0.1

type End = 'a' | 'b'
const ENDS: readonly End[] = ['a', 'b']

interface Segment {
  a: Point
  b: Point
}

const near = (p: Point, q: Point): boolean => distance(p, q) <= ATTACH_TOLERANCE
/** p rests on the wall's centre line between its ends (a T), not at an end. */
const onMiddle = (p: Point, w: Segment): boolean =>
  closestPointOnSegment(p, w.a, w.b).distance <= ATTACH_TOLERANCE && !near(p, w.a) && !near(p, w.b)
/** p still rests on the wall after a move: on its line, and not past either end. */
function restsOn(p: Point, w: Segment): boolean {
  const { point, t } = projectOnLine(p, w.a, w.b)
  return t >= 0 && t <= 1 && distance(p, point) <= ATTACH_TOLERANCE
}
const sameLine = (d: Point, e: Point): boolean => Math.abs(cross(d, e)) < SAME_LINE

/** A wall end that moves with the drag, and where it goes per millimetre of shift. */
interface Node {
  at: Point
  velocity: Point
  /** Walls outside the run with an end here. */
  partners: { wall: Wall; end: End }[]
  /** Walls outside the run whose middle this end rests on. */
  hosts: Wall[]
  /** The line it slides along (a host's or partner's), or null when it moves freely. */
  line: Segment | null
  /** How far past this end a room corner on the run's face still counts: half the thickest partner. */
  reach: number
}

/** A wall outside the run with an end on a run wall's middle; that end moves along the wall. */
interface Dependent {
  wall: Wall
  end: End
  /** The run wall whose middle it rests on. */
  on: Wall
  velocity: Point
}

/** What a drag moves in one tab, worked out once from the walls as they stand. */
interface Layout {
  normal: Point
  run: Wall[]
  nodes: Node[]
  dependents: Dependent[]
}

/** The dragged wall and the walls that continue it in a straight line, joined end to end. */
function findRun(wall: Wall, walls: readonly Wall[], movable: (w: Wall) => boolean): Wall[] | null {
  const direction = wallDirection(wall)
  const run = [wall]
  for (let i = 0; i < run.length; i++) {
    const current = run[i]
    for (const other of walls) {
      if (run.includes(other)) continue
      const joined = ENDS.some((e) => ENDS.some((f) => near(current[e], other[f])))
      if (!joined || !sameLine(direction, wallDirection(other))) continue
      // A wall continuing the run that cannot move with it holds the run in place.
      if (!movable(other)) return null
      run.push(other)
    }
  }
  return run
}

/** Where a point moves per millimetre of shift when it slides along `direction`. */
function slideVelocity(normal: Point, direction: Point): Point | null {
  const k = dot(normal, direction)
  return Math.abs(k) < ACROSS ? null : scale(direction, 1 / k)
}

function nodesOf(run: readonly Wall[], walls: readonly Wall[], normal: Point): Node[] | null {
  const others = walls.filter((w) => !run.includes(w))
  const nodes: Node[] = []
  for (const wall of run) {
    for (const end of ENDS) {
      const at = wall[end]
      if (nodes.some((n) => near(n.at, at))) continue
      const partners = others.flatMap((w) =>
        ENDS.filter((f) => near(w[f], at)).map((f) => ({ wall: w, end: f })),
      )
      const hosts = others.filter((w) => onMiddle(at, w))
      const lines = [...partners.map((p) => wallDirection(p.wall)), ...hosts.map(wallDirection)]
      let velocity = normal
      if (lines.length > 0) {
        // Every wall here keeps its line, so they must all share one for the end to slide along.
        if (lines.some((d) => !sameLine(lines[0], d))) return null
        const v = slideVelocity(normal, lines[0])
        if (!v) return null
        velocity = v
      }
      const reach = Math.max(0, ...partners.map((p) => p.wall.thickness / 2))
      const line = hosts[0] ?? partners[0]?.wall ?? null
      nodes.push({ at, velocity, partners, hosts, line, reach })
    }
  }
  return nodes
}

function dependentsOf(
  run: readonly Wall[],
  walls: readonly Wall[],
  nodes: readonly Node[],
  normal: Point,
): Dependent[] | null {
  const dependents: Dependent[] = []
  for (const wall of walls) {
    if (run.includes(wall)) continue
    for (const end of ENDS) {
      const at = wall[end]
      const on = nodes.some((n) => near(n.at, at)) ? undefined : run.find((w) => onMiddle(at, w))
      if (!on) continue
      const velocity = slideVelocity(normal, wallDirection(wall))
      if (!velocity) return null
      dependents.push({ wall, end, on, velocity })
    }
  }
  return dependents
}

/** The wall's unit left normal: the direction a positive shift moves it. */
function normalOf(wall: Wall): Point {
  const n = leftNormal(wallDirection(wall))
  return { x: n.x + 0, y: n.y + 0 }
}

function layoutOf(
  wall: Wall,
  walls: readonly Wall[],
  movable: (w: Wall) => boolean,
): Layout | null {
  const run = findRun(wall, walls, movable)
  if (!run) return null
  const normal = normalOf(wall)
  const nodes = nodesOf(run, walls, normal)
  if (!nodes || nodes.some((node) => node.partners.some((p) => !movable(p.wall)))) return null
  const dependents = dependentsOf(run, walls, nodes, normal)
  if (!dependents || dependents.some((d) => !movable(d.wall))) return null
  return { normal, run, nodes, dependents }
}

/** The distance from p to the infinite line through the segment. */
const offLine = (p: Point, line: Segment): number =>
  distance(p, projectOnLine(p, line.a, line.b).point)

/**
 * A whole-millimetre point on (or within half a millimetre of) the line, near p: p projected onto
 * the line, then rounded to whichever neighbouring whole-millimetre point lies nearest the line.
 * Rounding each coordinate on its own could leave a point sliding along a slanted wall off it.
 */
function roundOnto(p: Point, line: Segment): Point {
  const q = projectOnLine(p, line.a, line.b).point
  const rounded = roundPoint(q)
  if (offLine(rounded, line) <= 0.5) return rounded
  const candidates = [Math.floor, Math.ceil].flatMap((fx) =>
    [Math.floor, Math.ceil].map((fy) => ({ x: fx(q.x) + 0, y: fy(q.y) + 0 })),
  )
  return candidates.reduce((best, c) => (offLine(c, line) < offLine(best, line) ? c : best))
}

/** Where a node goes: along its line (kept on it), or freely along the normal. */
const nodeTarget = (node: Node, shift: number): Point => {
  const ideal = add(node.at, scale(node.velocity, shift))
  return node.line ? roundOnto(ideal, node.line) : roundPoint(ideal)
}

/** Where a dependent's end goes: along its own line, kept on the moved run wall `on`. */
const dependentTarget = (at: Point, velocity: Point, on: Segment, shift: number): Point =>
  roundOnto(add(at, scale(velocity, shift)), on)

/** Moved walls by id. */
type Changes = Map<string, Wall>

function setEnd(changes: Changes, wall: Wall, end: End, to: Point): void {
  const current = changes.get(wall.id) ?? wall
  changes.set(wall.id, { ...current, [end]: to })
}

/** Whether nothing else is attached at this end of the wall. */
const isFreeEnd = (wall: Wall, end: End, walls: readonly Wall[]): boolean =>
  walls.every(
    (w) => w === wall || (!ENDS.some((f) => near(w[f], wall[end])) && !onMiddle(wall[end], w)),
  )

/** The walls of one tab after the drag: the run, its partners and dependents, extended hosts. */
function moveLayout(
  layout: Layout,
  walls: readonly Wall[],
  movable: (w: Wall) => boolean,
  shift: number,
): Changes {
  const changes: Changes = new Map()
  for (const node of layout.nodes) {
    const to = nodeTarget(node, shift)
    for (const wall of layout.run) {
      for (const end of ENDS) if (near(wall[end], node.at)) setEnd(changes, wall, end, to)
    }
    for (const p of node.partners) setEnd(changes, p.wall, p.end, to)
    for (const host of node.hosts) {
      // Past a free end of a wall that can stretch, that wall extends to follow.
      const { t } = projectOnLine(to, host.a, host.b)
      const end: End | null = t < 0 ? 'a' : t > 1 ? 'b' : null
      if (end && movable(host) && isFreeEnd(host, end, walls)) setEnd(changes, host, end, to)
    }
  }
  for (const d of layout.dependents) {
    const on = changes.get(d.on.id) ?? d.on
    setEnd(changes, d.wall, d.end, dependentTarget(d.wall[d.end], d.velocity, on, shift))
  }
  return changes
}

/**
 * Whether the moved walls still work (§2.3 of the design): no wall shorter than the minimum or
 * turned around, and every corner and T among the walls still joined.
 */
function wallsHold(walls: readonly Wall[], changes: Changes): boolean {
  const after = (w: Wall): Wall => changes.get(w.id) ?? w
  const holds = (y: Wall, z: Wall): boolean =>
    ENDS.every((f) => {
      const corner = ENDS.find((e) => near(y[f], z[e]))
      if (corner) return near(after(y)[f], after(z)[corner])
      return !onMiddle(y[f], z) || restsOn(after(y)[f], after(z))
    })
  for (const wall of walls) {
    const moved = changes.get(wall.id)
    if (!moved) continue
    if (wallLength(moved) < MIN_WALL_LENGTH) return false
    if (dot(wallDirection(moved), wallDirection(wall)) <= 0) return false
    if (walls.some((other) => other !== wall && (!holds(wall, other) || !holds(other, wall)))) {
      return false
    }
  }
  return true
}

/**
 * Openings keep their place along their walls: `offset' = offset + (a − a') · direction`. Null
 * when one no longer fits.
 */
function shiftOpenings(
  openings: readonly Opening[],
  before: ReadonlyMap<string, Wall>,
  changes: Changes,
): Opening[] | null {
  const next: Opening[] = []
  for (const o of openings) {
    const wall = before.get(o.wallId)
    const moved = changes.get(o.wallId)
    if (!wall || !moved) {
      next.push(o)
      continue
    }
    const offset = Math.round(o.offset + dot(sub(wall.a, moved.a), wallDirection(wall)))
    if (offset < 0 || offset + o.width > wallLength(moved) + 0.5) return null
    next.push(offset === o.offset ? o : { ...o, offset })
  }
  return next
}

/** Whether p lies on the infinite line through the segment, within the tolerance. */
const onLine = (p: Point, s: Segment): boolean =>
  distance(p, projectOnLine(p, s.a, s.b).point) <= ATTACH_TOLERANCE

/** Twice the signed area; its sign tells the outline's winding. */
const signedArea = (points: readonly Point[]): number =>
  points.reduce((sum, p, i) => sum + cross(p, points[(i + 1) % points.length]), 0)

/** Both faces of each run wall, reaching past its ends as far as the walls attached there. */
function facesOf(run: readonly Wall[], nodes: readonly Node[]): Segment[] {
  const reachAt = (p: Point) => nodes.find((n) => near(n.at, p))?.reach ?? 0
  return run.flatMap((w) => {
    const d = wallDirection(w)
    const a = sub(w.a, scale(d, reachAt(w.a)))
    const b = add(w.b, scale(d, reachAt(w.b)))
    const half = scale(leftNormal(d), w.thickness / 2)
    return [
      { a: add(a, half), b: add(b, half) },
      { a: sub(a, half), b: sub(b, half) },
    ]
  })
}

/**
 * The outline after the faces moved by `offset`: a corner on one of the faces slides along the
 * room's other edge at that corner (the one not running along the face) to the moved face.
 */
function followFaces(polygon: readonly Point[], faces: readonly Segment[], offset: Point): Point[] {
  return polygon.map((corner, i) => {
    const face = faces.find(
      (f) => closestPointOnSegment(corner, f.a, f.b).distance <= ATTACH_TOLERANCE,
    )
    if (!face) return corner
    const prev = polygon[(i + polygon.length - 1) % polygon.length]
    const next = polygon[(i + 1) % polygon.length]
    const other = onLine(next, face) ? prev : onLine(prev, face) ? next : null
    const moved = { a: add(face.a, offset), b: add(face.b, offset) }
    return (other && intersectLines(moved.a, moved.b, corner, other)) ?? add(corner, offset)
  })
}

/** The plan's rooms after the faces moved; fails when a room would collapse or turn over. */
function followRooms(
  project: Project,
  variantId: string,
  faces: readonly Segment[],
  offset: Point,
): ModelResult {
  const variant = findVariant(project, variantId)
  if (!variant || faces.length === 0) return ok(project)
  let next = project
  for (const room of variant.rooms) {
    const polygon = followFaces(room.polygon, faces, offset)
    if (polygon.every((p, i) => pointsEqual(p, room.polygon[i]))) continue
    if (signedArea(polygon) * signedArea(room.polygon) <= 0) return fail('invalidRoom')
    const result = setRoomPolygon(next, variantId, room.id, polygon)
    if (!result.ok) return result
    next = result.project
  }
  return ok(next)
}

const inner = (w: Wall): boolean => w.kind !== 'exterior'

/** A plan's standing walls before the drag: base walls it keeps, and its own. */
const standingIn = (project: Project, variant: Variant): Wall[] => [
  ...project.base.walls.filter((w) => !variant.demolishedBaseWallIds.includes(w.id)),
  ...variant.walls,
]

/**
 * In a plan, after structure walls moved in the Structure tab: the plan's own walls attached to
 * the run (where it stands in this plan) stretch with it. Null when one cannot, or when the moved
 * structure breaks one of the plan's corners or T's.
 */
function followInPlan(
  layout: Layout,
  standing: readonly Wall[],
  own: readonly Wall[],
  base: Changes,
  shift: number,
): Changes | null {
  const run = layout.run.filter((w) => standing.includes(w))
  const changes: Changes = new Map()
  for (const wall of own) {
    for (const end of ENDS) {
      const at = wall[end]
      const node = layout.nodes.find((n) => near(n.at, at))
      const on = node ? undefined : run.find((w) => onMiddle(at, w))
      if (node && run.some((w) => near(w.a, at) || near(w.b, at))) {
        // It keeps its line, so the corner must travel along that line.
        if (!inner(wall) || !sameLine(wallDirection(wall), normalize(node.velocity))) return null
        setEnd(changes, wall, end, nodeTarget(node, shift))
      } else if (on) {
        const velocity = slideVelocity(layout.normal, wallDirection(wall))
        if (!velocity || !inner(wall)) return null
        setEnd(changes, wall, end, dependentTarget(at, velocity, base.get(on.id) ?? on, shift))
      }
    }
  }
  return wallsHold(standing, new Map([...base, ...changes])) ? changes : null
}

/**
 * Drags an inner wall `shift` mm along its normal, with the walls that continue it in a straight
 * line (design 2026-12-06-drag-inner-walls). Attached walls stretch, a free-ended wall the run
 * rests on extends, openings keep their place, and rooms follow: in the tab's plan, or for
 * structure walls in every plan where they stand. Fails when the wall cannot be dragged
 * (`unknownElement`) or when this shift breaks a limit (`wallBlocked`, `openingDoesNotFit`,
 * `invalidRoom`).
 */
export function dragWall(
  project: Project,
  layer: LayerRef,
  wallId: string,
  shift: number,
): ModelResult {
  const plan = resolvePlan(project, layer)
  const wall = plan.walls.find((w) => w.id === wallId)
  if (!wall || !inner(wall) || !plan.ownWallIds.has(wallId)) return fail('unknownElement')
  const movable = (w: Wall): boolean => inner(w) && plan.ownWallIds.has(w.id)
  const layout = layoutOf(wall, plan.walls, movable)
  if (!layout) return fail('unknownElement')
  const s = Math.round(shift)
  const changes = moveLayout(layout, plan.walls, movable, s)
  if (!wallsHold(plan.walls, changes)) return fail('wallBlocked')
  const offset = scale(layout.normal, s)
  const before = new Map(plan.walls.map((w) => [w.id, w]))

  if (layer.kind === 'variant') {
    const variant = findVariant(project, layer.variantId)
    if (!variant) return fail('unknownElement')
    const openings = shiftOpenings(variant.openings, before, changes)
    if (!openings) return fail('openingDoesNotFit')
    const walls = variant.walls.map((w) => changes.get(w.id) ?? w)
    const moved = replaceVariant(project, { ...variant, walls, openings })
    return followRooms(moved, variant.id, facesOf(layout.run, layout.nodes), offset)
  }

  const baseOpenings = shiftOpenings(project.base.openings, before, changes)
  if (!baseOpenings) return fail('openingDoesNotFit')
  let next: Project = {
    ...project,
    base: { walls: project.base.walls.map((w) => changes.get(w.id) ?? w), openings: baseOpenings },
  }
  // Every plan, also where the run is demolished: stretched structure walls can carry its openings
  // and its own walls. Rooms follow only the run walls that stand in the plan.
  for (const variant of project.variants) {
    const standing = standingIn(project, variant)
    const run = layout.run.filter((w) => standing.includes(w))
    const own = followInPlan(layout, standing, variant.walls, changes, s)
    if (!own) return fail('wallBlocked')
    const all: Changes = new Map([...changes, ...own])
    const planBefore = new Map(standing.map((w) => [w.id, w]))
    const openings = shiftOpenings(variant.openings, planBefore, all)
    if (!openings) return fail('openingDoesNotFit')
    const walls = variant.walls.map((w) => own.get(w.id) ?? w)
    next = replaceVariant(next, { ...variant, walls, openings })
    const followed = followRooms(next, variant.id, facesOf(run, layout.nodes), offset)
    if (!followed.ok) return followed
    next = followed.project
  }
  return ok(next)
}

/**
 * The direction an inner wall drags in (its unit left normal), or null when it cannot be dragged:
 * not an inner wall the tab can edit, or held in place so that it cannot move a millimetre either
 * way.
 */
export function wallDrag(
  project: Project,
  layer: LayerRef,
  wallId: string,
): { normal: Point } | null {
  const wall = findStandingWall(project, layer, wallId)
  if (!wall) return null
  if (!dragWall(project, layer, wallId, 1).ok && !dragWall(project, layer, wallId, -1).ok) {
    return null
  }
  return { normal: normalOf(wall) }
}

/**
 * The whole-millimetre shift nearest `to` that works, between `from` (which works) and `to`. A
 * drag past a limit waits at the limit instead of jumping back.
 */
export function furthestShift(
  project: Project,
  layer: LayerRef,
  wallId: string,
  from: number,
  to: number,
): number {
  const works = (s: number): boolean => dragWall(project, layer, wallId, s).ok
  const target = Math.round(to)
  if (works(target)) return target
  let good = from
  let bad = target
  while (Math.abs(bad - good) > 1) {
    const mid = Math.round((good + bad) / 2)
    if (works(mid)) good = mid
    else bad = mid
  }
  return good
}
