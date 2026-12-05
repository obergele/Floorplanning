import { add, cross, distance, dot, length, scale, sub, type Point } from './vec'

export interface Projection {
  point: Point
  /** 0 at a, 1 at b; outside [0, 1] beyond the end points. */
  t: number
}

export interface ClosestPoint extends Projection {
  distance: number
}

/** Projects p onto the infinite line through a and b. A degenerate line returns a. */
export function projectOnLine(p: Point, a: Point, b: Point): Projection {
  const ab = sub(b, a)
  const len2 = dot(ab, ab)
  if (len2 === 0) return { point: a, t: 0 }
  const t = dot(sub(p, a), ab) / len2
  return { point: add(a, scale(ab, t)), t }
}

/** Closest point to p on the segment a–b. */
export function closestPointOnSegment(p: Point, a: Point, b: Point): ClosestPoint {
  const t = Math.min(1, Math.max(0, projectOnLine(p, a, b).t))
  const point = add(a, scale(sub(b, a), t))
  return { point, t, distance: distance(p, point) }
}

/** Intersection of the infinite lines a1–a2 and b1–b2, or null when they are (nearly) parallel. */
export function intersectLines(a1: Point, a2: Point, b1: Point, b2: Point): Point | null {
  const r = sub(a2, a1)
  const s = sub(b2, b1)
  const denom = cross(r, s)
  if (denom === 0 || Math.abs(denom) < 1e-9 * length(r) * length(s)) return null
  const t = cross(sub(b1, a1), s) / denom
  return add(a1, scale(r, t))
}
