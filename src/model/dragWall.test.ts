import { describe, expect, it } from 'vitest'
import { polygonArea } from '../geometry/polygon'
import { dragWall, furthestShift, wallDrag } from './dragWall'
import { sequentialIds } from './ids'
import { BASE_LAYER, variantLayer } from './layers'
import { makeOpening, makeProject, makeRoom, makeWall, PLAN_ID, unwrap, withPlan } from './testing'
import type { Project, Wall } from './types'
import { addVariant } from './variants'

// Worked examples in millimetres, on wall centre lines. Walls are 100 mm thick; inner walls are
// partitions unless the test says otherwise.
const exterior = { kind: 'exterior' as const }
/** Outer walls of a 4000 × 3000 box. */
const box = [
  makeWall('w1', [0, 0], [4000, 0], exterior),
  makeWall('w2', [4000, 0], [4000, 3000], exterior),
  makeWall('w3', [4000, 3000], [0, 3000], exterior),
  makeWall('w4', [0, 3000], [0, 0], exterior),
]
const rect = (x1: number, x2: number, y1 = 50, y2 = 2950): [number, number][] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
]

/** The box divided by partition p1 at x = 2000 with a door, and a plan with a room each side. */
function divided(): Project {
  return withPlan(
    makeProject({
      walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])],
      openings: [makeOpening('o1', 'p1', { offset: 1000 })],
    }),
    { rooms: [makeRoom('r1', rect(50, 1950)), makeRoom('r2', rect(2050, 3950))] },
  )
}

/** The divided box with q1 branching off p1 to the right wall, and three rooms. */
function branched(): Project {
  return withPlan(
    makeProject({
      walls: [
        ...box,
        makeWall('p1', [2000, 0], [2000, 3000]),
        makeWall('q1', [2000, 1500], [4000, 1500]),
      ],
      openings: [makeOpening('o2', 'q1', { offset: 500 })],
    }),
    {
      rooms: [
        makeRoom('r1', rect(50, 1950)),
        makeRoom('r2', rect(2050, 3950, 50, 1450)),
        makeRoom('r3', rect(2050, 3950, 1550, 2950)),
      ],
    },
  )
}

/** A rectangle of partitions k1–k4 inside the box, from (1000, 1000) to (3000, 2000). */
const rectangle = [
  makeWall('k1', [1000, 1000], [3000, 1000]),
  makeWall('k2', [3000, 1000], [3000, 2000]),
  makeWall('k3', [3000, 2000], [1000, 2000]),
  makeWall('k4', [1000, 2000], [1000, 1000]),
]

const allWalls = (project: Project): Wall[] => [
  ...project.base.walls,
  ...project.variants.flatMap((v) => v.walls),
]
const ends = (project: Project, id: string) => {
  const w = allWalls(project).find((x) => x.id === id)
  return (
    w && [
      [w.a.x, w.a.y],
      [w.b.x, w.b.y],
    ]
  )
}
const rooms = (project: Project, variant = 0) =>
  project.variants[variant].rooms.map((r) => r.polygon.map((p) => [p.x, p.y]))
const offsetOf = (project: Project, id: string) =>
  [...project.base.openings, ...project.variants.flatMap((v) => v.openings)].find(
    (o) => o.id === id,
  )?.offset

