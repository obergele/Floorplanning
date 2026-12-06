import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  isSimplePolygon,
  pointInPolygon,
  polygonArea,
  polygonCentroid,
  simplifyPolygon,
} from './polygon'
import { rotateAround, type Point } from './vec'

const poly = (...corners: [number, number][]): Point[] => corners.map(([x, y]) => ({ x, y }))

const rect = poly([0, 0], [4000, 0], [4000, 3000], [0, 3000])
/** 2000 × 2000 square with its bottom-right 1000 × 1000 quarter cut away (y points down). */
const ell = poly([0, 0], [2000, 0], [2000, 1000], [1000, 1000], [1000, 2000], [0, 2000])

const coord = fc.integer({ min: -100_000, max: 100_000 })
const pt = fc.record({ x: coord, y: coord })
const anyPolygon = fc.array(pt, { minLength: 3, maxLength: 12 })
/** Few distinct values, so duplicates and collinear points are common. */
const gridPoint = fc.record({
  x: fc.integer({ min: 0, max: 4 }),
  y: fc.integer({ min: 0, max: 4 }),
})
const gridPolygon = fc.array(
  gridPoint.map((p) => ({ x: p.x * 1000, y: p.y * 1000 })),
  { maxLength: 12 },
)

describe('polygonArea', () => {
  it('measures rectangles, triangles, and concave outlines', () => {
    expect(polygonArea(rect)).toBe(12_000_000)
    expect(polygonArea(poly([0, 0], [1000, 0], [0, 1000]))).toBe(500_000)
    expect(polygonArea(ell)).toBe(3_000_000)
  })

  it('does not depend on the winding direction', () => {
    expect(polygonArea([...rect].reverse())).toBe(12_000_000)
  })

  it('ignores a closing duplicate point', () => {
    expect(polygonArea([...rect, rect[0]])).toBe(12_000_000)
  })

  it('is zero for fewer than three points', () => {
    expect(polygonArea([])).toBe(0)
    expect(polygonArea(poly([0, 0], [1000, 1000]))).toBe(0)
  })

  it('is unchanged by moving the outline', () => {
    fc.assert(
      fc.property(anyPolygon, coord, coord, (points, dx, dy) => {
        const moved = points.map((p) => ({ x: p.x + dx, y: p.y + dy }))
        expect(polygonArea(moved)).toBe(polygonArea(points))
      }),
    )
  })

  it('is unchanged by turning the outline a quarter turn', () => {
    fc.assert(
      fc.property(anyPolygon, pt, (points, center) => {
        const turned = points.map((p) => ({
          x: center.x - (p.y - center.y),
          y: center.y + (p.x - center.x),
        }))
        expect(polygonArea(turned)).toBe(polygonArea(points))
      }),
    )
  })

  it('is unchanged by turning the outline by any angle', () => {
    const smallCoord = fc.integer({ min: -1000, max: 1000 })
    const smallPoint = fc.record({ x: smallCoord, y: smallCoord })
    fc.assert(
      fc.property(
        fc.array(smallPoint, { minLength: 3, maxLength: 12 }),
        smallPoint,
        fc.double({ min: 0, max: 360, maxExcluded: true, noNaN: true }),
        (points, center, degrees) => {
          // Rotate the unrounded points, so only floating-point error remains.
          const turned = points.map((p) => rotateAround(p, center, degrees))
          const original = polygonArea(points)
          expect(Math.abs(polygonArea(turned) - original)).toBeLessThanOrEqual(
            1e-9 * Math.max(1, original),
          )
        },
      ),
    )
  })
})

describe('polygonCentroid', () => {
  it('finds the centre of a rectangle', () => {
    const c = polygonCentroid(rect)
    expect(c.x).toBeCloseTo(2000)
    expect(c.y).toBeCloseTo(1500)
  })

  it('weights by area, not by corners', () => {
    // (4 000 000 · 1000 − 1 000 000 · 1500) / 3 000 000 = 833.33 on both axes.
    const c = polygonCentroid(ell)
    expect(c.x).toBeCloseTo(2500 / 3)
    expect(c.y).toBeCloseTo(2500 / 3)
    const reversed = polygonCentroid([...ell].reverse())
    expect(reversed.x).toBeCloseTo(2500 / 3)
    expect(reversed.y).toBeCloseTo(2500 / 3)
  })

  it('falls back to the average corner when the area is zero', () => {
    expect(polygonCentroid(poly([0, 0], [1000, 0], [2000, 0]))).toEqual({ x: 1000, y: 0 })
    expect(polygonCentroid([])).toEqual({ x: 0, y: 0 })
  })

  it('lies at the middle of any axis-aligned rectangle', () => {
    fc.assert(
      fc.property(
        coord,
        coord,
        fc.integer({ min: 1, max: 100_000 }),
        fc.integer({ min: 1, max: 100_000 }),
        (x, y, w, h) => {
          const c = polygonCentroid(poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]))
          expect(c.x).toBeCloseTo(x + w / 2, 6)
          expect(c.y).toBeCloseTo(y + h / 2, 6)
        },
      ),
    )
  })
})

