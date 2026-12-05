import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { loadProjectData } from './migrate'
import { makeOpening, makeProject, makeWall } from './testing'
import { SCHEMA_VERSION, WALL_KINDS } from './types'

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
})
