import { projectOnLine } from './segment'
import { add, dot, roundDegrees, scale, sub, type Point } from './vec'
import type { WallFace } from './wallShape'

/** Where an item stands and how it is turned. */
export interface Pose {
  center: Point
  rotationDeg: number
}

/**
 * The turn (clockwise, degrees) that points a box's back edge into a face with this normal. At 0°
 * the back edge faces up, so a face whose normal points down (0, 1) needs no turn.
 */
export const backAgainst = (normal: Point): number =>
  roundDegrees((Math.atan2(-normal.x, normal.y) * 180) / Math.PI)

/**
 * Puts a box of the given depth flush against the nearest wall face: the centre moves straight
 * away from the face to half the depth, and the box turns its back to the wall. A face counts if
 * the centre projects onto it within its length, stands in front of it, and is no further from it
 * than half the depth plus `tolerance`. The face whose gap to the back edge is smallest wins.
 */
export function snapToWallFace(
  center: Point,
  depth: number,
  faces: readonly WallFace[],
  tolerance: number,
): Pose | null {
  const half = depth / 2
  let best: Pose | null = null
  let bestGap = Infinity
  for (const face of faces) {
    const { point: foot, t } = projectOnLine(center, face.a, face.b)
    if (t < 0 || t > 1) continue
    const ahead = dot(sub(center, foot), face.normal)
    if (ahead <= 0 || ahead > half + tolerance) continue
    const gap = Math.abs(ahead - half)
    if (gap >= bestGap) continue
    bestGap = gap
    best = { center: add(foot, scale(face.normal, half)), rotationDeg: backAgainst(face.normal) }
  }
  return best
}
