import { describe, expect, it } from 'vitest'
import { sequentialIds } from './ids'
import { variantLayer } from './layers'
import { makeOpening, makeProject, makeRoom, makeWall, PLAN_ID, unwrap, withPlan } from './testing'
import type { FurnitureItem, Project } from './types'
import {
  addRectangle,
  addWall,
  applyHeightToAllWalls,
  deleteElements,
  moveWallEndpoint,
  updateWalls,
} from './walls'

const spec = { kind: 'partition' as const, thickness: 100, height: 2600 }

const corner = () =>
  makeProject({
    walls: [makeWall('w1', [0, 0], [1000, 0]), makeWall('w2', [1000, 0], [1000, 1000])],
  })

const withVariantContent = (p: Project): Project => ({
  ...p,
  variants: [
    {
      ...p.variants[0],
      walls: [makeWall('vw', [0, 2000], [1000, 2000])],
      demolishedBaseWallIds: ['w1'],
      demolishedBaseOpeningIds: ['o1'],
      units: [{ id: 'u1', name: 'A', color: '#ff0000', entranceOpeningIds: ['o1'] }],
    },
  ],
})

describe('addWall', () => {
  it('adds a wall with end points rounded to whole millimetres', () => {
    const p = unwrap(
      addWall(makeProject(), { x: 0.4, y: 0 }, { x: 1000.6, y: 0 }, spec, sequentialIds('w')),
    )
    expect(p.base.walls).toEqual([{ id: 'w1', a: { x: 0, y: 0 }, b: { x: 1001, y: 0 }, ...spec }])
  })

  it('rejects walls whose ends are the same point', () => {
    expect(
      addWall(makeProject(), { x: 0, y: 0 }, { x: 0.2, y: 0.3 }, spec, sequentialIds()),
    ).toEqual({ ok: false, error: 'zeroLengthWall' })
  })

  it('rejects thickness or height that is not a positive whole number', () => {
    expect(
      addWall(
        makeProject(),
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { ...spec, thickness: 0 },
        sequentialIds(),
      ),
    ).toEqual({ ok: false, error: 'invalidValue' })
  })
})

describe('addRectangle', () => {
  it('adds four connected walls', () => {
    const p = unwrap(
      addRectangle(makeProject(), { x: 0, y: 0 }, { x: 4000, y: 3000 }, spec, sequentialIds('w')),
    )
    expect(p.base.walls.map((w) => [w.a, w.b])).toEqual([
      [
        { x: 0, y: 0 },
        { x: 4000, y: 0 },
      ],
      [
        { x: 4000, y: 0 },
        { x: 4000, y: 3000 },
      ],
      [
        { x: 4000, y: 3000 },
        { x: 0, y: 3000 },
      ],
      [
        { x: 0, y: 3000 },
        { x: 0, y: 0 },
      ],
    ])
  })

  it('rejects flat rectangles', () => {
    expect(
      addRectangle(makeProject(), { x: 0, y: 0 }, { x: 4000, y: 0 }, spec, sequentialIds()),
    ).toEqual({ ok: false, error: 'degenerateRectangle' })
  })
})

describe('updateWalls', () => {
  it('updates only the listed walls, in the base and in variants', () => {
    const p = unwrap(updateWalls(withVariantContent(corner()), ['w1', 'vw'], { height: 2800 }))
    expect(p.base.walls.map((w) => w.height)).toEqual([2800, 2600])
    expect(p.variants[0].walls[0].height).toBe(2800)
  })

  it('rejects invalid values', () => {
    expect(updateWalls(corner(), ['w1'], { thickness: -1 })).toEqual({
      ok: false,
      error: 'invalidValue',
    })
  })

  it('leaves fields alone when the patch has them as undefined', () => {
    const before = corner().base.walls[0]
    const p = unwrap(updateWalls(corner(), ['w1'], { height: undefined, thickness: 150 }))
    expect(p.base.walls[0]).toEqual({ ...before, thickness: 150 })
    expect(p.base.walls[0].height).toBe(before.height)
  })
})

