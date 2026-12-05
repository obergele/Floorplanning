import { closestPointOnSegment } from '../geometry/segment'
import { add, distance, normalize, scale, sub, type Point } from '../geometry/vec'

interface Ends {
  a: Point
  b: Point
}

export const wallLength = (w: Ends): number => distance(w.a, w.b)

export const wallDirection = (w: Ends): Point => normalize(sub(w.b, w.a))

export const pointAlongWall = (w: Ends, along: number): Point =>
  add(w.a, scale(wallDirection(w), along))

/** Distance from the wall's point a to the projection of p, clamped to the wall. */
export const alongWall = (w: Ends, p: Point): number =>
  closestPointOnSegment(p, w.a, w.b).t * wallLength(w)
