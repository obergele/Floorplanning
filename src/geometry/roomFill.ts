import polygonClipping, { type MultiPolygon, type Pair, type Ring } from 'polygon-clipping'
import { pointInPolygon, simplifyPolygon } from './polygon'
import { pointsEqual, roundPoint, type Point } from './vec'
import { wallPolygon, type WallLike } from './wallShape'

export type RoomFillResult =
  { ok: true; polygon: Point[] } | { ok: false; reason: 'notEnclosed' | 'insideWall' }

/** How far the frame reaches past the walls (and the click), in mm. */
const FRAME_MARGIN = 1000

/**
 * The space around `click` that the walls enclose, as an outline at the inner wall faces (spec §7
 * "Room-fill detection"). Openings are not walls, so doorways never open a room.
 */
export function findEnclosedSpace(click: Point, walls: readonly WallLike[]): RoomFillResult {
  if (walls.length === 0) return { ok: false, reason: 'notEnclosed' }

  const footprints = walls.map((wall) => wallPolygon(wall, walls))
  const frame = frameAround([click, ...footprints.flat()])

  let free: MultiPolygon
  try {
    free = polygonClipping.difference(
      [toRing(frame.corners)],
      footprints.map((footprint) => [toRing(footprint)]),
    )
  } catch {
    // The clipper can fail on extreme round-off. The user can still click the corners by hand.
    return { ok: false, reason: 'notEnclosed' }
  }

  for (const [outerRing, ...holeRings] of free) {
    const outer = fromRing(outerRing)
    if (!pointInPolygon(click, outer)) continue
    if (holeRings.some((hole) => pointInPolygon(click, fromRing(hole)))) continue
    if (outer.some(frame.touches)) return { ok: false, reason: 'notEnclosed' }
    return { ok: true, polygon: simplifyPolygon(outer.map(roundPoint)) }
  }
  return { ok: false, reason: 'insideWall' }
}

interface Frame {
  corners: Point[]
  touches: (p: Point) => boolean
}

/** A whole-mm rectangle FRAME_MARGIN outside every given point. */
function frameAround(points: readonly Point[]): Frame {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const minX = Math.floor(Math.min(...xs)) - FRAME_MARGIN
  const minY = Math.floor(Math.min(...ys)) - FRAME_MARGIN
  const maxX = Math.ceil(Math.max(...xs)) + FRAME_MARGIN
  const maxY = Math.ceil(Math.max(...ys)) + FRAME_MARGIN
  return {
    corners: [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ],
    touches: (p) => p.x <= minX || p.x >= maxX || p.y <= minY || p.y >= maxY,
  }
}

/** polygon-clipping rings are [x, y] pairs, closed by repeating the first point. */
function toRing(points: readonly Point[]): Ring {
  return [...points, points[0]].map((p): Pair => [p.x, p.y])
}

function fromRing(ring: Ring): Point[] {
  const points = ring.map(([x, y]) => ({ x, y }))
  if (points.length > 1 && pointsEqual(points[0], points[points.length - 1])) points.pop()
  return points
}
