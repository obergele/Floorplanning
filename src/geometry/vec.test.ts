import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  add,
  angleOf,
  cross,
  distance,
  leftNormal,
  length,
  normalize,
  normalizeDegrees,
  pointsEqual,
  rotate,
  rotateAround,
  roundDegrees,
  roundPoint,
  sub,
} from './vec'

const coord = fc.integer({ min: -100_000, max: 100_000 })
const pt = fc.record({ x: coord, y: coord })

describe('vec', () => {
  it('adds and subtracts', () => {
    expect(add({ x: 1, y: 2 }, { x: 3, y: 4 })).toEqual({ x: 4, y: 6 })
    expect(sub({ x: 1, y: 2 }, { x: 3, y: 4 })).toEqual({ x: -2, y: -2 })
  })

  it('normalizes, and leaves the zero vector alone', () => {
    expect(normalize({ x: 3, y: 4 })).toEqual({ x: 0.6, y: 0.8 })
    expect(normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 })
  })

  it('rotates clockwise on screen for positive angles', () => {
    const r = rotate({ x: 1, y: 0 }, 90)
    expect(r.x).toBeCloseTo(0)
    expect(r.y).toBeCloseTo(1)
  })

  it('rotates around a center', () => {
    const r = rotateAround({ x: 2, y: 1 }, { x: 1, y: 1 }, 180)
    expect(r.x).toBeCloseTo(0)
    expect(r.y).toBeCloseTo(1)
  })

  it('measures direction angles in degrees', () => {
    expect(angleOf({ x: 1, y: 0 })).toBe(0)
    expect(angleOf({ x: 0, y: 1 })).toBeCloseTo(90)
    expect(angleOf({ x: -1, y: 0 })).toBeCloseTo(180)
  })

  it('gives the left-hand normal as seen on screen', () => {
    expect(leftNormal({ x: 1, y: 0 })).toEqual({ x: 0, y: -1 })
  })

  it('rounds to whole millimetres without producing -0', () => {
    expect(roundPoint({ x: 1.4, y: -0.4 })).toEqual({ x: 1, y: 0 })
    expect(Object.is(roundPoint({ x: -0.2, y: 0 }).x, 0)).toBe(true)
  })

  it('compares points exactly', () => {
    expect(pointsEqual({ x: 1, y: 2 }, { x: 1, y: 2 })).toBe(true)
    expect(pointsEqual({ x: 1, y: 2 }, { x: 1, y: 3 })).toBe(false)
  })

  it('preserves length under rotation', () => {
    fc.assert(
      fc.property(pt, fc.double({ min: -360, max: 360, noNaN: true }), (p, deg) => {
        expect(length(rotate(p, deg))).toBeCloseTo(length(p), 6)
      }),
    )
  })

  it('has symmetric distance and antisymmetric cross product', () => {
    fc.assert(
      fc.property(pt, pt, (p, q) => {
        expect(distance(p, q)).toBe(distance(q, p))
        expect(cross(p, q) + cross(q, p)).toBeCloseTo(0)
      }),
    )
  })
})

describe('angles', () => {
  it('brings angles into [0, 360)', () => {
    expect(normalizeDegrees(370)).toBe(10)
    expect(normalizeDegrees(-90)).toBe(270)
    expect(normalizeDegrees(360)).toBe(0)
    expect(normalizeDegrees(45.5)).toBe(45.5)
  })

  it('rounds stored angles to a millionth of a degree, never to -0 or 360', () => {
    expect(roundDegrees(89.99999999)).toBe(90)
    expect(roundDegrees(12.3456789)).toBe(12.345679)
    expect(roundDegrees(-90)).toBe(270)
    expect(roundDegrees(359.9999999)).toBe(0)
    expect(Object.is(roundDegrees(-0), 0)).toBe(true)
    expect(Object.is(roundDegrees(-1e-9), 0)).toBe(true)
  })
})