describe('pointInPolygon', () => {
  it('tells inside from outside', () => {
    expect(pointInPolygon({ x: 2000, y: 1500 }, rect)).toBe(true)
    expect(pointInPolygon({ x: 5000, y: 1500 }, rect)).toBe(false)
    expect(pointInPolygon({ x: 2000, y: -10 }, rect)).toBe(false)
  })

  it('handles concave outlines', () => {
    expect(pointInPolygon({ x: 500, y: 1500 }, ell)).toBe(true)
    expect(pointInPolygon({ x: 1500, y: 500 }, ell)).toBe(true)
    expect(pointInPolygon({ x: 1500, y: 1500 }, ell)).toBe(false)
  })

  it('accepts a closing duplicate point', () => {
    expect(pointInPolygon({ x: 2000, y: 1500 }, [...rect, rect[0]])).toBe(true)
  })

  it('is false for fewer than three points', () => {
    expect(pointInPolygon({ x: 0, y: 0 }, [])).toBe(false)
  })

  it('agrees with the bounds of an axis-aligned rectangle', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 9999 }),
        fc.integer({ min: 1, max: 9999 }),
        fc.integer({ min: -5000, max: 15000 }),
        fc.integer({ min: -5000, max: 15000 }),
        (w, h, px, py) => {
          fc.pre(px !== 0 && px !== w && py !== 0 && py !== h) // boundary points are undefined
          const inside = px > 0 && px < w && py > 0 && py < h
          const r = poly([0, 0], [w, 0], [w, h], [0, h])
          expect(pointInPolygon({ x: px, y: py }, r)).toBe(inside)
        },
      ),
    )
  })
})

describe('isSimplePolygon', () => {
  it('accepts triangles, rectangles, and concave outlines in either direction', () => {
    expect(isSimplePolygon(poly([0, 0], [1000, 0], [0, 1000]))).toBe(true)
    expect(isSimplePolygon(rect)).toBe(true)
    expect(isSimplePolygon(ell)).toBe(true)
    expect(isSimplePolygon([...ell].reverse())).toBe(true)
  })

  it('needs at least three corners and some area', () => {
    expect(isSimplePolygon([])).toBe(false)
    expect(isSimplePolygon(poly([0, 0], [1000, 0]))).toBe(false)
    expect(isSimplePolygon(poly([0, 0], [1000, 0], [2000, 0]))).toBe(false)
  })

  it('rejects an outline that crosses itself', () => {
    // Edges 1 and 3 cross; the outline still has area, so only the crossing check can reject it.
    expect(isSimplePolygon(poly([0, 0], [2000, 2000], [2000, 0], [0, 1000]))).toBe(false)
  })

  it('rejects an outline whose corner touches another edge', () => {
    expect(isSimplePolygon(poly([0, 0], [2000, 0], [2000, 2000], [1000, 0], [0, 2000]))).toBe(false)
  })

  it('rejects repeated points, so callers simplify first', () => {
    const closed = [...rect, rect[0]]
    expect(isSimplePolygon(closed)).toBe(false)
    expect(isSimplePolygon(simplifyPolygon(closed))).toBe(true)
  })
})

describe('simplifyPolygon', () => {
  it('drops repeated points, including a closing duplicate', () => {
    expect(
      simplifyPolygon(poly([0, 0], [0, 0], [4000, 0], [4000, 3000], [0, 3000], [0, 0])),
    ).toEqual(rect)
  })

  it('drops points in the middle of a straight edge', () => {
    expect(
      simplifyPolygon(poly([0, 0], [2000, 0], [4000, 0], [4000, 3000], [0, 3000], [0, 1500])),
    ).toEqual(rect)
    expect(simplifyPolygon(poly([2000, 0], [4000, 0], [4000, 3000], [0, 3000], [0, 0]))).toEqual(
      poly([4000, 0], [4000, 3000], [0, 3000], [0, 0]),
    )
  })

  it('leaves its input unchanged', () => {
    const input = poly([0, 0], [2000, 0], [4000, 0], [4000, 3000], [0, 3000])
    const copy = structuredClone(input)
    simplifyPolygon(input)
    expect(input).toEqual(copy)
  })

  it('returns what is left of a degenerate outline', () => {
    expect(simplifyPolygon(poly([5, 5], [5, 5], [5, 5]))).toEqual(poly([5, 5]))
    expect(simplifyPolygon([])).toEqual([])
  })

  it('is idempotent', () => {
    fc.assert(
      fc.property(gridPolygon, (points) => {
        const once = simplifyPolygon(points)
        expect(simplifyPolygon(once)).toEqual(once)
      }),
    )
  })

  it('keeps the area', () => {
    fc.assert(
      fc.property(gridPolygon, (points) => {
        expect(polygonArea(simplifyPolygon(points))).toBe(polygonArea(points))
      }),
    )
  })

  it('leaves no repeated or collinear corners behind', () => {
    fc.assert(
      fc.property(gridPolygon, (points) => {
        const s = simplifyPolygon(points)
        if (s.length < 3) return
        s.forEach((p, i) => {
          const prev = s[(i + s.length - 1) % s.length]
          const next = s[(i + 1) % s.length]
          const turn = (p.x - prev.x) * (next.y - p.y) - (p.y - prev.y) * (next.x - p.x)
          expect(turn).not.toBe(0)
        })
      }),
    )
  })
})
