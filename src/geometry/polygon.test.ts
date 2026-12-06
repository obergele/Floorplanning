import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  interiorPoint,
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
    fc.assert(
      fc.property(
        anyPolygon,
        pt,
        fc.double({ min: 0, max: 360, maxExcluded: true, noNaN: true }),
        (points, center, degrees) => {
          // Rotate the unrounded points, so only floating-point error remains.
          const turned = points.map((p) => rotateAround(p, center, degrees))
          // Each shoelace term multiplies two coordinates, so its rounding error grows with the
          // square of the largest coordinate, and every corner adds a term. A bound relative to
          // the area fails for nearly collinear outlines, whose area is tiny but whose terms are
          // not. 1e-12 is thousands of times the double-precision error per term.
          const extent = Math.max(
            1,
            ...[...points, ...turned, center].flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]),
          )
          const tolerance = 1e-12 * extent ** 2 * points.length
          expect(Math.abs(polygonArea(turned) - polygonArea(points))).toBeLessThanOrEqual(tolerance)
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

describe('interiorPoint', () => {
  /** Inside, and so are the points 1 mm away on both axes: not on (or next to) an edge. */
  const wellInside = (p: Point, points: readonly Point[]) =>
    [
      p,
      ...[-1, 1].flatMap((d) => [
        { x: p.x + d, y: p.y },
        { x: p.x, y: p.y + d },
      ]),
    ].every((q) => pointInPolygon(q, points))

  it('is the centroid of a convex outline', () => {
    expect(interiorPoint(rect)).toEqual(polygonCentroid(rect))
  })

  it('finds a point inside an L whose centroid lies outside it', () => {
    // Arms (0,0)–(4000,1000) and (0,0)–(1000,4000): the centroid (1357, 1357) is in neither.
    const lShape = poly([0, 0], [4000, 0], [4000, 1000], [1000, 1000], [1000, 4000], [0, 4000])
    const centroid = polygonCentroid(lShape)
    expect(pointInPolygon(centroid, lShape)).toBe(false)
    const p = interiorPoint(lShape)
    expect(p).not.toEqual(centroid)
    expect(wellInside(p, lShape)).toBe(true)
  })

  it('finds a point inside a U open at the top', () => {
    // The centroid (1500, 1643) lies in the notch between the arms.
    const uShape = poly(
      [0, 0],
      [1000, 0],
      [1000, 2000],
      [2000, 2000],
      [2000, 0],
      [3000, 0],
      [3000, 3000],
      [0, 3000],
    )
    expect(pointInPolygon(polygonCentroid(uShape), uShape)).toBe(false)
    expect(wellInside(interiorPoint(uShape), uShape)).toBe(true)
  })

  it('finds a point inside when the line through the centroid meets a corner', () => {
    // Symmetric about y = 1500, so the centroid (1083, 1500) is level with the notch's tip.
    const notched = poly([0, 0], [3000, 0], [1000, 1500], [3000, 3000], [0, 3000])
    const centroid = polygonCentroid(notched)
    expect(centroid.y).toBe(1500)
    expect(pointInPolygon(centroid, notched)).toBe(false)
    expect(wellInside(interiorPoint(notched), notched)).toBe(true)
  })

  it('finds a point off the edges when the centroid lies on an edge', () => {
    // The centroid (1500, 2000) is on the edge (1000,2000)–(4000,2000), yet counts as inside.
    const lShape = poly([0, 0], [1000, 0], [1000, 2000], [4000, 2000], [4000, 3000], [0, 3000])
    expect(polygonCentroid(lShape)).toEqual({ x: 1500, y: 2000 })
    expect(pointInPolygon(polygonCentroid(lShape), lShape)).toBe(true)
    expect(wellInside(interiorPoint(lShape), lShape)).toBe(true)

    // Upside down: the centroid (1500, 1000) counts as outside, and the inside part of the line
    // y = 1000 has its middle (2000, 1000) on the edge (4000,1000)–(1000,1000).
    const flipped = poly([0, 0], [4000, 0], [4000, 1000], [1000, 1000], [1000, 3000], [0, 3000])
    expect(polygonCentroid(flipped)).toEqual({ x: 1500, y: 1000 })
    expect(pointInPolygon(polygonCentroid(flipped), flipped)).toBe(false)
    expect(wellInside(interiorPoint(flipped), flipped)).toBe(true)
  })

  it('falls back to the centroid for an outline without area', () => {
    const flat = poly([0, 0], [1000, 0], [2000, 0])
    expect(interiorPoint(flat)).toEqual(polygonCentroid(flat))
  })

  it('lies inside any star-shaped outline', () => {
    // Corners at increasing angles around a centre, at least 4 of them and less than half a turn
    // apart, make a simple polygon; varied radii make it concave.
    const starPolygon = fc
      .integer({ min: 4, max: 16 })
      .chain((n) =>
        fc.tuple(
          fc.record({ x: coord, y: coord }),
          fc.array(fc.double({ min: 0, max: 0.9, noNaN: true }), { minLength: n, maxLength: n }),
          fc.array(fc.integer({ min: 100, max: 10_000 }), { minLength: n, maxLength: n }),
        ),
      )
      .map(([centre, jitters, radii]) =>
        jitters.map((jitter, i) => {
          const angle = ((i + jitter) * 2 * Math.PI) / jitters.length
          return {
            x: Math.round(centre.x + radii[i] * Math.cos(angle)),
            y: Math.round(centre.y + radii[i] * Math.sin(angle)),
          }
        }),
      )
    fc.assert(
      fc.property(starPolygon, (points) => {
        fc.pre(isSimplePolygon(points)) // rounding to whole mm can rarely make edges touch
        expect(pointInPolygon(interiorPoint(points), points)).toBe(true)
      }),
      { numRuns: 1000 }, // only about 1 in 15 has its centroid outside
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
