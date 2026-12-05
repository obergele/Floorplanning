import { snapPoint, type SnapResult } from '../geometry/snap'
import type { Point } from '../geometry/vec'
import { WALL_THICKNESS } from '../model/defaults'
import type { Wall } from '../model/types'
import type { WallSpec } from '../model/walls'
import { pxToModel, SNAP_TOLERANCE_PX, type ToolContext } from './types'

export interface SnapRequest {
  anchor?: Point
  altKey: boolean
  exclude?: (wall: Wall) => boolean
}

export function snapFor(ctx: ToolContext, raw: Point, request: SnapRequest): SnapResult {
  const exclude = request.exclude
  const walls = exclude ? ctx.project.base.walls.filter((w) => !exclude(w)) : ctx.project.base.walls
  return snapPoint(raw, {
    segments: walls,
    anchor: request.anchor,
    tolerance: pxToModel(SNAP_TOLERANCE_PX, ctx.zoom),
    enabled: !request.altKey,
  })
}

/** New walls use the wall type chosen in the toolbar and the project's default height. */
export function wallSpecFor(ctx: ToolContext): WallSpec {
  return {
    kind: ctx.wallKind,
    thickness: WALL_THICKNESS[ctx.wallKind],
    height: ctx.project.defaultWallHeight,
  }
}