describe('wallDrag', () => {
  it('drags inner walls, partitions and load-bearing ones, along their normal', () => {
    expect(wallDrag(divided(), BASE_LAYER, 'p1')).toEqual({ normal: { x: 1, y: 0 } })
    const bearing = makeProject({
      walls: [...box, makeWall('p1', [2000, 0], [2000, 3000], { kind: 'loadBearing' })],
    })
    expect(wallDrag(bearing, BASE_LAYER, 'p1')).toEqual({ normal: { x: 1, y: 0 } })
  })

  it("drags neither outer walls nor, in a plan's tab, the structure's walls", () => {
    expect(wallDrag(divided(), BASE_LAYER, 'w1')).toBe(null)
    expect(wallDrag(divided(), variantLayer(PLAN_ID), 'p1')).toBe(null)
    expect(dragWall(divided(), BASE_LAYER, 'w1', 100)).toEqual({
      ok: false,
      error: 'unknownElement',
    })
  })

  it('does not drag a wall held by walls pulling different ways, or by an outer wall', () => {
    const forked = makeProject({
      walls: [
        ...box,
        makeWall('p', [2000, 0], [2000, 1500]),
        makeWall('q1', [2000, 1500], [3000, 1500]),
        makeWall('q2', [2000, 1500], [3000, 2500]),
      ],
    })
    expect(wallDrag(forked, BASE_LAYER, 'p')).toBe(null)
    const cornered = makeProject({
      walls: [
        ...box,
        makeWall('p', [2000, 0], [2000, 1500]),
        makeWall('e1', [2000, 1500], [4000, 1500], exterior),
      ],
    })
    expect(wallDrag(cornered, BASE_LAYER, 'p')).toBe(null)
  })
})

