import { describe, expect, it } from 'vitest'
import { sequentialIds } from './ids'
import { makeOpening, makeProject, makeRoom, makeWall, PLAN_ID, unwrap, withPlan } from './testing'
import type { Project } from './types'
import { addUnit, nextUnitName, toggleRoomInUnit, UNIT_COLORS, updateUnit } from './units'
import { letters } from './variants'

const square: [number, number][] = [
  [0, 0],
  [4000, 0],
  [4000, 3000],
  [0, 3000],
]

const unknownElement = { ok: false, error: 'unknownElement' }
const invalidValue = { ok: false, error: 'invalidValue' }
const notADoor = { ok: false, error: 'notADoor' }

/** One base wall with a door, a window, a demolished door, and a passage; the plan adds a door. */
const withDoors = (): Project =>
  withPlan(
    makeProject({
      walls: [makeWall('w1', [0, 0], [6000, 0])],
      openings: [
        makeOpening('d1', 'w1', { offset: 0 }),
        makeOpening('win', 'w1', { kind: 'window', offset: 1000, width: 1200, sill: 900 }),
        makeOpening('d2', 'w1', { offset: 2500 }),
        makeOpening('pass', 'w1', { kind: 'passage', offset: 3500 }),
      ],
    }),
    {
      demolishedBaseOpeningIds: ['d2'],
      openings: [makeOpening('pd', 'w1', { offset: 5000 })],
      units: [{ id: 'u1', name: 'A', color: '#2563eb' }],
      rooms: [makeRoom('r1', square), makeRoom('r2', square, { unitId: 'u1' })],
    },
  )

describe('addUnit', () => {
  it('adds an apartment with the first palette colour', () => {
    const p = unwrap(addUnit(makeProject(), PLAN_ID, ' Apartment A ', sequentialIds('u')))
    expect(p.variants[0].units).toEqual([{ id: 'u1', name: 'Apartment A', color: '#2563eb' }])
  })

  it('picks the first colour that no apartment of the plan uses', () => {
    const p0 = withPlan(makeProject(), {
      units: [
        { id: 'a', name: 'A', color: UNIT_COLORS[0] },
        { id: 'c', name: 'C', color: UNIT_COLORS[2] },
      ],
    })
    const units = unwrap(addUnit(p0, PLAN_ID, 'B', sequentialIds('u'))).variants[0].units
    expect(units[2].color).toBe('#db2777')
  })

  it('reuses colours in palette order once every colour is in use', () => {
    const ids = sequentialIds('u')
    let p = makeProject()
    for (let i = 1; i <= 10; i += 1) p = unwrap(addUnit(p, PLAN_ID, `Apartment ${i}`, ids))
    expect(p.variants[0].units.map((u) => u.color)).toEqual([
      ...UNIT_COLORS,
      '#2563eb', // 8 apartments exist: palette[8 % 8]
      '#db2777', // 9 apartments exist: palette[9 % 8]
    ])
  })

  it('rejects empty names and unknown plans', () => {
    expect(addUnit(makeProject(), PLAN_ID, ' ', sequentialIds())).toEqual(invalidValue)
    expect(addUnit(makeProject(), 'nope', 'Apartment A', sequentialIds())).toEqual(unknownElement)
  })
})

