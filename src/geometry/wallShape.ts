import { add, leftNormal, normalize, pointsEqual, scale, sub, type Point } from './vec'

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
