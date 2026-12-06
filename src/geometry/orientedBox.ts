import type { Rect } from './hitTest'
import { add, rotate, sub, type Point } from './vec'

/**
 * A rectangle turned around its centre, such as a piece of furniture. In box-local coordinates
 * the origin is the back-left corner, x runs along the back edge (width) and y from the back edge
 * to the front (depth). `rotationDeg` turns the box clockwise on screen; at 0° the back edge is
 * at the top.
 */
export interface OrientedBox {
  center: Point
  width: number
  depth: number
  rotationDeg: number
}

export const boxToWorld = (box: OrientedBox, local: Point): Point =>
  add(
    box.center,
    rotate({ x: local.x - box.width / 2, y: local.y - box.depth / 2 }, box.rotationDeg),
  )

export function worldToBox(box: OrientedBox, p: Point): Point {
  const v = rotate(sub(p, box.center), -box.rotationDeg)
  return { x: v.x + box.width / 2, y: v.y + box.depth / 2 }
}

/** Back-left, back-right, front-right, front-left. */
export const boxCorners = (box: OrientedBox): Point[] =>
  [
    { x: 0, y: 0 },
    { x: box.width, y: 0 },
    { x: box.width, y: box.depth },
    { x: 0, y: box.depth },
  ].map((corner) => boxToWorld(box, corner))

/** Whether p lies inside the box or within `margin` of it. */
export function pointInBox(box: OrientedBox, p: Point, margin = 0): boolean {
  const local = worldToBox(box, p)
  return (
    local.x >= -margin &&
    local.x <= box.width + margin &&
    local.y >= -margin &&
    local.y <= box.depth + margin
  )
}

export function boxBounds(box: OrientedBox): Rect {
  const corners = boxCorners(box)
  const xs = corners.map((c) => c.x)
  const ys = corners.map((c) => c.y)
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  }
}
