import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { loadProjectData } from './migrate'
import { makeOpening, makeProject, makeWall, withPlan } from './testing'
import { OPENING_KINDS, SCHEMA_VERSION, WALL_KINDS, type Project, type Variant } from './types'
import { UNIT_COLORS } from './units'

const coord = fc.integer({ min: -1_000_000, max: 1_000_000 })
const point = fc.record({ x: coord, y: coord })
const wallArb = fc.record({
  id: fc.uuid(),
  a: point,
  b: point,
  thickness: fc.integer({ min: 1, max: 1000 }),
  height: fc.integer({ min: 1, max: 10_000 }),
  kind: fc.constantFrom(...WALL_KINDS),
})
const openingArb = fc.record({
  id: fc.uuid(),
  wallId: fc.uuid(),
  kind: fc.constantFrom(...OPENING_KINDS),
  offset: fc.nat({ max: 100_000 }),
  width: fc.integer({ min: 1, max: 5000 }),
  height: fc.integer({ min: 1, max: 5000 }),
  sill: fc.nat({ max: 3000 }),
  hinge: fc.constantFrom<'a' | 'b'>('a', 'b'),
  swing: fc.constantFrom<'left' | 'right'>('left', 'right'),
})
const unitArb = fc.record(
  {
    id: fc.uuid(),
    name: fc.string(),
    color: fc.constantFrom(...UNIT_COLORS),
    entranceOpeningIds: fc.array(fc.uuid(), { minLength: 1, maxLength: 3 }),
  },
  { requiredKeys: ['id', 'name', 'color'] },
)
const roomArb = fc.record(
  {
    id: fc.uuid(),
    name: fc.string(),
    polygon: fc.array(point, { minLength: 3, maxLength: 8 }),
    unitId: fc.uuid(),
  },
  { requiredKeys: ['id', 'name', 'polygon'] },
)
const furnitureArb = fc.record(
  {
    id: fc.uuid(),
    catalogId: fc.constantFrom('sofa', 'bed', 'table'),
    position: point,
    rotationDeg: fc.integer({ min: -180, max: 180 }),
    width: fc.integer({ min: 1, max: 5000 }),
    depth: fc.integer({ min: 1, max: 5000 }),
    label: fc.string(),
  },
  { requiredKeys: ['id', 'catalogId', 'position', 'rotationDeg', 'width', 'depth'] },
)
const variantArb: fc.Arbitrary<Variant> = fc.record({
  id: fc.uuid(),
  name: fc.string(),
  demolishedBaseWallIds: fc.array(fc.uuid(), { maxLength: 4 }),
  demolishedBaseOpeningIds: fc.array(fc.uuid(), { maxLength: 4 }),
  walls: fc.array(wallArb, { maxLength: 4 }),
  openings: fc.array(openingArb, { maxLength: 4 }),
  units: fc.array(unitArb, { maxLength: 3 }),
  rooms: fc.array(roomArb, { maxLength: 4 }),
  furniture: fc.array(furnitureArb, { maxLength: 3 }),
})

const viaJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

describe('loadProjectData', () => {
  it('accepts a project with walls and openings', () => {
    const p = makeProject({
      walls: [makeWall('w1', [0, 0], [1000, 0])],
      openings: [makeOpening('o1', 'w1')],
    })
    expect(loadProjectData(viaJson(p))).toEqual({ ok: true, project: p })
  })

  it('rejects values that are not projects', () => {
    const notAProject = { ok: false, error: 'notAProjectFile' }
    expect(loadProjectData(null)).toEqual(notAProject)
    expect(loadProjectData([])).toEqual(notAProject)
    expect(loadProjectData({ name: 'x' })).toEqual(notAProject)
    expect(loadProjectData({ schemaVersion: 'one' })).toEqual(notAProject)
  })

  it('refuses files from a newer version of the app', () => {
    expect(loadProjectData({ ...makeProject(), schemaVersion: SCHEMA_VERSION + 1 })).toEqual({
      ok: false,
      error: 'newerVersion',
    })
  })

  it('rejects invalid content', () => {
    const negative = makeProject({ walls: [makeWall('w1', [0, 0], [1000, 0], { thickness: -5 })] })
    const fractional = makeProject({ walls: [makeWall('w1', [0.5, 0], [1000, 0])] })
    expect(loadProjectData(viaJson(negative))).toEqual({ ok: false, error: 'invalidProject' })
    expect(loadProjectData(viaJson(fractional))).toEqual({ ok: false, error: 'invalidProject' })
  })

  it('drops unknown fields', () => {
    const result = loadProjectData({ ...makeProject(), extra: 1 })
    expect(result.ok).toBe(true)
    expect(result.ok && 'extra' in result.project).toBe(false)
  })

  it('round-trips arbitrary walls through JSON', () => {
    fc.assert(
      fc.property(fc.array(wallArb, { maxLength: 20 }), (walls) => {
        const p = makeProject({ walls })
        expect(loadProjectData(viaJson(p))).toEqual({ ok: true, project: p })
      }),
    )
  })

  it('round-trips arbitrary plans through JSON', () => {
    fc.assert(
      fc.property(fc.array(variantArb, { minLength: 1, maxLength: 3 }), (variants) => {
        const p: Project = { ...makeProject(), variants }
        expect(loadProjectData(viaJson(p))).toEqual({ ok: true, project: p })
      }),
    )
  })

  it('migrates version 1 projects, adding the built-in door and window widths', () => {
    const p = makeProject({
      walls: [makeWall('w1', [0, 0], [1000, 0])],
      openings: [makeOpening('o1', 'w1')],
    })
    const v1 = viaJson(p) as Record<string, unknown>
    v1.schemaVersion = 1
    delete v1.defaultDoorWidth
    delete v1.defaultWindowWidth
    expect(loadProjectData(v1)).toEqual({ ok: true, project: p })
    expect(p).toMatchObject({ schemaVersion: 2, defaultDoorWidth: 900, defaultWindowWidth: 1200 })
  })

  it('rejects a version 2 project without the default widths', () => {
    const missing = viaJson(makeProject()) as Record<string, unknown>
    delete missing.defaultDoorWidth
    expect(loadProjectData(missing)).toEqual({ ok: false, error: 'invalidProject' })
  })

  it('turns a version 1 entrance into a list of entrances', () => {
    const p = withPlan(makeProject(), {
      units: [
        { id: 'u1', name: 'A', color: '#2563eb', entranceOpeningIds: ['d1'] },
        { id: 'u2', name: 'B', color: '#db2777' },
      ],
    })
    const v1 = viaJson(p) as Record<string, unknown>
    v1.schemaVersion = 1
    delete v1.defaultDoorWidth
    delete v1.defaultWindowWidth
    v1.variants = [
      {
        ...p.variants[0],
        units: [
          { id: 'u1', name: 'A', color: '#2563eb', entranceOpeningId: 'd1' },
          { id: 'u2', name: 'B', color: '#db2777' },
        ],
      },
    ]
    expect(loadProjectData(v1)).toEqual({ ok: true, project: p })
  })
})
