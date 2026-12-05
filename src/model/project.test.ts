import { describe, expect, it } from 'vitest'
import { sequentialIds } from './ids'
import { createProject, elementIds, updateProjectSettings } from './project'
import { makeOpening, makeProject, makeWall, TEST_NOW, unwrap } from './testing'
import { SCHEMA_VERSION } from './types'

describe('createProject', () => {
  it('creates an empty project with one variant', () => {
    const p = createProject({
      name: 'Home',
      currentVariantName: 'Current',
      now: TEST_NOW,
      newId: sequentialIds(),
    })
    expect(p).toEqual({
      schemaVersion: SCHEMA_VERSION,
      id: 'id1',
      name: 'Home',
      createdAt: TEST_NOW,
      updatedAt: TEST_NOW,
      northAngle: 0,
      defaultWallHeight: 2600,
      base: { walls: [], openings: [] },
      variants: [
        {
          id: 'id2',
          name: 'Current',
          demolishedBaseWallIds: [],
          demolishedBaseOpeningIds: [],
          walls: [],
          openings: [],
          units: [],
          rooms: [],
          furniture: [],
        },
      ],
    })
  })
})

describe('updateProjectSettings', () => {
  it('renames the project, trimming whitespace', () => {
    expect(unwrap(updateProjectSettings(makeProject(), { name: '  New name ' })).name).toBe(
      'New name',
    )
  })

  it('sets the default wall height', () => {
    const p = unwrap(updateProjectSettings(makeProject(), { defaultWallHeight: 2800 }))
    expect(p.defaultWallHeight).toBe(2800)
  })

  it('rejects empty names and heights that are not positive whole numbers', () => {
    const p = makeProject()
    const invalid = { ok: false, error: 'invalidValue' }
    expect(updateProjectSettings(p, { name: '   ' })).toEqual(invalid)
    expect(updateProjectSettings(p, { defaultWallHeight: 0 })).toEqual(invalid)
    expect(updateProjectSettings(p, { defaultWallHeight: 2500.5 })).toEqual(invalid)
  })
})

describe('elementIds', () => {
  it('collects the ids of walls and openings', () => {
    const p = makeProject({
      walls: [makeWall('w1', [0, 0], [1000, 0])],
      openings: [makeOpening('o1', 'w1')],
    })
    expect([...elementIds(p)].sort()).toEqual(['o1', 'w1'])
  })
})
