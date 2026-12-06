import { describe, expect, it } from 'vitest'
import { sequentialIds } from './ids'
import { variantLayer } from './layers'
import { emptyVariant } from './project'
import { makeOpening, makeProject, makeRoom, makeWall, PLAN_ID, unwrap, withPlan } from './testing'
import type { FurnitureItem, Project } from './types'
import {
  addVariant,
  deleteVariant,
  isDemolished,
  nextVariantName,
  renameVariant,
  toggleDemolition,
} from './variants'
import { moveWallEndpoint } from './walls'

const square: [number, number][] = [
  [0, 0],
  [4000, 0],
  [4000, 3000],
  [0, 3000],
]

const sofa: FurnitureItem = {
  id: 'f1',
  catalogId: 'sofa',
  position: { x: 2000, y: 1500 },
  rotationDeg: 0,
  width: 2000,
  depth: 900,
}

/** Base: w1, w2 with o1, o2 on w1. The first plan demolishes w2 and o1 and adds its own content. */
const planned = (): Project =>
  withPlan(
    makeProject({
      walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])],
      openings: [makeOpening('o1', 'w1'), makeOpening('o2', 'w1', { offset: 2000 })],
    }),
    {
      demolishedBaseWallIds: ['w2'],
      demolishedBaseOpeningIds: ['o1'],
      walls: [makeWall('pw1', [0, 3000], [4000, 3000])],
      openings: [makeOpening('po1', 'pw1'), makeOpening('po2', 'w1', { offset: 1000 })],
      units: [
        { id: 'u1', name: 'A', color: '#2563eb', entranceOpeningIds: ['po1'] },
        { id: 'u2', name: 'B', color: '#db2777', entranceOpeningIds: ['o2'] },
      ],
      rooms: [
        makeRoom('r1', square, { unitId: 'u1' }),
        makeRoom('r2', square, { unitId: 'u2' }),
        makeRoom('r3', square),
      ],
      furniture: [sofa],
    },
  )

const unknownElement = { ok: false, error: 'unknownElement' }

describe('addVariant', () => {
  it('adds an empty plan that starts from the structure only', () => {
    const source = planned()
    const p = unwrap(addVariant(source, { id: 'v2', name: ' Plan A ' }, sequentialIds('n')))
    expect(p.variants.map((v) => v.id)).toEqual([PLAN_ID, 'v2'])
    expect(p.variants[0]).toBe(source.variants[0])
    expect(p.variants[1]).toEqual(emptyVariant('v2', 'Plan A'))
  })

  it('copies a plan with fresh ids and follows references between the copies', () => {
    const p = unwrap(
      addVariant(planned(), { id: 'v2', name: 'Plan A', copyFrom: PLAN_ID }, sequentialIds('n')),
    )
    // Ids are handed out in this order: walls, openings, apartments, rooms, furniture.
    expect(p.variants[1]).toEqual({
      id: 'v2',
      name: 'Plan A',
      demolishedBaseWallIds: ['w2'],
      demolishedBaseOpeningIds: ['o1'],
      walls: [makeWall('n1', [0, 3000], [4000, 3000])],
      // n2 sits on the copied wall n1; n3 stays on the base wall w1.
      openings: [makeOpening('n2', 'n1'), makeOpening('n3', 'w1', { offset: 1000 })],
      units: [
        // The entrance follows the copied door; a base door stays the same.
        { id: 'n4', name: 'A', color: '#2563eb', entranceOpeningIds: ['n2'] },
        { id: 'n5', name: 'B', color: '#db2777', entranceOpeningIds: ['o2'] },
      ],
      rooms: [
        makeRoom('n6', square, { unitId: 'n4' }),
        makeRoom('n7', square, { unitId: 'n5' }),
        makeRoom('n8', square),
      ],
      furniture: [{ ...sofa, id: 'n9' }],
    })
  })

  it('makes a copy that changes independently of its source', () => {
    const original = unwrap(
      addVariant(planned(), { id: 'v2', name: 'Plan A', copyFrom: PLAN_ID }, sequentialIds('n')),
    )
    const snapshot = structuredClone(original.variants[0])
    let p = unwrap(toggleDemolition(original, 'v2', 'w2'))
    p = unwrap(toggleDemolition(p, 'v2', 'o2'))
    p = unwrap(moveWallEndpoint(p, { x: 0, y: 3000 }, { x: 500, y: 3000 }, variantLayer('v2')))
    expect(p.variants[1].demolishedBaseWallIds).toEqual([])
    expect(p.variants[1].demolishedBaseOpeningIds).toEqual(['o1', 'o2'])
    expect(p.variants[1].walls[0].a).toEqual({ x: 500, y: 3000 })
    expect(p.variants[0]).toEqual(snapshot)
    expect(original.variants[0]).toEqual(snapshot)
  })

  it('rejects empty names, ids already in use, and unknown plans to copy', () => {
    const p = planned()
    const invalid = { ok: false, error: 'invalidValue' }
    expect(addVariant(p, { id: 'v2', name: '  ' }, sequentialIds())).toEqual(invalid)
    expect(addVariant(p, { id: PLAN_ID, name: 'Plan A' }, sequentialIds())).toEqual(invalid)
    expect(addVariant(p, { id: 'v2', name: 'Plan A', copyFrom: 'nope' }, sequentialIds())).toEqual(
      unknownElement,
    )
  })
})

