import { add, dot, leftNormal, lerp, normalize, pointsEqual, scale, sub, type Point } from './vec'

export interface WallLike {
  id: string
  a: Point
  b: Point
  thickness: number
}

/** How far a wall end reaches past its end point: half the thickest other wall joined there. */
export function endExtension(wall: WallLike, end: Point, walls: readonly WallLike[]): number {
  let extension = 0
  for (const other of walls) {
    if (other.id === wall.id) continue
    if (pointsEqual(other.a, end) || pointsEqual(other.b, end)) {
      extension = Math.max(extension, other.thickness / 2)
    }
  }
  return extension
}

/** Footprint of a wall as 4 corners: left side a→b, then right side b→a. */
export function wallPolygon(wall: WallLike, walls: readonly WallLike[]): Point[] {
  const dir = normalize(sub(wall.b, wall.a))
  const half = scale(leftNormal(dir), wall.thickness / 2)
  const a = sub(wall.a, scale(dir, endExtension(wall, wall.a, walls)))
  const b = add(wall.b, scale(dir, endExtension(wall, wall.b, walls)))
  return [add(a, half), add(b, half), sub(b, half), sub(a, half)]
}

export const toPointsAttr = (points: readonly Point[]): string =>
  points.map((p) => `${p.x},${p.y}`).join(' ')

/** One side of a wall's footprint. `normal` is a unit vector pointing away from the wall. */
export interface WallFace {
  a: Point
  b: Point
  normal: Point
}

/** Adding 0 turns -0 into 0, so faces compare and serialise cleanly. */
const tidy = (p: Point): Point => ({ x: p.x + 0, y: p.y + 0 })

/** Every side of every wall's footprint, the short ends included, in wallPolygon order. */
export function wallFaces(walls: readonly WallLike[]): WallFace[] {
  const faces: WallFace[] = []
  for (const wall of walls) {
    const corners = wallPolygon(wall, walls)
    const centre = lerp(wall.a, wall.b, 0.5)
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length]
      if (pointsEqual(a, b)) return
      const n = leftNormal(normalize(sub(b, a)))
      const outward = dot(n, sub(lerp(a, b, 0.5), centre)) >= 0
      faces.push({ a, b, normal: tidy(outward ? n : scale(n, -1)) })
    })
  }
  return faces
}
