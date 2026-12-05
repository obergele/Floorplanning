import { describe, expect, it } from 'vitest'
import { hitTestWall, nearestPoint, rectContains, rectFromPoints } from './hitTest'

const walls = [
  { id: 'thin', a: { x: 0, y: 0 }, b: { x: 1000, y: 0 }, thickness: 100 },
  { id: 'thick', a: { x: 0, y: 400 }, b: { x: 1000, y: 400 }, thickness: 300 },
]

describe('hitTestWall', () => {
  it('hits within half the thickness plus the tolerance', () => {
    expect(hitTestWall({ x: 500, y: 55 }, walls, 10)?.id).toBe('thin')
    expect(hitTestWall({ x: 500, y: 75 }, walls, 10)).toBe(null)
    expect(hitTestWall({ x: 500, y: 260 }, walls, 10)?.id).toBe('thick')
  })

  it('picks the closest wall', () => {
    expect(hitTestWall({ x: 500, y: 300 }, walls, 200)?.id).toBe('thick')
  })
})

describe('nearestPoint', () => {
  it('returns the closest candidate within tolerance', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]
    expect(nearestPoint({ x: 8, y: 0 }, pts, 5)).toEqual({ x: 10, y: 0 })
    expect(nearestPoint({ x: 50, y: 0 }, pts, 5)).toBe(null)
  })
})

describe('rect helpers', () => {
  it('normalises corners and tests containment', () => {
    const r = rectFromPoints({ x: 10, y: 10 }, { x: 0, y: 0 })
    expect(r).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 })
    expect(rectContains(r, { x: 5, y: 10 })).toBe(true)
    expect(rectContains(r, { x: 11, y: 5 })).toBe(false)
  })
})
