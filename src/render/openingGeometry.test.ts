import { describe, expect, it } from 'vitest'
import { makeOpening, makeWall } from '../model/testing'
import { openingShapes } from './openingGeometry'

const wall = makeWall('w1', [0, 0], [4000, 0])

describe('openingShapes', () => {
  it('cuts a gap through the wall', () => {
    const s = openingShapes(wall, makeOpening('o1', 'w1', { offset: 1000, kind: 'passage' }))
    expect(s.gap).toEqual([
      { x: 1000, y: -55 },
      { x: 1900, y: -55 },
      { x: 1900, y: 55 },
      { x: 1000, y: 55 },
    ])
    expect(s.leaf).toBeUndefined()
    expect(s.panes).toBeUndefined()
  })

  it('draws a door leaf and swing arc from the hinge toward the swing side', () => {
    const s = openingShapes(wall, makeOpening('o1', 'w1', { offset: 1000 }))
    expect(s.leaf).toEqual({ from: { x: 1000, y: 0 }, to: { x: 1000, y: -900 } })
    expect(s.arc).toEqual({
      from: { x: 1000, y: -900 },
      to: { x: 1900, y: 0 },
      radius: 900,
      sweep: 1,
    })
  })

  it('mirrors the door for the other hinge and swing', () => {
    const s = openingShapes(
      wall,
      makeOpening('o1', 'w1', { offset: 1000, hinge: 'b', swing: 'right' }),
    )
    expect(s.leaf).toEqual({ from: { x: 1900, y: 0 }, to: { x: 1900, y: 900 } })
    expect(s.arc?.to).toEqual({ x: 1000, y: 0 })
  })

  it('draws two panes for a window', () => {
    const s = openingShapes(wall, makeOpening('o1', 'w1', { offset: 1000, kind: 'window' }))
    expect(s.panes).toEqual([
      { from: { x: 1000, y: -25 }, to: { x: 1900, y: -25 } },
      { from: { x: 1000, y: 25 }, to: { x: 1900, y: 25 } },
    ])
  })
})
