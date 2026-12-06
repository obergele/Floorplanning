import { snapToWallFace, type Pose } from '../geometry/furnitureSnap'
import { snapPoint, type SnapResult, type SnapSegment } from '../geometry/snap'
import type { Point } from '../geometry/vec'
import { wallFaces, wallPolygon } from '../geometry/wallShape'
import { WALL_THICKNESS } from '../model/defaults'
import { rotateFurniture } from '../model/furniture'
import { resolvePlan } from '../model/layers'
import type { Wall } from '../model/types'
import { deleteElements, type WallSpec } from '../model/walls'
import { pxToModel, SNAP_TOLERANCE_PX, type ToolContext, type ToolKey } from './types'

export interface SnapRequest {
  anchor?: Point
  altKey: boolean
  exclude?: (wall: Wall) => boolean
}

/** Snaps to the walls that stand in the active tab: in a plan, base walls not demolished plus its own. */
export function snapFor(ctx: ToolContext, raw: Point, request: SnapRequest): SnapResult {
  const standing = resolvePlan(ctx.project, ctx.layer).walls
  const exclude = request.exclude
  const walls = exclude ? standing.filter((w) => !exclude(w)) : standing
  return snapPoint(raw, {
    segments: walls,
    anchor: request.anchor,
    tolerance: pxToModel(SNAP_TOLERANCE_PX, ctx.zoom),
    enabled: !request.altKey,
  })
}

export interface RoomSnapRequest {
  anchor?: Point
  altKey: boolean
  /** A room whose edges are no snap target, e.g. the one whose corner is being dragged. */
  excludeRoomId?: string
  /** More segments to snap to, e.g. the edges of an outline being drawn. */
  extra?: readonly SnapSegment[]
}

const edgesOf = (points: readonly Point[]): SnapSegment[] =>
  points.map((a, i) => ({ a, b: points[(i + 1) % points.length] }))

/**
 * Snapping for room corners. Rooms reach the inner faces of walls, so corners snap to the edges of
 * the standing walls' footprints rather than to their centre lines, and to the plan's other rooms.
 */
export function snapRoomPoint(ctx: ToolContext, raw: Point, request: RoomSnapRequest): SnapResult {
  const plan = resolvePlan(ctx.project, ctx.layer)
  const faces = plan.walls.flatMap((w) => edgesOf(wallPolygon(w, plan.walls)))
  const roomEdges = plan.rooms
    .filter((r) => r.id !== request.excludeRoomId)
    .flatMap((r) => edgesOf(r.polygon))
  return snapPoint(raw, {
    segments: [...faces, ...roomEdges, ...(request.extra ?? [])],
    anchor: request.anchor,
    tolerance: pxToModel(SNAP_TOLERANCE_PX, ctx.zoom),
    enabled: !request.altKey,
  })
}

/** The plan the tool edits, or null in the Structure tab. */
export function variantIdOf(ctx: ToolContext): string | null {
  return ctx.layer.kind === 'variant' ? ctx.layer.variantId : null
}

/**
 * The keys that edit the selection, in the Select tool and in the Furniture tool while nothing is
 * armed: R turns the selected furniture a quarter turn, and Delete or Backspace deletes the
 * selection. False when the key is not one of these or has nothing to act on.
 */
export function selectionKeyDown(e: ToolKey, ctx: ToolContext): boolean {
  if (e.key === 'r' || e.key === 'R') {
    const variantId = variantIdOf(ctx)
    const ids = resolvePlan(ctx.project, ctx.layer)
      .furniture.filter((f) => ctx.selection.includes(f.id))
      .map((f) => f.id)
    if (!variantId || ids.length === 0) return false
    ctx.apply((p) => rotateFurniture(p, variantId, ids, 90))
    return true
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.selection.length > 0) {
    const ids = [...ctx.selection]
    if (ctx.apply((p) => deleteElements(p, ids))) ctx.setSelection([])
    return true
  }
  return false
}

/** New walls use the wall type chosen in the toolbar and the project's default height. */
export function wallSpecFor(ctx: ToolContext): WallSpec {
  return {
    kind: ctx.wallKind,
    thickness: WALL_THICKNESS[ctx.wallKind],
    height: ctx.project.defaultWallHeight,
  }
}

/**
 * Where an item put down at `point` ends up: flush against a nearby wall face of the active tab
 * with its back to the wall (decision 5), or, away from walls or with Alt held, at the point with
 * `rotationDeg`.
 */
export function furniturePose(
  ctx: ToolContext,
  point: Point,
  rotationDeg: number,
  depth: number,
  altKey: boolean,
): Pose {
  if (!altKey) {
    const faces = wallFaces(resolvePlan(ctx.project, ctx.layer).walls)
    const snapped = snapToWallFace(point, depth, faces, pxToModel(SNAP_TOLERANCE_PX, ctx.zoom))
    if (snapped) return snapped
  }
  return { center: point, rotationDeg }
}
