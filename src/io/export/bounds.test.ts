import { describe, expect, it } from 'vitest'
import { setBackdrop } from '../../model/backdrop'
import { makeFurniture, makeProject, makeWall, PLAN_ID, withPlan } from '../../model/testing'
import { exportBounds } from './bounds'

describe('exportBounds', () => {
  it('covers wall footprints, demolished walls, rooms, and furniture of the plans', () => {
    const project = withPlan(
      makeProject({
        walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])],
      }),
      { demolishedBaseWallIds: ['w2'], furniture: [makeFurniture('f1', [2000, 5000])] },
    )
    // w1 reaches 50 mm past its joint with w2; the bed covers y 4000–6000.
    expect(exportBounds(project, [PLAN_ID], false)).toEqual({
      minX: 0,
      minY: -50,
      maxX: 4050,
      maxY: 6000,
    })
  })

  it('adds the scan only when it is included', () => {
    const scanned = setBackdrop(makeProject({ walls: [makeWall('w1', [0, 0], [4000, 0])] }), {
      imageId: 'img1',
      widthPx: 2000,
      heightPx: 1000,
      source: { kind: 'image' },
    })
    expect(exportBounds(scanned, [PLAN_ID], false)?.maxX).toBe(4000)
    // A new scan is shown 20 m wide: 2000 px at 10 mm per pixel.
    expect(exportBounds(scanned, [PLAN_ID], true)).toEqual({
      minX: 0,
      minY: -50,
      maxX: 20000,
      maxY: 10000,
    })
  })

  it('is null when there is nothing to draw', () => {
    expect(exportBounds(makeProject(), [PLAN_ID], false)).toBe(null)
  })
})
