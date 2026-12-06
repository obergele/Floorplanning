import { describe, expect, it } from 'vitest'
import { sequentialIds } from './ids'
import { variantLayer } from './layers'
import {
  addOpening,
  clampOpeningOffsets,
  hitTestOpening,
  moveOpening,
  updateOpenings,
} from './openings'
import { updateProjectSettings } from './project'
import { makeOpening, makeProject, makeWall, PLAN_ID, unwrap, withPlan } from './testing'

const wall = makeWall('w1', [0, 0], [4000, 0])
const withWall = () => makeProject({ walls: [wall] })
const withDoor = (offset: number) =>
  makeProject({ walls: [wall], openings: [makeOpening('o1', 'w1', { offset })] })

describe('addOpening', () => {
  it('centres a door on the clicked position', () => {
    const p = unwrap(addOpening(withWall(), 'w1', 'door', 2000, sequentialIds('o')))
    expect(p.base.openings).toEqual([
      {
        id: 'o1',
        wallId: 'w1',
        kind: 'door',
        offset: 1550,
        width: 900,
        height: 2100,
        sill: 0,
        hinge: 'a',
        swing: 'left',
      },
    ])
  })

  it('uses window defaults for windows', () => {
    const p = unwrap(addOpening(withWall(), 'w1', 'window', 2000, sequentialIds('o')))
    expect(p.base.openings[0]).toMatchObject({ offset: 1400, width: 1200, height: 1200, sill: 900 })
  })

  it('keeps the opening on the wall', () => {
    const near = unwrap(addOpening(withWall(), 'w1', 'door', 100, sequentialIds('o')))
    const far = unwrap(addOpening(withWall(), 'w1', 'door', 3990, sequentialIds('o')))
    expect(near.base.openings[0].offset).toBe(0)
    expect(far.base.openings[0].offset).toBe(3100)
  })

  it('rejects openings wider than the wall', () => {
    const short = makeProject({ walls: [makeWall('s', [0, 0], [800, 0])] })
    expect(addOpening(short, 's', 'door', 400, sequentialIds())).toEqual({
      ok: false,
      error: 'openingDoesNotFit',
    })
  })

  it('rejects overlapping openings but allows touching ones', () => {
    const p = withDoor(1550) // occupies 1550–2450
    expect(addOpening(p, 'w1', 'door', 2300, sequentialIds())).toEqual({
      ok: false,
      error: 'openingOverlaps',
    })
    expect(addOpening(p, 'w1', 'door', 2900, sequentialIds()).ok).toBe(true) // 2450–3350
  })

  it('rejects unknown walls', () => {
    expect(addOpening(withWall(), 'nope', 'door', 0, sequentialIds())).toEqual({
      ok: false,
      error: 'unknownElement',
    })
  })

  it("gives new doors and windows the project's default widths", () => {
    const narrow = unwrap(
      updateProjectSettings(makeProject({ walls: [makeWall('w1', [0, 0], [6000, 0])] }), {
        defaultDoorWidth: 800,
        defaultWindowWidth: 1500,
      }),
    )
    const withDoor = unwrap(addOpening(narrow, 'w1', 'door', 1000, () => 'd1'))
    const withWindow = unwrap(addOpening(withDoor, 'w1', 'window', 4000, () => 'win1'))
    expect(withWindow.base.openings.map((o) => [o.id, o.width])).toEqual([
      ['d1', 800],
      ['win1', 1500],
    ])
    // Height and sill keep their built-in defaults.
    expect(withWindow.base.openings[1]).toMatchObject({ height: 1200, sill: 900 })
  })
})

describe('moveOpening', () => {
  it('slides the opening along its wall and clamps it', () => {
    expect(unwrap(moveOpening(withDoor(0), 'o1', 1000)).base.openings[0].offset).toBe(550)
    expect(unwrap(moveOpening(withDoor(0), 'o1', 9999)).base.openings[0].offset).toBe(3100)
  })

  it('rejects moves onto another opening', () => {
    const p = makeProject({
      walls: [wall],
      openings: [makeOpening('o1', 'w1', { offset: 0 }), makeOpening('o2', 'w1', { offset: 3000 })],
    })
    expect(moveOpening(p, 'o1', 3200)).toEqual({ ok: false, error: 'openingOverlaps' })
  })
})

