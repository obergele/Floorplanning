import { describe, expect, it } from 'vitest'
import { closestPointOnSegment, intersectLines, projectOnLine } from './segment'

describe('projectOnLine', () => {
  it('projects onto the infinite line, beyond the end points', () => {
    expect(projectOnLine({ x: 20, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toEqual({
      point: { x: 20, y: 0 },
      t: 2,
    })
  })

  it('returns the start for a degenerate line', () => {
    expect(projectOnLine({ x: 5, y: 5 }, { x: 1, y: 1 }, { x: 1, y: 1 })).toEqual({
      point: { x: 1, y: 1 },
      t: 0,
    })
  })
})

describe('closestPointOnSegment', () => {
  it('finds the perpendicular foot inside the segment', () => {
    const c = closestPointOnSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })
    expect(c).toEqual({ point: { x: 5, y: 0 }, t: 0.5, distance: 3 })
  })

  it('clamps to the end points', () => {
    const c = closestPointOnSegment({ x: -4, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })
    expect(c).toEqual({ point: { x: 0, y: 0 }, t: 0, distance: 5 })
  })
})

describe('intersectLines', () => {
  it('intersects perpendicular lines', () => {
    expect(
      intersectLines({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 4, y: -5 }, { x: 4, y: 5 }),
    ).toEqual({ x: 4, y: 0 })
  })

  it('returns null for parallel or degenerate lines', () => {
    expect(intersectLines({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBe(
      null,
    )
    expect(intersectLines({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBe(
      null,
    )
  })
})
