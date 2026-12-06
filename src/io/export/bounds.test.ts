import { describe, expect, it } from 'vitest'
import { setBackdrop } from '../../model/backdrop'
import {
  makeFurniture,
  makeOpening,
  makeProject,
  makeWall,
  PLAN_ID,
  withPlan,
} from '../../model/testing'
import { exportBounds } from './bounds'

describe('exportBounds', () => {
  it('covers wall footprints, demolished walls, rooms, and furniture of the plans', () => {
    const project = withPlan(
      makeProject({
        walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])],
      }),
      { demolishedBaseWallIds: ['w2'], furniture: [makeFurniture('f1', [2000, 5000])] },
    )
    // Demolished w2 is 100 mm thick around x = 4000, so it reaches x = 4050; the bed covers
    // y 4000–6000.
    expect(exportBounds(project, [PLAN_ID], false, true)).toEqual({
      minX: 0,
      minY: -50,
      maxX: 4050,
      maxY: 6000,
    })
  })

  it('leaves room for the leaves and swings of standing and demolished doors', () => {
    const exterior = { kind: 'exterior' as const, thickness: 300 }
    const project = withPlan(
      makeProject({
        walls: [
          makeWall('w1', [0, 0], [9000, 0], exterior),
          makeWall('w2', [9000, 0], [9000, 5000], exterior),
          makeWall('w3', [9000, 5000], [0, 5000], exterior),
          makeWall('w4', [0, 5000], [0, 0], exterior),
        ],
        openings: [
          makeOpening('d1', 'w1', { offset: 1000 }),
          makeOpening('d2', 'w3', { offset: 1000 }),
        ],
      }),
      { demolishedBaseOpeningIds: ['d2'] },
    )
    // Both doors swing out of the box, 900 mm past the centre lines of the top and bottom walls.
    expect(exportBounds(project, [PLAN_ID], false, true)).toEqual({
      minX: -150,
      minY: -900,
      maxX: 9150,
      maxY: 5900,
    })
  })

  it('adds the scan only when it is included', () => {
    const scanned = setBackdrop(makeProject({ walls: [makeWall('w1', [0, 0], [4000, 0])] }), {
      imageId: 'img1',
      widthPx: 2000,
      heightPx: 1000,
      source: { kind: 'image' },
    })
    expect(exportBounds(scanned, [PLAN_ID], false, true)?.maxX).toBe(4000)
    // A new scan is shown 20 m wide: 2000 px at 10 mm per pixel.
    expect(exportBounds(scanned, [PLAN_ID], true, true)).toEqual({
      minX: 0,
      minY: -50,
      maxX: 20000,
      maxY: 10000,
    })
  })

  it('is null when there is nothing to draw', () => {
    expect(exportBounds(makeProject(), [PLAN_ID], false, true)).toBe(null)
  })

  it('leaves demolished walls and openings out of the bounds when asked to', () => {
    const structure = makeProject({
      walls: [
        makeWall('w1', [0, 0], [4000, 0], { thickness: 200 }),
        makeWall('w2', [4000, 0], [9000, 0], { thickness: 200 }),
      ],
    })
    const project = withPlan(structure, { demolishedBaseWallIds: ['w2'] })
    expect(exportBounds(project, [PLAN_ID], false, true)?.maxX).toBe(9000)
    expect(exportBounds(project, [PLAN_ID], false, false)?.maxX).toBe(4000)
  })
})
