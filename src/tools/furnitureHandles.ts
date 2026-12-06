import { boxToWorld, worldToBox, type OrientedBox } from '../geometry/orientedBox'
import { sub, type Point } from '../geometry/vec'

export type BoxSide = 'back' | 'right' | 'front' | 'left'

export const BOX_SIDES: readonly BoxSide[] = ['back', 'right', 'front', 'left']

/** The middle of a side, in box-local coordinates. */
function sideMiddle(box: OrientedBox, side: BoxSide): Point {
  switch (side) {
    case 'back':
      return { x: box.width / 2, y: 0 }
    case 'right':
      return { x: box.width, y: box.depth / 2 }
    case 'front':
      return { x: box.width / 2, y: box.depth }
    case 'left':
      return { x: 0, y: box.depth / 2 }
  }
}

/** Where the resize handle of a side sits in the plan. */
export const sideHandle = (box: OrientedBox, side: BoxSide): Point =>
  boxToWorld(box, sideMiddle(box, side))

/** The turning handle: `offset` millimetres in front of the middle of the front edge. */
export const rotateHandle = (box: OrientedBox, offset: number): Point =>
  boxToWorld(box, { x: box.width / 2, y: box.depth + offset })

/** The angle that turns the box so that its front faces p (degrees, not normalised). */
export function rotationToward(box: OrientedBox, p: Point): number {
  const v = sub(p, box.center)
  return (Math.atan2(-v.x, v.y) * 180) / Math.PI + 0
}

export interface Resized {
  center: Point
  width: number
  depth: number
}

/**
 * The box after dragging the handle of `side` to p: that side follows the pointer along the box's
 * axis, the opposite side stays where it is, and the size is whole millimetres, at least
 * `minSize`.
 */
export function resizeToward(box: OrientedBox, side: BoxSide, p: Point, minSize: number): Resized {
  const local = worldToBox(box, p)
  const { width: w, depth: d } = box
  switch (side) {
    case 'right': {
      const width = Math.max(minSize, Math.round(local.x))
      return { center: boxToWorld(box, { x: width / 2, y: d / 2 }), width, depth: d }
    }
    case 'left': {
      const width = Math.max(minSize, Math.round(w - local.x))
      return { center: boxToWorld(box, { x: w - width / 2, y: d / 2 }), width, depth: d }
    }
    case 'front': {
      const depth = Math.max(minSize, Math.round(local.y))
      return { center: boxToWorld(box, { x: w / 2, y: depth / 2 }), width: w, depth }
    }
    case 'back': {
      const depth = Math.max(minSize, Math.round(d - local.y))
      return { center: boxToWorld(box, { x: w / 2, y: d - depth / 2 }), width: w, depth }
    }
  }
}