describe('renameVariant', () => {
  it('renames a plan, trimming whitespace', () => {
    expect(unwrap(renameVariant(planned(), PLAN_ID, '  Today ')).variants[0].name).toBe('Today')
  })

  it('rejects empty names and unknown plans', () => {
    expect(renameVariant(planned(), PLAN_ID, ' ')).toEqual({ ok: false, error: 'invalidValue' })
    expect(renameVariant(planned(), 'nope', 'Today')).toEqual(unknownElement)
  })
})

describe('deleteVariant', () => {
  const two = () => unwrap(addVariant(planned(), { id: 'v2', name: 'Plan A' }, sequentialIds()))

  it('deletes a plan', () => {
    expect(unwrap(deleteVariant(two(), PLAN_ID)).variants.map((v) => v.id)).toEqual(['v2'])
  })

  it('keeps the last plan', () => {
    expect(deleteVariant(planned(), PLAN_ID)).toEqual({ ok: false, error: 'lastVariant' })
  })

  it('rejects unknown plans', () => {
    expect(deleteVariant(two(), 'nope')).toEqual(unknownElement)
  })
})

describe('toggleDemolition and isDemolished', () => {
  const base = () =>
    makeProject({
      walls: [makeWall('w1', [0, 0], [4000, 0])],
      openings: [makeOpening('o1', 'w1')],
    })

  it('marks a base wall for removal and keeps it again', () => {
    const once = unwrap(toggleDemolition(base(), PLAN_ID, 'w1'))
    expect(once.variants[0].demolishedBaseWallIds).toEqual(['w1'])
    expect(isDemolished(once, PLAN_ID, 'w1')).toBe(true)
    const twice = unwrap(toggleDemolition(once, PLAN_ID, 'w1'))
    expect(twice.variants[0].demolishedBaseWallIds).toEqual([])
    expect(isDemolished(twice, PLAN_ID, 'w1')).toBe(false)
  })

  it('marks a base opening for removal and keeps it again', () => {
    const once = unwrap(toggleDemolition(base(), PLAN_ID, 'o1'))
    expect(once.variants[0].demolishedBaseOpeningIds).toEqual(['o1'])
    expect(once.variants[0].demolishedBaseWallIds).toEqual([])
    expect(isDemolished(once, PLAN_ID, 'o1')).toBe(true)
    const twice = unwrap(toggleDemolition(once, PLAN_ID, 'o1'))
    expect(twice.variants[0].demolishedBaseOpeningIds).toEqual([])
    expect(isDemolished(twice, PLAN_ID, 'o1')).toBe(false)
  })

  it("rejects the plan's own elements, unknown ids, and unknown plans", () => {
    const p = planned()
    expect(toggleDemolition(p, PLAN_ID, 'pw1')).toEqual(unknownElement)
    expect(toggleDemolition(p, PLAN_ID, 'po1')).toEqual(unknownElement)
    expect(toggleDemolition(p, PLAN_ID, 'nope')).toEqual(unknownElement)
    expect(toggleDemolition(p, 'nope', 'w1')).toEqual(unknownElement)
  })

  it('reports nothing as demolished in an unknown plan', () => {
    expect(isDemolished(planned(), PLAN_ID, 'w2')).toBe(true)
    expect(isDemolished(planned(), 'nope', 'w2')).toBe(false)
  })
})

describe('nextVariantName', () => {
  const t = (key: string, params: Record<string, string>): string =>
    key === 'variants.defaultName' ? `Plan ${params.letter}` : key

  it('names the second plan "Plan A" and goes on through the alphabet', () => {
    const p = makeProject()
    expect(nextVariantName(p, t)).toBe('Plan A')
    const two = unwrap(addVariant(p, { id: 'v2', name: 'Plan A' }, sequentialIds()))
    expect(nextVariantName(two, t)).toBe('Plan B')
  })

  it('skips names that are taken', () => {
    // After "Plan A" was deleted, the next name must not repeat "Plan B".
    const p: Project = {
      ...makeProject(),
      variants: [emptyVariant(PLAN_ID, 'Current'), emptyVariant('v3', 'Plan B')],
    }
    expect(nextVariantName(p, t)).toBe('Plan C')
  })

  it('continues after Z with AA', () => {
    const variants = Array.from({ length: 27 }, (_, i) => emptyVariant(`v${i}`, `Other ${i}`))
    expect(nextVariantName({ ...makeProject(), variants }, t)).toBe('Plan AA')
  })
})
