import { closestPointOnSegment, intersectLines, projectOnLine } from '../geometry/segment'
import {
  add,
  cross,
  distance,
  dot,
  leftNormal,
  pointsEqual,
  roundPoint,
  scale,
  sub,
  type Point,
} from '../geometry/vec'
import { layerStructure, resolvePlan, withLayerStructure, type LayerRef } from './layers'
import { clampOpeningOffsets } from './openings'
import { fail, ok, type ModelResult } from './result'
import { setRoomPolygon } from './rooms'
import type { Project, Wall } from './types'
import { wallDirection, wallLength } from './wallMath'

/** A wall end this close (mm) to another wall's centre line rests on that wall. */
export const ATTACH_TOLERANCE = 1

/** How a wall can slide: by a shift in mm along its unit `normal`, from `min` to `max`. */
export interface SlideRange {
  normal: Point
  min: number
  max: number
}

interface Slide extends SlideRange {
  wall: Wall
  /** The walls its ends a and b rest on. */
  hosts: [Wall, Wall]
}

interface Segment {
  a: Point
  b: Point
}

/** Whether p lies on the segment (a wall's centre line, or a face), within the tolerance. */
const onSegment = (p: Point, s: Segment): boolean =>
  closestPointOnSegment(p, s.a, s.b).distance <= ATTACH_TOLERANCE

/** Whether p lies on the infinite line through the segment, within the tolerance. */
const onLine = (p: Point, s: Segment): boolean =>
  distance(p, projectOnLine(p, s.a, s.b).point) <= ATTACH_TOLERANCE

/** The one wall an end rests on, at an angle to the sliding wall; null if none or several. */
function hostOf(end: Point, wall: Wall, others: readonly Wall[]): Wall | null {
  const direction = wallDirection(wall)
  const hosts = others.filter(
    (w) => onSegment(end, w) && Math.abs(cross(direction, wallDirection(w))) > 0.1,
  )
  return hosts.length === 1 ? hosts[0] : null
}

function setUp(project: Project, layer: LayerRef, wallId: string): Slide | null {
  const plan = resolvePlan(project, layer)
  const wall = plan.walls.find((w) => w.id === wallId)
  if (!wall || wall.kind !== 'partition' || !plan.ownWallIds.has(wall.id)) return null
  const others = plan.walls.filter((w) => w.id !== wall.id)
  // A wall ending on this one would be left behind: one in this tab, or for a base wall, a plan's
  // own wall in any plan where it stands.
  const planWalls =
    layer.kind === 'base'
      ? project.variants
          .filter((v) => !v.demolishedBaseWallIds.includes(wallId))
          .flatMap((v) => v.walls)
      : []
  const endsOnIt = (w: Wall) => onSegment(w.a, wall) || onSegment(w.b, wall)
  if (others.some(endsOnIt) || planWalls.some(endsOnIt)) return null
  const hostA = hostOf(wall.a, wall, others)
  const hostB = hostOf(wall.b, wall, others)
  if (!hostA || !hostB) return null
  const n = leftNormal(wallDirection(wall))
  const normal = { x: n.x + 0, y: n.y + 0 }
  let min = -Infinity
  let max = Infinity
  for (const [end, host] of [
    [wall.a, hostA],
    [wall.b, hostB],
  ] as const) {
    // Shifting the wall by s moves this end along its host by s / (normal · host direction),
    // which changes the end's position on the host (0 to 1) by s / k.
    const k = dot(normal, wallDirection(host)) * wallLength(host)
    const t = projectOnLine(end, host.a, host.b).t
    const limits = [-t * k, (1 - t) * k]
    min = Math.max(min, Math.min(...limits))
    max = Math.min(max, Math.max(...limits))
  }
  return min <= max ? { wall, hosts: [hostA, hostB], normal, min, max } : null
}

/**
 * Whether and how far a wall can slide (decision 16): a partition of the tab's own walls whose
 * ends each rest on one other standing wall, crossing it, and on which no other wall ends (for a
 * structure wall, in any plan where it stands).
 */
export function slideRange(project: Project, layer: LayerRef, wallId: string): SlideRange | null {
  const slide = setUp(project, layer, wallId)
  return slide && { normal: slide.normal, min: slide.min, max: slide.max }
}

/** Twice the signed area; its sign tells the outline's winding. */
const signedArea = (points: readonly Point[]): number =>
  points.reduce((sum, p, i) => sum + cross(p, points[(i + 1) % points.length]), 0)

/**
 * The outline after the faces moved by `offset`: a corner on one of the faces slides along the
 * room's other edge at that corner (the one not running along the face) to the moved face.
 */
function followFaces(polygon: readonly Point[], faces: readonly Segment[], offset: Point): Point[] {
  return polygon.map((corner, i) => {
    const face = faces.find((f) => onSegment(corner, f))
    if (!face) return corner
    const prev = polygon[(i + polygon.length - 1) % polygon.length]
    const next = polygon[(i + 1) % polygon.length]
    const other = onLine(next, face) ? prev : onLine(prev, face) ? next : null
    const moved = { a: add(face.a, offset), b: add(face.b, offset) }
    return (other && intersectLines(moved.a, moved.b, corner, other)) ?? add(corner, offset)
  })
}

/**
 * Slides a wall by `shift` mm along its normal, clamped to slideRange. Each end moves along the
 * wall it rests on; the wall's openings stay on it; room corners on either face of the old wall
 * follow the moved face, in the tab's plan, or for a base wall in every plan where it stands.
 */
export function slideWall(
  project: Project,
  layer: LayerRef,
  wallId: string,
  shift: number,
): ModelResult {
  const slide = setUp(project, layer, wallId)
  if (!slide) return fail('unknownElement')
  const { wall, hosts, normal } = slide
  const s = Math.min(slide.max, Math.max(slide.min, shift))
  const along = (end: Point, host: Wall): Point => {
    const direction = wallDirection(host)
    return roundPoint(add(end, scale(direction, s / dot(normal, direction))))
  }
  const slid: Wall = { ...wall, a: along(wall.a, hosts[0]), b: along(wall.b, hosts[1]) }
  const own = layerStructure(project, layer)
  let next = clampOpeningOffsets(
    withLayerStructure(project, layer, {
      ...own,
      walls: own.walls.map((w) => (w.id === wallId ? slid : w)),
    }),
  )

  const half = scale(normal, wall.thickness / 2)
  const faces: Segment[] = [
    { a: add(wall.a, half), b: add(wall.b, half) },
    { a: sub(wall.a, half), b: sub(wall.b, half) },
  ]
  const offset = scale(normal, s)
  const plans =
    layer.kind === 'base'
      ? next.variants.filter((v) => !v.demolishedBaseWallIds.includes(wallId))
      : next.variants.filter((v) => v.id === layer.variantId)
  for (const variant of plans) {
    for (const room of variant.rooms) {
      const polygon = followFaces(room.polygon, faces, offset)
      if (polygon.every((p, i) => pointsEqual(p, room.polygon[i]))) continue
      if (signedArea(polygon) * signedArea(room.polygon) <= 0) return fail('invalidRoom')
      const result = setRoomPolygon(next, variant.id, room.id, polygon)
      if (!result.ok) return result
      next = result.project
    }
  }
  return ok(next)
}
