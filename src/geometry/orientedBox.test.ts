import { describe, expect, it } from 'vitest'
import {
  boxBounds,
  boxCorners,
  boxToWorld,
  pointInBox,
  worldToBox,
  type OrientedBox,
} from './orientedBox'
import type { Point } from './vec'

/** Rounds away the noise of sines and cosines (and -0). */
const tidy = (p: Point): Point => ({
  x: Math.round(p.x * 1e6) / 1e6 + 0,
  y: Math.round(p.y * 1e6) / 1e6 + 0,
})

/** 900 × 2000, unturned: x 550–1450, y 0–2000. */
const bed: OrientedBox = { center: { x: 1000, y: 1000 }, width: 900, depth: 2000, rotationDeg: 0 }
/** 2000 × 1000, a quarter turn clockwise: x 500–1500, y 0–2000, back edge on the right. */
const turned: OrientedBox = {
  center: { x: 1000, y: 1000 },
  width: 2000,
  depth: 1000,
  rotationDeg: 90,
}

describe('oriented boxes', () => {
  it('lists the corners back-left, back-right, front-right, front-left', () => {
    expect(boxCorners(bed).map(tidy)).toEqual([
      { x: 550, y: 0 },
      { x: 1450, y: 0 },
      { x: 1450, y: 2000 },
      { x: 550, y: 2000 },
    ])
  })

  it('turns clockwise around the centre, so at 90° the back edge is on the right', () => {
    expect(boxCorners(turned).map(tidy)).toEqual([
      { x: 1500, y: 0 },
      { x: 1500, y: 2000 },
      { x: 500, y: 2000 },
      { x: 500, y: 0 },
    ])
  })

  it('converts between box and plan coordinates', () => {
    const p = { x: 1234, y: 567 }
    expect(tidy(boxToWorld(turned, worldToBox(turned, p)))).toEqual(p)
    expect(tidy(worldToBox(turned, { x: 1500, y: 0 }))).toEqual({ x: 0, y: 0 })
  })

  it('tells whether a point lies inside, with an optional margin', () => {
    expect(pointInBox(turned, { x: 1400, y: 1900 })).toBe(true)
    expect(pointInBox(turned, { x: 1600, y: 1000 })).toBe(false)
    expect(pointInBox(turned, { x: 1600, y: 1000 }, 150)).toBe(true)
  })

  it('gives the axis-aligned bounds of a turned box', () => {
    const b = boxBounds(turned)
    expect(tidy({ x: b.minX, y: b.minY })).toEqual({ x: 500, y: 0 })
    expect(tidy({ x: b.maxX, y: b.maxY })).toEqual({ x: 1500, y: 2000 })
  })
})
