import { describe, expect, it } from 'vitest'
import { polygonArea } from '../geometry/polygon'
import { sequentialIds } from './ids'
import { BASE_LAYER, variantLayer } from './layers'
import { makeOpening, makeProject, makeRoom, makeWall, PLAN_ID, unwrap, withPlan } from './testing'
import type { Project } from './types'
import { addVariant } from './variants'
import { slideRange, slideWall } from './slideWall'

const exterior = { kind: 'exterior' as const }
const box = [
  makeWall('w1', [0, 0], [4000, 0], exterior),
  makeWall('w2', [4000, 0], [4000, 3000], exterior),
  makeWall('w3', [4000, 3000], [0, 3000], exterior),
  makeWall('w4', [0, 3000], [0, 0], exterior),
]
const rect = (x1: number, x2: number): [number, number][] => [
  [x1, 50],
  [x2, 50],
  [x2, 2950],
  [x1, 2950],
]

/** The box, divided by partition p1 at x = 2000 with a door, and a plan with a room each side. */
function divided(): Project {
  return withPlan(
    makeProject({
      walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])],
      openings: [makeOpening('o1', 'p1', { offset: 1000 })],
    }),
    { rooms: [makeRoom('r1', rect(50, 1950)), makeRoom('r2', rect(2050, 3950))] },
  )
}

const rooms = (project: Project, variant = 0) =>
  project.variants[variant].rooms.map((r) => r.polygon.map((p) => [p.x, p.y]))
const partition = (project: Project) => project.base.walls.find((w) => w.id === 'p1')

describe('slideRange', () => {
  it('lets a partition resting on walls at both ends slide as far as those walls reach', () => {
    expect(slideRange(divided(), BASE_LAYER, 'p1')).toEqual({
      normal: { x: 1, y: 0 },
      min: -2000,
      max: 2000,
    })
  })

  it('refuses outer and load-bearing walls', () => {
    expect(slideRange(divided(), BASE_LAYER, 'w1')).toBe(null)
    const bearing = makeProject({
      walls: [...box, makeWall('p1', [2000, 0], [2000, 3000], { kind: 'loadBearing' })],
    })
    expect(slideRange(bearing, BASE_LAYER, 'p1')).toBe(null)
  })

  it('refuses a partition with a free end, or with another wall ending on it', () => {
    const free = makeProject({ walls: [...box, makeWall('p2', [1000, 0], [1000, 1500])] })
    expect(slideRange(free, BASE_LAYER, 'p2')).toBe(null)
    const branched = makeProject({
      walls: [
        ...box,
        makeWall('p1', [2000, 0], [2000, 3000]),
        makeWall('q1', [2000, 1500], [4000, 1500]),
      ],
    })
    expect(slideRange(branched, BASE_LAYER, 'p1')).toBe(null)
  })

  it("refuses a structure partition on which a plan's own wall ends, unless the plan demolishes it", () => {
    const two = unwrap(addVariant(divided(), { id: 'plan-a', name: 'Plan A' }, sequentialIds('c')))
    const branchedInPlanA = (demolishedBaseWallIds: string[]): Project => ({
      ...two,
      variants: two.variants.map((v) =>
        v.id === 'plan-a'
          ? { ...v, walls: [makeWall('q1', [2000, 500], [4000, 500])], demolishedBaseWallIds }
          : v,
      ),
    })
    expect(slideRange(branchedInPlanA([]), BASE_LAYER, 'p1')).toBe(null)
    expect(slideWall(branchedInPlanA([]), BASE_LAYER, 'p1', 500)).toEqual({
      ok: false,
      error: 'unknownElement',
    })
    expect(slideRange(branchedInPlanA(['p1']), BASE_LAYER, 'p1')).toMatchObject({
      min: -2000,
      max: 2000,
    })
  })

  it("lets a plan slide its own partitions, but not the structure's", () => {
    const planned = withPlan(makeProject({ walls: box }), {
      walls: [makeWall('n1', [2000, 0], [2000, 3000])],
    })
    expect(slideRange(planned, variantLayer(PLAN_ID), 'n1')).toMatchObject({
      min: -2000,
      max: 2000,
    })
    expect(slideRange(divided(), variantLayer(PLAN_ID), 'p1')).toBe(null)
  })
})

describe('slideWall', () => {
  it('slides the partition along the walls at its ends, and the rooms on both sides follow', () => {
    const slid = unwrap(slideWall(divided(), BASE_LAYER, 'p1', 500))
    expect(partition(slid)).toMatchObject({ a: { x: 2500, y: 0 }, b: { x: 2500, y: 3000 } })
    expect(slid.base.openings[0]).toMatchObject({ wallId: 'p1', offset: 1000 })
    expect(rooms(slid)).toEqual([
      [
        [50, 50],
        [2450, 50],
        [2450, 2950],
        [50, 2950],
      ],
      [
        [2550, 50],
        [3950, 50],
        [3950, 2950],
        [2550, 2950],
      ],
    ])
    expect(polygonArea(slid.variants[0].rooms[0].polygon)).toBe(2400 * 2900)
    expect(slid.base.walls.filter((w) => w.id !== 'p1')).toEqual(box)
  })

  it('stops at the ends of the walls it rests on', () => {
    const bare = makeProject({ walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])] })
    const slid = unwrap(slideWall(bare, BASE_LAYER, 'p1', -5000))
    expect(partition(slid)).toMatchObject({ a: { x: 0, y: 0 }, b: { x: 0, y: 3000 } })
  })

  it('refuses a slide that would squeeze a room to nothing or turn it inside out', () => {
    expect(slideWall(divided(), BASE_LAYER, 'p1', 1900)).toEqual({
      ok: false,
      error: 'invalidRoom',
    })
    expect(slideWall(divided(), BASE_LAYER, 'p1', 1950)).toEqual({
      ok: false,
      error: 'invalidRoom',
    })
  })

  it('moves rooms only in plans where the wall stands', () => {
    const two = unwrap(
      addVariant(
        divided(),
        { id: 'plan-b', name: 'Plan B', copyFrom: PLAN_ID },
        sequentialIds('c'),
      ),
    )
    const demolished: Project = {
      ...two,
      variants: two.variants.map((v) =>
        v.id === 'plan-b' ? { ...v, demolishedBaseWallIds: ['p1'] } : v,
      ),
    }
    const slid = unwrap(slideWall(demolished, BASE_LAYER, 'p1', 500))
    expect(rooms(slid, 0)[0][1]).toEqual([2450, 50])
    expect(rooms(slid, 1)).toEqual(rooms(demolished, 1))
  })

  it("slides a plan's own partition and its rooms, leaving the structure alone", () => {
    const planned = withPlan(makeProject({ walls: box }), {
      walls: [makeWall('n1', [2000, 0], [2000, 3000])],
      rooms: [makeRoom('r1', rect(50, 1950))],
    })
    const slid = unwrap(slideWall(planned, variantLayer(PLAN_ID), 'n1', -500))
    expect(slid.variants[0].walls[0]).toMatchObject({
      a: { x: 1500, y: 0 },
      b: { x: 1500, y: 3000 },
    })
    expect(rooms(slid)[0][1]).toEqual([1450, 50])
    expect(slid.base).toEqual(planned.base)
  })

  it('refuses walls that cannot slide', () => {
    expect(slideWall(divided(), BASE_LAYER, 'w1', 100)).toEqual({
      ok: false,
      error: 'unknownElement',
    })
  })
})