describe('moveWallEndpoint', () => {
  it('moves every wall end at that point', () => {
    const p = unwrap(moveWallEndpoint(corner(), { x: 1000, y: 0 }, { x: 1200, y: 10.4 }))
    expect(p.base.walls[0].b).toEqual({ x: 1200, y: 10 })
    expect(p.base.walls[1].a).toEqual({ x: 1200, y: 10 })
  })

  it('rejects moves that collapse a wall', () => {
    expect(moveWallEndpoint(corner(), { x: 1000, y: 0 }, { x: 0, y: 0 })).toEqual({
      ok: false,
      error: 'zeroLengthWall',
    })
  })

  it('keeps openings on walls that get shorter', () => {
    const p = makeProject({
      walls: [makeWall('w1', [0, 0], [4000, 0])],
      openings: [makeOpening('o1', 'w1', { offset: 3000 })],
    })
    const moved = unwrap(moveWallEndpoint(p, { x: 4000, y: 0 }, { x: 2000, y: 0 }))
    expect(moved.base.openings[0].offset).toBe(1100)
  })

  it('fails when no wall ends at that point', () => {
    expect(moveWallEndpoint(corner(), { x: 5, y: 5 }, { x: 6, y: 6 })).toEqual({
      ok: false,
      error: 'unknownElement',
    })
  })
})

describe('deleteElements', () => {
  it('removes walls together with their openings', () => {
    const p = makeProject({
      walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [0, 0], [0, 4000])],
      openings: [makeOpening('o1', 'w1'), makeOpening('o2', 'w2')],
    })
    const next = unwrap(deleteElements(p, ['w1']))
    expect(next.base.walls.map((w) => w.id)).toEqual(['w2'])
    expect(next.base.openings.map((o) => o.id)).toEqual(['o2'])
  })

  it('removes only the listed openings', () => {
    const p = makeProject({
      walls: [makeWall('w1', [0, 0], [4000, 0])],
      openings: [makeOpening('o1', 'w1'), makeOpening('o2', 'w1', { offset: 2000 })],
    })
    expect(unwrap(deleteElements(p, ['o1'])).base.openings.map((o) => o.id)).toEqual(['o2'])
  })

  it('prunes references to deleted elements in variants', () => {
    const p = withVariantContent(
      makeProject({
        walls: [makeWall('w1', [0, 0], [4000, 0])],
        openings: [makeOpening('o1', 'w1')],
      }),
    )
    const variant = unwrap(deleteElements(p, ['w1'])).variants[0]
    expect(variant.demolishedBaseWallIds).toEqual([])
    expect(variant.demolishedBaseOpeningIds).toEqual([])
    expect(variant.units).toEqual([{ id: 'u1', name: 'A', color: '#ff0000' }])
  })
})

describe('applyHeightToAllWalls', () => {
  it('sets every wall and the project default to the height', () => {
    const p = unwrap(applyHeightToAllWalls(withVariantContent(corner()), 3000))
    expect(p.defaultWallHeight).toBe(3000)
    expect(p.base.walls.map((w) => w.height)).toEqual([3000, 3000])
    expect(p.variants[0].walls[0].height).toBe(3000)
  })

  it('rejects invalid heights', () => {
    expect(applyHeightToAllWalls(corner(), 0)).toEqual({ ok: false, error: 'invalidValue' })
  })
})

