import { closestPointOnSegment } from './segment'
import { distance, type Point } from './vec'
import type { WallLike } from './wallShape'

/** The wall closest to p, if p lies within half its thickness plus the tolerance. */
export function hitTestWall<W extends WallLike>(
  p: Point,
  walls: readonly W[],
  tolerance: number,
): W | null {
  let best: W | null = null
  let bestDistance = Infinity
  for (const wall of walls) {
    const d = closestPointOnSegment(p, wall.a, wall.b).distance
    if (d <= wall.thickness / 2 + tolerance && d < bestDistance) {
      best = wall
      bestDistance = d
    }
  }
  return best
}

export function nearestPoint(
  p: Point,
  candidates: readonly Point[],
  tolerance: number,
): Point | null {
  let best: Point | null = null
  let bestDistance = tolerance
  for (const c of candidates) {
    const d = distance(p, c)
    if (d <= bestDistance) {
      best = c
      bestDistance = d
    }
  }
  return best
}

export interface Rect {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export const rectFromPoints = (p: Point, q: Point): Rect => ({
  minX: Math.min(p.x, q.x),
  minY: Math.min(p.y, q.y),
  maxX: Math.max(p.x, q.x),
  maxY: Math.max(p.y, q.y),
})

export const rectContains = (r: Rect, p: Point): boolean =>
  p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY
