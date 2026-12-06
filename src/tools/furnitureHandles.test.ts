import { describe, expect, it } from 'vitest'
import type { OrientedBox } from '../geometry/orientedBox'
import {
  BOX_SIDES,
  resizeToward,
  rotateHandle,
  rotationToward,
  sideHandle,
} from './furnitureHandles'

/** A single bed, unturned: x 550–1450, y 0–2000. */
const bed: OrientedBox = { center: { x: 1000, y: 1000 }, width: 900, depth: 2000, rotationDeg: 0 }

describe('furniture handles', () => {
  it('sit in the middle of each side, and the turning handle in front of the front edge', () => {
    expect(BOX_SIDES.map((side) => sideHandle(bed, side))).toEqual([
      { x: 1000, y: 0 },
      { x: 1450, y: 1000 },
      { x: 1000, y: 2000 },
      { x: 550, y: 1000 },
    ])
    expect(rotateHandle(bed, 300)).toEqual({ x: 1000, y: 2300 })
  })

  it('turn the box so that its front faces the pointer', () => {
    expect(rotationToward(bed, { x: 1000, y: 3000 })).toBe(0)
    expect(rotationToward(bed, { x: 2000, y: 1000 })).toBe(-90)
    expect(rotationToward(bed, { x: 0, y: 1000 })).toBe(90)
  })

  it('resize along one side and keep the opposite side in place', () => {
    expect(resizeToward(bed, 'right', { x: 1650, y: 1300 }, 100)).toEqual({
      center: { x: 1100, y: 1000 },
      width: 1100,
      depth: 2000,
    })
    expect(resizeToward(bed, 'left', { x: 450, y: 900 }, 100)).toEqual({
      center: { x: 950, y: 1000 },
      width: 1000,
      depth: 2000,
    })
    expect(resizeToward(bed, 'back', { x: 1000, y: -200 }, 100)).toEqual({
      center: { x: 1000, y: 900 },
      width: 900,
      depth: 2200,
    })
  })

  it('never resize below the minimum size', () => {
    expect(resizeToward(bed, 'front', { x: 1000, y: 50 }, 100)).toEqual({
      center: { x: 1000, y: 50 },
      width: 900,
      depth: 100,
    })
  })
})
