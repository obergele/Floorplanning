import { describe, expect, it } from 'vitest'
import { snapPoint, type SnapOptions } from './snap'

const wall = { a: { x: 0, y: 0 }, b: { x: 1000, y: 0 } }
const opts = (overrides: Partial<SnapOptions> = {}): SnapOptions => ({
  segments: [wall],
  tolerance: 50,
  enabled: true,
  ...overrides,
})

describe('snapPoint', () => {
  it('only rounds when snapping is disabled', () => {
    expect(snapPoint({ x: 3.6, y: 4.2 }, opts({ enabled: false }))).toEqual({
      point: { x: 4, y: 4 },
      guides: [],
    })
  })

  it('snaps to a nearby wall end point first', () => {
    const r = snapPoint({ x: 1020, y: 30 }, opts())
    expect(r.point).toEqual({ x: 1000, y: 0 })
    expect(r.guides).toEqual([{ kind: 'point', at: { x: 1000, y: 0 } }])
  })

  it('ignores end points beyond the tolerance', () => {
    expect(snapPoint({ x: 1200, y: 300 }, opts()).point).toEqual({ x: 1200, y: 300 })
  })

  it('snaps to horizontal from the anchor', () => {
    const r = snapPoint({ x: 3000, y: 2030 }, opts({ anchor: { x: 0, y: 2000 } }))
    expect(r.point).toEqual({ x: 3000, y: 2000 })
    expect(r.guides).toEqual([{ kind: 'line', from: { x: 0, y: 2000 }, to: { x: 3000, y: 2000 } }])
  })

  it('snaps to 45 degrees from the anchor', () => {
    const r = snapPoint({ x: 3000, y: 5030 }, opts({ anchor: { x: 0, y: 2000 } }))
    expect(r.point).toEqual({ x: 3015, y: 5015 })
  })

  it('snaps onto the extension of a wall line', () => {
    const r = snapPoint({ x: 2000, y: 20 }, opts())
    expect(r.point).toEqual({ x: 2000, y: 0 })
    expect(r.guides).toEqual([{ kind: 'line', from: { x: 1000, y: 0 }, to: { x: 2000, y: 0 } }])
  })

  it('prefers the crossing of an anchor angle and a wall line', () => {
    const r = snapPoint({ x: 505, y: 10 }, opts({ anchor: { x: 500, y: 1000 } }))
    expect(r.point).toEqual({ x: 500, y: 0 })
    expect(r.guides).toHaveLength(2)
  })

  it('always returns whole millimetres', () => {
    const r = snapPoint({ x: 777.7, y: 333.3 }, opts({ segments: [] }))
    expect(r.point).toEqual({ x: 778, y: 333 })
  })
})
