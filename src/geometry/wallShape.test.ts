import { describe, expect, it } from 'vitest'
import { endExtension, toPointsAttr, wallFaces, wallPolygon, type WallLike } from './wallShape'

const w = (id: string, a: [number, number], b: [number, number], thickness = 200): WallLike => ({
  id,
  a: { x: a[0], y: a[1] },
  b: { x: b[0], y: b[1] },
  thickness,
})

describe('wallPolygon', () => {
  it('builds a rectangle around a free-standing wall', () => {
    const wall = w('w1', [0, 0], [1000, 0])
    expect(wallPolygon(wall, [wall])).toEqual([
      { x: 0, y: -100 },
      { x: 1000, y: -100 },
      { x: 1000, y: 100 },
      { x: 0, y: 100 },
    ])
  })

  it('extends ends that meet another wall by half its thickness', () => {
    const horizontal = w('h', [0, 0], [1000, 0])
    const vertical = w('v', [1000, 0], [1000, 1000], 300)
    const poly = wallPolygon(horizontal, [horizontal, vertical])
    expect(poly[1]).toEqual({ x: 1150, y: -100 })
    expect(poly[0]).toEqual({ x: 0, y: -100 })
  })
})

describe('endExtension', () => {
  it('is zero at a free end and the largest half-thickness at a joint', () => {
    const a = w('a', [0, 0], [1000, 0])
    const b = w('b', [1000, 0], [1000, 500], 100)
    const c = w('c', [1000, 0], [2000, 0], 400)
    expect(endExtension(a, a.a, [a, b, c])).toBe(0)
    expect(endExtension(a, a.b, [a, b, c])).toBe(200)
  })
})

describe('toPointsAttr', () => {
  it('formats points for an SVG polygon', () => {
    expect(
      toPointsAttr([
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ]),
    ).toBe('1,2 3,4')
  })
})

describe('wallFaces', () => {
  it('lists the four sides of a free-standing wall with normals pointing away from it', () => {
    expect(wallFaces([w('w1', [0, 0], [1000, 0], 100)])).toEqual([
      { a: { x: 0, y: -50 }, b: { x: 1000, y: -50 }, normal: { x: 0, y: -1 } },
      { a: { x: 1000, y: -50 }, b: { x: 1000, y: 50 }, normal: { x: 1, y: 0 } },
      { a: { x: 1000, y: 50 }, b: { x: 0, y: 50 }, normal: { x: 0, y: 1 } },
      { a: { x: 0, y: 50 }, b: { x: 0, y: -50 }, normal: { x: -1, y: 0 } },
    ])
  })

  it('gives joined walls inner faces that reach into the corners, facing the room', () => {
    const faces = wallFaces([
      w('w1', [0, 0], [4000, 0], 100),
      w('w2', [4000, 0], [4000, 3000], 100),
      w('w3', [4000, 3000], [0, 3000], 100),
      w('w4', [0, 3000], [0, 0], 100),
    ])
    expect(faces).toHaveLength(16)
    expect(faces).toContainEqual({
      a: { x: 4050, y: 50 },
      b: { x: -50, y: 50 },
      normal: { x: 0, y: 1 },
    })
  })
})
