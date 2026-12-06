import { describe, expect, it } from 'vitest'
import { sequentialIds } from './ids'
import { emptyVariant } from './project'
import { addRoom, findRoomAt, moveRoomCorner, setRoomPolygon, updateRooms } from './rooms'
import { makeProject, makeRoom, PLAN_ID, unwrap, withPlan } from './testing'
import type { Project } from './types'

const pts = (corners: [number, number][]) => corners.map(([x, y]) => ({ x, y }))

const square: [number, number][] = [
  [0, 0],
  [4000, 0],
  [4000, 3000],
  [0, 3000],
]

const unknownElement = { ok: false, error: 'unknownElement' }
const invalidRoom = { ok: false, error: 'invalidRoom' }

/** A plan with apartments u1 and u2 and rooms r1 (in u1), r2, r3. */
const furnished = (): Project =>
  withPlan(makeProject(), {
    units: [
      { id: 'u1', name: 'A', color: '#2563eb' },
      { id: 'u2', name: 'B', color: '#db2777' },
    ],
    rooms: [
      makeRoom('r1', square, { unitId: 'u1' }),
      makeRoom('r2', square),
      makeRoom('r3', square),
    ],
  })

describe('addRoom', () => {
  it('rounds, drops repeated and straight-through corners, and trims the name', () => {
    const outline = [
      { x: 0.4, y: 0 },
      { x: 2000, y: 0 }, // on the straight edge to (4000, 0)
      { x: 4000, y: 0.3 },
      { x: 4000, y: 3000 },
      { x: 0, y: 3000 },
      { x: 0, y: -0.2 }, // repeats the first corner
    ]
    const p = unwrap(addRoom(makeProject(), PLAN_ID, outline, ' Kitchen ', sequentialIds('r')))
    expect(p.variants[0].rooms).toEqual([{ id: 'r1', name: 'Kitchen', polygon: pts(square) }])
  })

  it('rejects outlines that are not simple polygons', () => {
    const add = (corners: [number, number][]) =>
      addRoom(makeProject(), PLAN_ID, pts(corners), 'Room 1', sequentialIds())
    expect(
      add([
        [0, 0],
        [1000, 0],
      ]),
    ).toEqual(invalidRoom)
    expect(
      add([
        [0, 0],
        [1000, 0],
        [2000, 0],
      ]),
    ).toEqual(invalidRoom)
    // A bow tie: the edges (0,0)–(1000,1000) and (1000,0)–(0,1000) cross.
    expect(
      add([
        [0, 0],
        [1000, 1000],
        [1000, 0],
        [0, 1000],
      ]),
    ).toEqual(invalidRoom)
  })

  it('rejects empty names and unknown plans', () => {
    expect(addRoom(makeProject(), PLAN_ID, pts(square), '  ', sequentialIds())).toEqual({
      ok: false,
      error: 'invalidValue',
    })
    expect(addRoom(makeProject(), 'nope', pts(square), 'Room 1', sequentialIds())).toEqual(
      unknownElement,
    )
  })
})

describe('updateRooms', () => {
  it('renames the listed rooms', () => {
    const rooms = unwrap(updateRooms(furnished(), PLAN_ID, ['r1', 'r2'], { name: ' Bedroom ' }))
      .variants[0].rooms
    expect(rooms.map((r) => r.name)).toEqual(['Bedroom', 'Bedroom', 'Room'])
    expect(rooms[0].unitId).toBe('u1')
  })

  it('assigns rooms to an apartment of the same plan', () => {
    const rooms = unwrap(updateRooms(furnished(), PLAN_ID, ['r1', 'r2'], { unitId: 'u2' }))
      .variants[0].rooms
    expect(rooms.map((r) => r.unitId)).toEqual(['u2', 'u2', undefined])
  })

  it('removes rooms from their apartment with null', () => {
    const room = unwrap(updateRooms(furnished(), PLAN_ID, ['r1'], { unitId: null })).variants[0]
      .rooms[0]
    expect(room).toEqual(makeRoom('r1', square))
    expect(Object.hasOwn(room, 'unitId')).toBe(false)
  })

  it('leaves rooms alone when the patch has no values', () => {
    const p = furnished()
    const next = unwrap(updateRooms(p, PLAN_ID, ['r1'], { name: undefined, unitId: undefined }))
    expect(next.variants[0].rooms).toEqual(p.variants[0].rooms)
  })

  it('rejects empty names, unknown apartments, and apartments of other plans', () => {
    const p = furnished()
    const other: Project = {
      ...p,
      variants: [
        ...p.variants,
        { ...emptyVariant('v2', 'Plan A'), units: [{ id: 'ux', name: 'X', color: '#16a34a' }] },
      ],
    }
    expect(updateRooms(p, PLAN_ID, ['r1'], { name: ' ' })).toEqual({
      ok: false,
      error: 'invalidValue',
    })
    expect(updateRooms(p, PLAN_ID, ['r1'], { unitId: 'nope' })).toEqual(unknownElement)
    expect(updateRooms(other, PLAN_ID, ['r1'], { unitId: 'ux' })).toEqual(unknownElement)
    expect(updateRooms(p, 'nope', ['r1'], { name: 'Sauna' })).toEqual(unknownElement)
  })
})