describe('walls in a plan', () => {
  const plan = variantLayer(PLAN_ID)
  const origin = { x: 0, y: 0 }

  it('adds walls to the plan, not the base', () => {
    const p = unwrap(
      addWall(makeProject(), origin, { x: 1000, y: 0 }, spec, sequentialIds('pw'), plan),
    )
    expect(p.base.walls).toEqual([])
    expect(p.variants[0].walls).toEqual([
      { id: 'pw1', a: { x: 0, y: 0 }, b: { x: 1000, y: 0 }, ...spec },
    ])
  })

  it('adds rectangles to the plan', () => {
    const p = unwrap(
      addRectangle(makeProject(), origin, { x: 4000, y: 3000 }, spec, sequentialIds('pw'), plan),
    )
    expect(p.base.walls).toEqual([])
    expect(p.variants[0].walls.map((w) => w.id)).toEqual(['pw1', 'pw2', 'pw3', 'pw4'])
  })

  it('refuses unknown plans', () => {
    const unknown = variantLayer('nope')
    const far = { x: 1000, y: 1000 }
    expect(addWall(makeProject(), origin, far, spec, sequentialIds(), unknown)).toEqual({
      ok: false,
      error: 'unknownElement',
    })
    expect(addRectangle(makeProject(), origin, far, spec, sequentialIds(), unknown)).toEqual({
      ok: false,
      error: 'unknownElement',
    })
  })

  it("moves only the layer's own wall ends", () => {
    const p0 = withPlan(corner(), { walls: [makeWall('pw', [1000, 0], [2000, 0])] })
    const inPlan = unwrap(moveWallEndpoint(p0, { x: 1000, y: 0 }, { x: 1100, y: 0 }, plan))
    expect(inPlan.variants[0].walls[0].a).toEqual({ x: 1100, y: 0 })
    expect(inPlan.base).toBe(p0.base)
    const inBase = unwrap(moveWallEndpoint(p0, { x: 1000, y: 0 }, { x: 1100, y: 0 }))
    expect(inBase.base.walls[0].b).toEqual({ x: 1100, y: 0 })
    expect(inBase.base.walls[1].a).toEqual({ x: 1100, y: 0 })
    expect(inBase.variants[0].walls[0].a).toEqual({ x: 1000, y: 0 })
  })

  it('does not move base wall ends from a plan', () => {
    expect(moveWallEndpoint(corner(), origin, { x: 10, y: 0 }, plan)).toEqual({
      ok: false,
      error: 'unknownElement',
    })
  })

  it('keeps plan openings on plan walls that get shorter', () => {
    const p0 = withPlan(makeProject(), {
      walls: [makeWall('pw', [0, 0], [4000, 0])],
      openings: [makeOpening('po', 'pw', { offset: 3000 })],
    })
    const moved = unwrap(moveWallEndpoint(p0, { x: 4000, y: 0 }, { x: 2000, y: 0 }, plan))
    expect(moved.variants[0].openings[0].offset).toBe(1100)
  })
})

describe('deleteElements in plans', () => {
  const triangle: [number, number][] = [
    [0, 0],
    [1000, 0],
    [1000, 1000],
  ]
  const sofa: FurnitureItem = {
    id: 'f1',
    catalogId: 'sofa',
    position: { x: 0, y: 0 },
    rotationDeg: 0,
    width: 2000,
    depth: 900,
  }

  it('removes plan openings whose wall is deleted', () => {
    const p0 = withPlan(makeProject({ walls: [makeWall('w1', [0, 0], [4000, 0])] }), {
      walls: [makeWall('pw', [0, 3000], [4000, 3000])],
      openings: [
        makeOpening('po1', 'pw'),
        makeOpening('po2', 'w1'),
        makeOpening('po3', 'w1', { offset: 2000 }),
      ],
    })
    const withoutPlanWall = unwrap(deleteElements(p0, ['pw'])).variants[0]
    expect(withoutPlanWall.walls).toEqual([])
    expect(withoutPlanWall.openings.map((o) => o.id)).toEqual(['po2', 'po3'])
    const withoutBaseWall = unwrap(deleteElements(p0, ['w1']))
    expect(withoutBaseWall.base.walls).toEqual([])
    expect(withoutBaseWall.variants[0].openings.map((o) => o.id)).toEqual(['po1'])
  })

  it('deletes rooms, apartments, and furniture, and unassigns rooms of deleted apartments', () => {
    const p0 = withPlan(makeProject(), {
      units: [
        { id: 'u1', name: 'A', color: '#2563eb' },
        { id: 'u2', name: 'B', color: '#db2777' },
      ],
      rooms: [
        makeRoom('r1', triangle, { unitId: 'u1' }),
        makeRoom('r2', triangle, { unitId: 'u2' }),
        makeRoom('r3', triangle, { unitId: 'u2' }),
      ],
      furniture: [sofa, { ...sofa, id: 'f2' }],
    })
    const v = unwrap(deleteElements(p0, ['u1', 'r3', 'f1'])).variants[0]
    expect(v.units).toEqual([{ id: 'u2', name: 'B', color: '#db2777' }])
    expect(v.rooms).toEqual([makeRoom('r1', triangle), makeRoom('r2', triangle, { unitId: 'u2' })])
    expect(Object.hasOwn(v.rooms[0], 'unitId')).toBe(false)
    expect(v.furniture.map((f) => f.id)).toEqual(['f2'])
  })
})