describe('updateOpenings', () => {
  it('leaves fields alone when the patch has them as undefined', () => {
    const before = withDoor(3000).base.openings[0]
    const p = unwrap(updateOpenings(withDoor(3000), ['o1'], { width: undefined, sill: undefined }))
    expect(p.base.openings[0]).toEqual(before)
  })

  it('changes the width and keeps the opening on the wall', () => {
    const p = unwrap(updateOpenings(withDoor(3000), ['o1'], { width: 1200 }))
    expect(p.base.openings[0]).toMatchObject({ width: 1200, offset: 2800 })
  })

  it("applies the new kind's height and sill unless they are given", () => {
    const p = unwrap(updateOpenings(withDoor(0), ['o1'], { kind: 'window' }))
    expect(p.base.openings[0]).toMatchObject({
      kind: 'window',
      width: 900,
      height: 1200,
      sill: 900,
    })
    const q = unwrap(updateOpenings(withDoor(0), ['o1'], { kind: 'window', sill: 800 }))
    expect(q.base.openings[0].sill).toBe(800)
  })

  it('flips hinge and swing', () => {
    const p = unwrap(updateOpenings(withDoor(0), ['o1'], { hinge: 'b', swing: 'right' }))
    expect(p.base.openings[0]).toMatchObject({ hinge: 'b', swing: 'right' })
  })

  it('rejects invalid values', () => {
    expect(updateOpenings(withDoor(0), ['o1'], { width: 0 })).toEqual({
      ok: false,
      error: 'invalidValue',
    })
    expect(updateOpenings(withDoor(0), ['o1'], { sill: -1 })).toEqual({
      ok: false,
      error: 'invalidValue',
    })
    expect(updateOpenings(withDoor(0), ['o1'], { width: 5000 })).toEqual({
      ok: false,
      error: 'openingDoesNotFit',
    })
  })

  it('rejects updates that create overlaps', () => {
    const p = makeProject({
      walls: [wall],
      openings: [makeOpening('o1', 'w1', { offset: 0 }), makeOpening('o2', 'w1', { offset: 1000 })],
    })
    expect(updateOpenings(p, ['o1'], { width: 1500 })).toEqual({
      ok: false,
      error: 'openingOverlaps',
    })
  })
})

describe('clampOpeningOffsets', () => {
  it('pulls openings back onto shortened walls', () => {
    const p = makeProject({
      walls: [makeWall('w1', [0, 0], [2000, 0])],
      openings: [makeOpening('o1', 'w1', { offset: 1500 })],
    })
    expect(clampOpeningOffsets(p).base.openings[0].offset).toBe(1100)
  })

  it('returns the same project when nothing changes', () => {
    const p = withDoor(0)
    expect(clampOpeningOffsets(p)).toBe(p)
  })
})

describe('hitTestOpening', () => {
  it('finds the opening under the point', () => {
    const p = withDoor(1550)
    expect(hitTestOpening(p, { x: 2000, y: 20 }, 10)?.id).toBe('o1')
    expect(hitTestOpening(p, { x: 500, y: 0 }, 10)).toBe(null)
  })
})