describe('setRoomPolygon', () => {
  it('replaces the outline, rounded to whole millimetres', () => {
    const outline = [
      { x: 0, y: 0 },
      { x: 5000.4, y: 0 },
      { x: 5000, y: 3000 },
      { x: 0, y: 3000 },
    ]
    const room = unwrap(setRoomPolygon(furnished(), PLAN_ID, 'r2', outline)).variants[0].rooms[1]
    expect(room.polygon).toEqual(
      pts([
        [0, 0],
        [5000, 0],
        [5000, 3000],
        [0, 3000],
      ]),
    )
  })

  it('rejects invalid outlines and unknown rooms', () => {
    const line = pts([
      [0, 0],
      [1000, 0],
    ])
    expect(setRoomPolygon(furnished(), PLAN_ID, 'r2', line)).toEqual(invalidRoom)
    expect(setRoomPolygon(furnished(), PLAN_ID, 'nope', pts(square))).toEqual(unknownElement)
  })
})

describe('moveRoomCorner', () => {
  it('moves one corner, rounded to whole millimetres', () => {
    const room = unwrap(moveRoomCorner(furnished(), PLAN_ID, 'r2', 2, { x: 4500.6, y: 3500 }))
      .variants[0].rooms[1]
    expect(room.polygon).toEqual(
      pts([
        [0, 0],
        [4000, 0],
        [4501, 3500],
        [0, 3000],
      ]),
    )
  })

  it('merges a corner dropped onto its neighbour', () => {
    const room = unwrap(moveRoomCorner(furnished(), PLAN_ID, 'r2', 1, { x: 4000, y: 3000 }))
      .variants[0].rooms[1]
    expect(room.polygon).toEqual(
      pts([
        [0, 0],
        [4000, 3000],
        [0, 3000],
      ]),
    )
  })

  it('rejects moves that make the outline cross itself', () => {
    // (4000, 0) → (4000, 4000): the edge from (0, 0) now crosses the edge (4000, 3000)–(0, 3000).
    expect(moveRoomCorner(furnished(), PLAN_ID, 'r2', 1, { x: 4000, y: 4000 })).toEqual(invalidRoom)
  })

  it('rejects corners and rooms that do not exist', () => {
    const p = furnished()
    const to = { x: 10, y: 10 }
    expect(moveRoomCorner(p, PLAN_ID, 'r2', 4, to)).toEqual(unknownElement)
    expect(moveRoomCorner(p, PLAN_ID, 'r2', -1, to)).toEqual(unknownElement)
    expect(moveRoomCorner(p, PLAN_ID, 'r2', 1.5, to)).toEqual(unknownElement)
    expect(moveRoomCorner(p, PLAN_ID, 'nope', 0, to)).toEqual(unknownElement)
    expect(moveRoomCorner(p, 'nope', 'r2', 0, to)).toEqual(unknownElement)
  })
})

describe('findRoomAt', () => {
  const big = makeRoom('big', square)
  const small = makeRoom('small', [
    [1000, 1000],
    [2000, 1000],
    [2000, 2000],
    [1000, 2000],
  ])

  it('finds the topmost room that contains the point', () => {
    expect(findRoomAt([big, small], { x: 1500, y: 1500 })?.id).toBe('small')
    expect(findRoomAt([small, big], { x: 1500, y: 1500 })?.id).toBe('big')
    expect(findRoomAt([big, small], { x: 500, y: 500 })?.id).toBe('big')
  })

  it('returns null outside every room', () => {
    expect(findRoomAt([big, small], { x: 5000, y: 5000 })).toBe(null)
    expect(findRoomAt([], { x: 0, y: 0 })).toBe(null)
  })
})
