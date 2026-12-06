import { cross, pointsEqual, sub, type Point } from './vec'

/** Twice the signed shoelace area. Its sign depends on the winding direction. */
function doubleSignedArea(points: readonly Point[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    sum += cross(points[i], points[(i + 1) % points.length])
  }
  return sum
}

/** Area enclosed by the outline, in square model units (mm²). Winding direction does not matter. */
export function polygonArea(points: readonly Point[]): number {
  if (points.length < 3) return 0
  return Math.abs(doubleSignedArea(points)) / 2
}

/**
 * Area-weighted centre of the outline. If the outline has no area, the average of its corners;
 * an empty outline gives the origin.
 */
export function polygonCentroid(points: readonly Point[]): Point {
  if (points.length === 0) return { x: 0, y: 0 }
  // Work relative to the first corner, so large coordinates keep their precision.
  const origin = points[0]
  const local = points.map((p) => sub(p, origin))
  let area2 = 0
  let sx = 0
  let sy = 0
  for (let i = 0; i < local.length; i++) {
    const p = local[i]
    const q = local[(i + 1) % local.length]
    const c = cross(p, q)
    area2 += c
    sx += (p.x + q.x) * c
    sy += (p.y + q.y) * c
  }
  if (area2 === 0) {
    const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 })
    return { x: sum.x / points.length, y: sum.y / points.length }
  }
  return { x: origin.x + sx / (3 * area2), y: origin.y + sy / (3 * area2) }
}

/** Even-odd ray casting. Points exactly on the outline may count as either side. */
export function pointInPolygon(p: Point, points: readonly Point[]): boolean {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]
    const b = points[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

/**
 * True for an outline with at least 3 corners and some area whose non-adjacent edges neither touch
 * nor cross. Repeated points count as touching, so simplify an outline before checking it.
 */
export function isSimplePolygon(points: readonly Point[]): boolean {
  const n = points.length
  if (n < 3 || polygonArea(points) === 0) return false
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1)
      if (adjacent) continue
      if (segmentsTouch(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) {
        return false
      }
    }
  }
  return true
}

/**
 * Drops repeated consecutive points (also a last point equal to the first) and every point that
 * lies on a straight line with its neighbours. Exact comparisons: meant for whole-mm points.
 */
export function simplifyPolygon(points: readonly Point[]): Point[] {
  const result = dropRepeats(points)
  let changed = true
  while (changed && result.length >= 3) {
    changed = false
    let i = 0
    while (i < result.length && result.length >= 3) {
      const prev = result[(i + result.length - 1) % result.length]
      const next = result[(i + 1) % result.length]
      if (cross(sub(result[i], prev), sub(next, result[i])) === 0) {
        result.splice(i, 1)
        changed = true
      } else {
        i++
      }
    }
  }
  return dropRepeats(result)
}

function dropRepeats(points: readonly Point[]): Point[] {
  const result: Point[] = []
  for (const p of points) {
    if (result.length === 0 || !pointsEqual(result[result.length - 1], p)) result.push(p)
  }
  while (result.length > 1 && pointsEqual(result[0], result[result.length - 1])) result.pop()
  return result
}

/** -1, 0, or 1: which side of the line a→b the point c lies on. */
const orientation = (a: Point, b: Point, c: Point): number => Math.sign(cross(sub(b, a), sub(c, a)))

/** For a point c known to be on the line a→b: whether it lies within the segment. */
const withinBox = (a: Point, b: Point, c: Point): boolean =>
  c.x >= Math.min(a.x, b.x) &&
  c.x <= Math.max(a.x, b.x) &&
  c.y >= Math.min(a.y, b.y) &&
  c.y <= Math.max(a.y, b.y)

/** Whether the closed segments a1–a2 and b1–b2 share at least one point. */
function segmentsTouch(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const o1 = orientation(a1, a2, b1)
  const o2 = orientation(a1, a2, b2)
  const o3 = orientation(b1, b2, a1)
  const o4 = orientation(b1, b2, a2)
  if (o1 !== o2 && o3 !== o4) return true
  return (
    (o1 === 0 && withinBox(a1, a2, b1)) ||
    (o2 === 0 && withinBox(a1, a2, b2)) ||
    (o3 === 0 && withinBox(b1, b2, a1)) ||
    (o4 === 0 && withinBox(b1, b2, a2))
  )
}