describe('updateUnit', () => {
  it('renames and recolours an apartment', () => {
    const p = unwrap(updateUnit(withDoors(), PLAN_ID, 'u1', { name: ' Home ', color: '#123ABC' }))
    expect(p.variants[0].units[0]).toEqual({ id: 'u1', name: 'Home', color: '#123ABC' })
  })

  it('rejects empty names and colours that are not #rrggbb', () => {
    const p = withDoors()
    expect(updateUnit(p, PLAN_ID, 'u1', { name: '  ' })).toEqual(invalidValue)
    expect(updateUnit(p, PLAN_ID, 'u1', { color: 'red' })).toEqual(invalidValue)
    expect(updateUnit(p, PLAN_ID, 'u1', { color: '#12345' })).toEqual(invalidValue)
  })

  it('makes a standing door the entrance, from the base or from the plan', () => {
    const p = withDoors()
    const base = unwrap(updateUnit(p, PLAN_ID, 'u1', { entranceOpeningId: 'd1' }))
    expect(base.variants[0].units[0].entranceOpeningId).toBe('d1')
    const own = unwrap(updateUnit(p, PLAN_ID, 'u1', { entranceOpeningId: 'pd' }))
    expect(own.variants[0].units[0].entranceOpeningId).toBe('pd')
  })

  it('accepts only doors as entrances', () => {
    const p = withDoors()
    expect(updateUnit(p, PLAN_ID, 'u1', { entranceOpeningId: 'win' })).toEqual(notADoor)
    expect(updateUnit(p, PLAN_ID, 'u1', { entranceOpeningId: 'pass' })).toEqual(notADoor)
  })

  it('rejects doors that do not stand in the plan', () => {
    const p = withDoors()
    expect(updateUnit(p, PLAN_ID, 'u1', { entranceOpeningId: 'd2' })).toEqual(unknownElement)
    expect(updateUnit(p, PLAN_ID, 'u1', { entranceOpeningId: 'nope' })).toEqual(unknownElement)
  })

  it('clears the entrance with null', () => {
    const set = unwrap(updateUnit(withDoors(), PLAN_ID, 'u1', { entranceOpeningId: 'd1' }))
    const unit = unwrap(updateUnit(set, PLAN_ID, 'u1', { entranceOpeningId: null })).variants[0]
      .units[0]
    expect(unit).toEqual({ id: 'u1', name: 'A', color: '#2563eb' })
    expect(Object.hasOwn(unit, 'entranceOpeningId')).toBe(false)
  })

  it('rejects unknown apartments and plans', () => {
    expect(updateUnit(withDoors(), PLAN_ID, 'nope', { name: 'B' })).toEqual(unknownElement)
    expect(updateUnit(withDoors(), 'nope', 'u1', { name: 'B' })).toEqual(unknownElement)
  })
})

describe('toggleRoomInUnit', () => {
  it('adds a room to the apartment and removes it again', () => {
    const added = unwrap(toggleRoomInUnit(withDoors(), PLAN_ID, 'r1', 'u1'))
    expect(added.variants[0].rooms[0].unitId).toBe('u1')
    const removed = unwrap(toggleRoomInUnit(added, PLAN_ID, 'r1', 'u1'))
    expect(Object.hasOwn(removed.variants[0].rooms[0], 'unitId')).toBe(false)
  })

  it('moves a room over from another apartment', () => {
    const p = unwrap(addUnit(withDoors(), PLAN_ID, 'B', sequentialIds('n')))
    const moved = unwrap(toggleRoomInUnit(p, PLAN_ID, 'r2', 'n1'))
    expect(moved.variants[0].rooms[1].unitId).toBe('n1')
  })

  it('rejects unknown rooms, apartments, and plans', () => {
    const p = withDoors()
    expect(toggleRoomInUnit(p, PLAN_ID, 'nope', 'u1')).toEqual(unknownElement)
    expect(toggleRoomInUnit(p, PLAN_ID, 'r1', 'nope')).toEqual(unknownElement)
    expect(toggleRoomInUnit(p, 'nope', 'r1', 'u1')).toEqual(unknownElement)
  })
})

describe('nextUnitName', () => {
  const t = (_key: string, p: Record<string, string>) => `Apartment ${p.letter}`
  const named = (names: string[]) =>
    withPlan(makeProject(), {
      units: names.map((name, i) => ({ id: `u${i}`, name, color: '#2563eb' })),
    }).variants[0]

  it('starts at A', () => {
    expect(nextUnitName(named([]), t)).toBe('Apartment A')
  })

  it('skips names the plan already uses', () => {
    expect(nextUnitName(named(['Apartment A', 'Apartment B']), t)).toBe('Apartment C')
    expect(nextUnitName(named(['Apartment B']), t)).toBe('Apartment A')
  })

  it('continues with AA after Z', () => {
    const all = Array.from({ length: 26 }, (_, i) => `Apartment ${letters(i)}`)
    expect(nextUnitName(named(all), t)).toBe('Apartment AA')
  })
})