describe('dragWall', () => {
  it('slides a dividing wall along the walls at its ends, and the rooms on both sides follow', () => {
    const moved = unwrap(dragWall(divided(), BASE_LAYER, 'p1', 500))
    expect(ends(moved, 'p1')).toEqual([
      [2500, 0],
      [2500, 3000],
    ])
    expect(offsetOf(moved, 'o1')).toBe(1000)
    expect(rooms(moved)).toEqual([rect(50, 2450), rect(2550, 3950)])
    expect(polygonArea(moved.variants[0].rooms[0].polygon)).toBe(2400 * 2900)
    expect(moved.base.walls.filter((w) => w.id !== 'p1')).toEqual(box)
  })

  it('slides an end along a slanted wall', () => {
    // t1 rises 1 mm for every 4 mm to the right; p rests on it at (2000, 500).
    const project = makeProject({
      walls: [
        makeWall('t1', [0, 0], [4000, 1000], exterior),
        makeWall('w3', [4000, 3000], [0, 3000], exterior),
        makeWall('p', [2000, 500], [2000, 3000]),
      ],
    })
    expect(ends(unwrap(dragWall(project, BASE_LAYER, 'p', 400)), 'p')).toEqual([
      [2400, 600],
      [2400, 3000],
    ])
  })

  it('stops where its face meets a wall alongside it, and can be dragged back', () => {
    const bare = makeProject({ walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])] })
    // w4's face is at x = 50 and p1's left face at x − 50, so p1 stops at x = 100.
    expect(dragWall(bare, BASE_LAYER, 'p1', -1901)).toEqual({ ok: false, error: 'wallBlocked' })
    expect(furthestShift(bare, BASE_LAYER, 'p1', 0, -5000)).toBe(-1900)
    const stopped = unwrap(dragWall(bare, BASE_LAYER, 'p1', -1900))
    expect(ends(stopped, 'p1')).toEqual([
      [100, 0],
      [100, 3000],
    ])
    expect(wallDrag(stopped, BASE_LAYER, 'p1')).toEqual({ normal: { x: 1, y: 0 } })
    expect(ends(unwrap(dragWall(stopped, BASE_LAYER, 'p1', 400)), 'p1')).toEqual([
      [500, 0],
      [500, 3000],
    ])
  })

  it('never passes through a partition alongside it, however far the drag goes', () => {
    const project = makeProject({
      walls: [
        ...box,
        makeWall('p1', [1000, 0], [1000, 3000]),
        makeWall('p2', [3000, 0], [3000, 3000]),
      ],
    })
    // Past p2, at x = 3500, nothing overlaps, but p1 would have crossed p2 to get there.
    expect(dragWall(project, BASE_LAYER, 'p1', 2500)).toEqual({ ok: false, error: 'wallBlocked' })
    // p1's right face meets p2's left face at x = 2950: p1 at x = 2900.
    expect(furthestShift(project, BASE_LAYER, 'p1', 0, 2500)).toBe(1900)
  })

  it('stops before a room is squeezed to nothing', () => {
    expect(dragWall(divided(), BASE_LAYER, 'p1', 1900)).toEqual({
      ok: false,
      error: 'invalidRoom',
    })
    expect(furthestShift(divided(), BASE_LAYER, 'p1', 0, 5000)).toBe(1899)
  })

  it('stretches a wall that ends on the dragged wall, and the rooms beside it follow', () => {
    const right = unwrap(dragWall(branched(), BASE_LAYER, 'p1', 500))
    expect(ends(right, 'q1')).toEqual([
      [2500, 1500],
      [4000, 1500],
    ])
    expect(rooms(right)).toEqual([
      rect(50, 2450),
      rect(2550, 3950, 50, 1450),
      rect(2550, 3950, 1550, 2950),
    ])
    const left = unwrap(dragWall(branched(), BASE_LAYER, 'p1', -500))
    expect(ends(left, 'q1')).toEqual([
      [1500, 1500],
      [4000, 1500],
    ])
  })

  it('keeps doors in a stretched wall in place, and stops before one no longer fits', () => {
    // o2 starts 500 mm from q1's start, at x = 2500.
    expect(offsetOf(unwrap(dragWall(branched(), BASE_LAYER, 'p1', -300)), 'o2')).toBe(800)
    expect(offsetOf(unwrap(dragWall(branched(), BASE_LAYER, 'p1', 500)), 'o2')).toBe(0)
    expect(dragWall(branched(), BASE_LAYER, 'p1', 501)).toEqual({
      ok: false,
      error: 'openingDoesNotFit',
    })
  })

  it('resizes a rectangle by one side: its neighbours stretch and the rooms follow', () => {
    const project = withPlan(
      makeProject({
        walls: [...box, ...rectangle],
        // o3 starts 400 mm from k3's start at (3000, 2000), so at x = 2600.
        openings: [makeOpening('o3', 'k3', { offset: 400 })],
      }),
      {
        rooms: [
          makeRoom('inside', rect(1050, 2950, 1050, 1950)),
          // A room right of the rectangle, wrapping its outer corners.
          makeRoom('right', rect(3050, 3950, 950, 2050)),
        ],
      },
    )
    const moved = unwrap(dragWall(project, BASE_LAYER, 'k2', 500))
    expect(ends(moved, 'k2')).toEqual([
      [3500, 1000],
      [3500, 2000],
    ])
    expect(ends(moved, 'k1')).toEqual([
      [1000, 1000],
      [3500, 1000],
    ])
    expect(ends(moved, 'k3')).toEqual([
      [3500, 2000],
      [1000, 2000],
    ])
    expect(offsetOf(moved, 'o3')).toBe(900)
    expect(rooms(moved)).toEqual([rect(1050, 3450, 1050, 1950), rect(3550, 3950, 950, 2050)])

    // k1 runs left to right, so its normal points up (y decreases).
    const raised = unwrap(
      dragWall(makeProject({ walls: [...box, ...rectangle] }), BASE_LAYER, 'k1', 200),
    )
    expect(ends(raised, 'k1')).toEqual([
      [1000, 800],
      [3000, 800],
    ])
    expect(ends(raised, 'k2')).toEqual([
      [3000, 800],
      [3000, 2000],
    ])
    expect(ends(raised, 'k4')).toEqual([
      [1000, 2000],
      [1000, 800],
    ])
  })

  it('extends a free-ended wall that the dragged wall rests on', () => {
    const project = makeProject({
      walls: [
        ...box,
        makeWall('h1', [0, 1500], [2000, 1500]),
        makeWall('p', [1000, 1500], [1000, 3000]),
      ],
    })
    const within = unwrap(dragWall(project, BASE_LAYER, 'p', 500))
    expect(ends(within, 'h1')).toEqual([
      [0, 1500],
      [2000, 1500],
    ])
    const beyond = unwrap(dragWall(project, BASE_LAYER, 'p', 1500))
    expect(ends(beyond, 'p')).toEqual([
      [2500, 1500],
      [2500, 3000],
    ])
    expect(ends(beyond, 'h1')).toEqual([
      [0, 1500],
      [2500, 1500],
    ])
  })

  it('stops at the end of a wall it rests on when another wall is attached there', () => {
    const project = makeProject({
      walls: [
        ...box,
        makeWall('h1', [0, 1500], [2000, 1500]),
        makeWall('j1', [2000, 1500], [2000, 0]),
        makeWall('p', [1000, 1500], [1000, 3000]),
      ],
    })
    expect(dragWall(project, BASE_LAYER, 'p', 1001)).toEqual({ ok: false, error: 'wallBlocked' })
    expect(furthestShift(project, BASE_LAYER, 'p', 0, 1500)).toBe(1000)
  })

  it("moves a plan's own door on a stretched structure wall, also where the dragged wall is demolished", () => {
    const project = withPlan(
      makeProject({
        walls: [
          ...box,
          makeWall('p1', [2000, 0], [2000, 3000]),
          makeWall('q1', [2000, 1500], [4000, 1500]),
        ],
      }),
      { demolishedBaseWallIds: ['p1'], openings: [makeOpening('d1', 'q1', { offset: 1000 })] },
    )
    expect(offsetOf(unwrap(dragWall(project, BASE_LAYER, 'p1', 500)), 'd1')).toBe(500)
  })

  it('keeps an end that slides along a slanted wall on it, at every shift', () => {
    // p rests on t1 0.95 mm off its centre line, within the 1 mm tolerance.
    const offset = makeProject({
      walls: [
        makeWall('t1', [0, 0], [3000, 1000], exterior),
        makeWall('p', [1503, 500], [1503, 3000]),
      ],
    })
    const shifts = Array.from({ length: 201 }, (_, i) => i - 100).filter((s) => s !== 0)
    expect(shifts.filter((s) => !dragWall(offset, BASE_LAYER, 'p', s).ok)).toEqual([])
    expect(furthestShift(offset, BASE_LAYER, 'p', 0, 100)).toBe(100)

    // A slanted wall between two slanted walls, dragged once and then again.
    const slanted = makeProject({
      walls: [
        makeWall('h1', [0, 0], [4000, 1000], exterior),
        makeWall('h2', [0, 3000], [4000, 4000], exterior),
        makeWall('p', [2000, 500], [1500, 3375]),
      ],
    })
    const once = unwrap(dragWall(slanted, BASE_LAYER, 'p', 37))
    expect(shifts.filter((s) => !dragWall(once, BASE_LAYER, 'p', s).ok)).toEqual([])
  })

  it('drags a straight run of walls together', () => {
    const project = makeProject({
      walls: [
        ...box,
        makeWall('s1', [2000, 0], [2000, 1500]),
        makeWall('s2', [2000, 1500], [2000, 3000]),
        makeWall('q1', [2000, 1500], [4000, 1500]),
      ],
    })
    const moved = unwrap(dragWall(project, BASE_LAYER, 's1', 500))
    expect(ends(moved, 's1')).toEqual([
      [2500, 0],
      [2500, 1500],
    ])
    expect(ends(moved, 's2')).toEqual([
      [2500, 1500],
      [2500, 3000],
    ])
    expect(ends(moved, 'q1')).toEqual([
      [2500, 1500],
      [4000, 1500],
    ])
  })

  it('stops before a stretched wall gets too short, or leaves a wall attached to it behind', () => {
    const stub = makeProject({
      walls: [
        ...box,
        makeWall('p1', [2000, 0], [2000, 3000]),
        makeWall('q1', [2000, 1500], [2100, 1500]),
      ],
    })
    expect(furthestShift(stub, BASE_LAYER, 'p1', 0, 500)).toBe(90)

    // m1 hangs from the middle of k1; moving k4 right shortens k1 from its start.
    const hung = makeProject({
      walls: [...box, ...rectangle, makeWall('m1', [2000, 1000], [2000, 0])],
    })
    expect(wallDrag(hung, BASE_LAYER, 'k4')).toEqual({ normal: { x: -1, y: 0 } })
    expect(dragWall(hung, BASE_LAYER, 'k4', -1001)).toEqual({ ok: false, error: 'wallBlocked' })
    expect(furthestShift(hung, BASE_LAYER, 'k4', 0, -1500)).toBe(-1000)
  })

  it("in the Structure tab, stretches plans' own walls and moves their rooms where the wall stands", () => {
    const planned = withPlan(
      makeProject({ walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])] }),
      {
        walls: [makeWall('n1', [2000, 500], [4000, 500])],
        rooms: [makeRoom('r1', rect(50, 1950))],
      },
    )
    const two = unwrap(
      addVariant(planned, { id: 'plan-b', name: 'Plan B', copyFrom: PLAN_ID }, sequentialIds('c')),
    )
    const project: Project = {
      ...two,
      variants: two.variants.map((v) =>
        v.id === 'plan-b' ? { ...v, demolishedBaseWallIds: ['p1'] } : v,
      ),
    }
    const moved = unwrap(dragWall(project, BASE_LAYER, 'p1', 500))
    expect(moved.variants[0].walls[0]).toMatchObject({ a: { x: 2500, y: 500 } })
    expect(rooms(moved, 0)).toEqual([rect(50, 2450)])
    // Plan B demolishes p1: its own copy of n1 and its rooms stay.
    expect(moved.variants[1].walls).toEqual(project.variants[1].walls)
    expect(rooms(moved, 1)).toEqual(rooms(project, 1))
  })

  it("in the Structure tab, moves a plan's room around the corner of the plan's own wall", () => {
    const planned = withPlan(
      makeProject({ walls: [...box, makeWall('p', [2000, 0], [2000, 1500])] }),
      {
        walls: [makeWall('n', [2000, 1500], [4000, 1500])],
        rooms: [
          makeRoom('around', [
            [50, 50],
            [1950, 50],
            [1950, 1550],
            [3950, 1550],
            [3950, 2950],
            [50, 2950],
          ]),
        ],
      },
    )
    const moved = unwrap(dragWall(planned, BASE_LAYER, 'p', 500))
    expect(ends(moved, 'n')).toEqual([
      [2500, 1500],
      [4000, 1500],
    ])
    expect(rooms(moved)).toEqual([
      [
        [50, 50],
        [2450, 50],
        [2450, 1550],
        [3950, 1550],
        [3950, 2950],
        [50, 2950],
      ],
    ])
  })

  it("pulls a plan's door back onto a structure wall it demolished that got shorter", () => {
    const project = withPlan(
      makeProject({
        walls: [
          ...box,
          makeWall('p1', [2000, 0], [2000, 3000]),
          makeWall('q1', [2000, 1500], [4000, 1500]),
        ],
      }),
      { demolishedBaseWallIds: ['q1'], openings: [makeOpening('d2', 'q1', { offset: 1000 })] },
    )
    // q1 becomes 1000 mm long; the 900 mm door fits only from offset 100.
    expect(offsetOf(unwrap(dragWall(project, BASE_LAYER, 'p1', 1000)), 'd2')).toBe(100)
  })

  it("does not drag a plan's own wall that meets a structure wall at a corner", () => {
    const planned = withPlan(
      makeProject({ walls: [...box, makeWall('b1', [2000, 0], [2000, 1500])] }),
      {
        walls: [makeWall('n1', [2000, 1500], [4000, 1500])],
      },
    )
    expect(wallDrag(planned, variantLayer(PLAN_ID), 'n1')).toBe(null)
  })

  it("does not drag a structure wall when a plan's own wall on it cannot stretch", () => {
    const planned = withPlan(
      makeProject({ walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])] }),
      { walls: [makeWall('n1', [2000, 500], [4000, 500], exterior)] },
    )
    expect(wallDrag(planned, BASE_LAYER, 'p1')).toBe(null)
  })

  it("in a plan's tab, drags its own wall between the structure's walls and leaves them alone", () => {
    const planned = withPlan(makeProject({ walls: box }), {
      walls: [makeWall('n1', [2000, 0], [2000, 3000])],
      rooms: [makeRoom('r1', rect(50, 1950))],
    })
    const moved = unwrap(dragWall(planned, variantLayer(PLAN_ID), 'n1', -500))
    expect(ends(moved, 'n1')).toEqual([
      [1500, 0],
      [1500, 3000],
    ])
    expect(rooms(moved)).toEqual([rect(50, 1450)])
    expect(moved.base).toEqual(planned.base)
  })
})