describe('openings in a plan', () => {
  const plan = variantLayer(PLAN_ID)
  const planWall = makeWall('pw', [0, 3000], [4000, 3000])

  it("adds an opening on a standing base wall to the plan's own openings", () => {
    const p = unwrap(addOpening(withWall(), 'w1', 'door', 2000, sequentialIds('po'), plan))
    expect(p.base.openings).toEqual([])
    expect(p.variants[0].openings).toEqual([
      {
        id: 'po1',
        wallId: 'w1',
        kind: 'door',
        offset: 1550,
        width: 900,
        height: 2100,
        sill: 0,
        hinge: 'a',
        swing: 'left',
      },
    ])
  })

  it("adds an opening on one of the plan's own walls", () => {
    const p0 = withPlan(withWall(), { walls: [planWall] })
    const p = unwrap(addOpening(p0, 'pw', 'window', 2000, sequentialIds('po'), plan))
    expect(p.variants[0].openings[0]).toMatchObject({ id: 'po1', wallId: 'pw', offset: 1400 })
  })

  it('refuses walls that do not stand in the layer, and unknown plans', () => {
    const unknown = { ok: false, error: 'unknownElement' }
    const demolished = withPlan(withWall(), { demolishedBaseWallIds: ['w1'] })
    expect(addOpening(demolished, 'w1', 'door', 2000, sequentialIds(), plan)).toEqual(unknown)
    const planned = withPlan(withWall(), { walls: [planWall] })
    expect(addOpening(planned, 'pw', 'door', 2000, sequentialIds())).toEqual(unknown)
    expect(
      addOpening(withWall(), 'w1', 'door', 2000, sequentialIds(), variantLayer('nope')),
    ).toEqual(unknown)
  })

  it('checks overlaps against standing base openings but not demolished ones', () => {
    // o1 occupies 1550–2450; the new door would occupy 1850–2750.
    expect(addOpening(withDoor(1550), 'w1', 'door', 2300, sequentialIds(), plan)).toEqual({
      ok: false,
      error: 'openingOverlaps',
    })
    const demolished = withPlan(withDoor(1550), { demolishedBaseOpeningIds: ['o1'] })
    expect(addOpening(demolished, 'w1', 'door', 2300, sequentialIds('po'), plan).ok).toBe(true)
  })

  it("moves only the plan's own openings", () => {
    const p0 = withPlan(withDoor(0), { openings: [makeOpening('po', 'w1', { offset: 3000 })] })
    const moved = unwrap(moveOpening(p0, 'po', 2000, plan))
    expect(moved.variants[0].openings[0].offset).toBe(1550)
    expect(moved.base.openings[0].offset).toBe(0)
    const unknown = { ok: false, error: 'unknownElement' }
    expect(moveOpening(p0, 'o1', 2000, plan)).toEqual(unknown)
    expect(moveOpening(p0, 'po', 2000)).toEqual(unknown)
    // Centred on 500, po would occupy 50–950 and overlap o1 (0–900).
    expect(moveOpening(p0, 'po', 500, plan)).toEqual({ ok: false, error: 'openingOverlaps' })
  })

  it("updates only the plan's own openings", () => {
    const p0 = withPlan(withDoor(0), { openings: [makeOpening('po', 'w1', { offset: 3000 })] })
    const p = unwrap(updateOpenings(p0, ['o1', 'po'], { swing: 'right' }, plan))
    expect(p.base.openings[0].swing).toBe('left')
    expect(p.variants[0].openings[0].swing).toBe('right')
  })

  it('checks updated widths against standing base openings', () => {
    // po occupies 1000–1900; 1200 wide it would reach 2200 and overlap o1 (2000–2900).
    const p0 = withPlan(withDoor(2000), { openings: [makeOpening('po', 'w1', { offset: 1000 })] })
    expect(updateOpenings(p0, ['po'], { width: 1200 }, plan)).toEqual({
      ok: false,
      error: 'openingOverlaps',
    })
    const demolished = withPlan(p0, { demolishedBaseOpeningIds: ['o1'] })
    const p = unwrap(updateOpenings(demolished, ['po'], { width: 1200 }, plan))
    expect(p.variants[0].openings[0]).toMatchObject({ width: 1200, offset: 1000 })
  })

  it('hit-tests only the openings that stand in the plan', () => {
    const p0 = withPlan(
      makeProject({
        walls: [wall],
        openings: [
          makeOpening('o1', 'w1', { offset: 0 }),
          makeOpening('o2', 'w1', { offset: 3000 }),
        ],
      }),
      {
        demolishedBaseOpeningIds: ['o2'],
        walls: [planWall],
        openings: [makeOpening('po', 'pw', { offset: 1550 })],
      },
    )
    expect(hitTestOpening(p0, { x: 400, y: 0 }, 10, plan)?.id).toBe('o1')
    expect(hitTestOpening(p0, { x: 3400, y: 0 }, 10, plan)).toBe(null)
    expect(hitTestOpening(p0, { x: 2000, y: 3000 }, 10, plan)?.id).toBe('po')
    expect(hitTestOpening(p0, { x: 3400, y: 0 }, 10)?.id).toBe('o2')
    expect(hitTestOpening(p0, { x: 2000, y: 3000 }, 10)).toBe(null)
  })

  it('clamps plan openings on base walls and on plan walls', () => {
    const p0 = withPlan(makeProject({ walls: [makeWall('w1', [0, 0], [2000, 0])] }), {
      walls: [makeWall('pw', [0, 3000], [1000, 3000])],
      openings: [
        makeOpening('po1', 'w1', { offset: 1500 }),
        makeOpening('po2', 'pw', { offset: 500 }),
      ],
    })
    expect(clampOpeningOffsets(p0).variants[0].openings.map((o) => o.offset)).toEqual([1100, 100])
  })

  it('returns the same project when no plan opening needs clamping', () => {
    const p0 = withPlan(withDoor(0), { openings: [makeOpening('po', 'w1', { offset: 2000 })] })
    expect(clampOpeningOffsets(p0)).toBe(p0)
  })
})
