import { describe, expect, it } from 'vitest'
import { isSimplePolygon, polygonArea } from './polygon'
import { findEnclosedSpace, type RoomFillResult } from './roomFill'
import type { Point } from './vec'
import type { WallLike } from './wallShape'

const w = (id: string, a: [number, number], b: [number, number], thickness: number): WallLike => ({
  id,
  a: { x: a[0], y: a[1] },
  b: { x: b[0], y: b[1] },
  thickness,
})

const pts = (...corners: [number, number][]): Point[] => corners.map(([x, y]) => ({ x, y }))

/** Corners in a fixed order, so outlines compare regardless of start corner and direction. */
const sorted = (points: readonly Point[]): Point[] =>
  [...points].sort((p, q) => p.x - q.x || p.y - q.y)

function polygonOf(result: RoomFillResult): Point[] {
  if (!result.ok) throw new Error(`expected a room, got ${result.reason}`)
  return result.polygon
}

/** Exterior walls, 300 mm thick, on the centreline rectangle 0..4000 × 0..3000. */
const box = (): WallLike[] => [
  w('top', [0, 0], [4000, 0], 300),
  w('right', [4000, 0], [4000, 3000], 300),
  w('bottom', [4000, 3000], [0, 3000], 300),
  w('left', [0, 3000], [0, 0], 300),
]

describe('findEnclosedSpace', () => {
  it('fills a closed rectangle of walls to the inner wall faces', () => {
    const polygon = polygonOf(findEnclosedSpace({ x: 2000, y: 1500 }, box()))
    expect(sorted(polygon)).toEqual(sorted(pts([150, 150], [3850, 150], [3850, 2850], [150, 2850])))
    expect(polygonArea(polygon)).toBe(3700 * 2700)
    expect(isSimplePolygon(polygon)).toBe(true)
  })

  it('gives each side of a partition its own room', () => {
    const walls = [...box(), w('partition', [2000, 0], [2000, 3000], 100)]
    const left = polygonOf(findEnclosedSpace({ x: 1000, y: 1500 }, walls))
    const right = polygonOf(findEnclosedSpace({ x: 3000, y: 1500 }, walls))
    expect(sorted(left)).toEqual(sorted(pts([150, 150], [1950, 150], [1950, 2850], [150, 2850])))
    expect(sorted(right)).toEqual(sorted(pts([2050, 150], [3850, 150], [3850, 2850], [2050, 2850])))
  })

  it('reports an open U of walls as not enclosed', () => {
    const walls = box().filter((wall) => wall.id !== 'top')
    expect(findEnclosedSpace({ x: 2000, y: 1500 }, walls)).toEqual({
      ok: false,
      reason: 'notEnclosed',
    })
  })

  it('reports a gap between two wall pieces as not enclosed', () => {
    const walls = [
      ...box().filter((wall) => wall.id !== 'top'),
      w('top1', [0, 0], [1500, 0], 300),
      w('top2', [2400, 0], [4000, 0], 300),
    ]
    expect(findEnclosedSpace({ x: 2000, y: 1500 }, walls)).toEqual({
      ok: false,
      reason: 'notEnclosed',
    })
  })

  it('is not opened by doors, because it only sees walls', () => {
    const structure = {
      walls: box(),
      openings: [{ id: 'door', wallId: 'top', kind: 'door', offset: 1500, width: 900 }],
    }
    expect(findEnclosedSpace({ x: 2000, y: 1500 }, structure.walls).ok).toBe(true)
  })

  it('reports a click outside the building as not enclosed', () => {
    expect(findEnclosedSpace({ x: -500, y: 1500 }, box())).toEqual({
      ok: false,
      reason: 'notEnclosed',
    })
    expect(findEnclosedSpace({ x: 50_000, y: -50_000 }, box())).toEqual({
      ok: false,
      reason: 'notEnclosed',
    })
  })

  it('reports a click on a wall as inside a wall', () => {
    expect(findEnclosedSpace({ x: 0, y: 1500 }, box())).toEqual({
      ok: false,
      reason: 'insideWall',
    })
  })

  it('reports no walls as not enclosed', () => {
    expect(findEnclosedSpace({ x: 0, y: 0 }, [])).toEqual({ ok: false, reason: 'notEnclosed' })
  })

  it('ignores a free-standing wall inside the room', () => {
    const walls = [...box(), w('island', [1000, 1500], [3000, 1500], 100)]
    const polygon = polygonOf(findEnclosedSpace({ x: 2000, y: 500 }, walls))
    expect(sorted(polygon)).toEqual(sorted(pts([150, 150], [3850, 150], [3850, 2850], [150, 2850])))
    expect(findEnclosedSpace({ x: 2000, y: 1500 }, walls)).toEqual({
      ok: false,
      reason: 'insideWall',
    })
  })

  it('rounds the outline to whole millimetres without a closing point', () => {
    // A 45° wall puts the inner corners at 3000 − 100 − 100·√2 = 2758.58 mm.
    const walls = [
      w('top', [0, 0], [3000, 0], 200),
      w('diagonal', [3000, 0], [0, 3000], 200),
      w('left', [0, 3000], [0, 0], 200),
    ]
    const polygon = polygonOf(findEnclosedSpace({ x: 800, y: 800 }, walls))
    expect(sorted(polygon)).toEqual(sorted(pts([100, 100], [2759, 100], [100, 2759])))
    expect(polygon.every((p) => Number.isInteger(p.x) && Number.isInteger(p.y))).toBe(true)
  })

  it('drops corners that rounding makes redundant', () => {
    // The right half of the top wall sits 0.4 mm lower, so the raw outline has a 0.4 mm step.
    const walls = [
      w('top1', [0, 0], [2000, 0], 300),
      w('top2', [2000, 0.4], [4000, 0.4], 300),
      w('right', [4000, 0.4], [4000, 3000], 300),
      w('bottom', [4000, 3000], [0, 3000], 300),
      w('left', [0, 3000], [0, 0], 300),
    ]
    const polygon = polygonOf(findEnclosedSpace({ x: 1000, y: 1500 }, walls))
    expect(sorted(polygon)).toEqual(sorted(pts([150, 150], [3850, 150], [3850, 2850], [150, 2850])))
  })
})
