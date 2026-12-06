import { describe, expect, it } from 'vitest'
import { setBackdrop } from './backdrop'
import { sequentialIds } from './ids'
import { asCopy, createProject, elementIds, updateProjectSettings } from './project'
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
      defaultDoorWidth: 900,
      defaultWindowWidth: 1200,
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

  it('sets the default door and window widths', () => {
    const p = unwrap(
      updateProjectSettings(makeProject(), { defaultDoorWidth: 800, defaultWindowWidth: 1500 }),
    )
    expect(p).toMatchObject({ defaultDoorWidth: 800, defaultWindowWidth: 1500 })
  })

  it('rejects door and window widths that are not positive whole numbers', () => {
    const invalid = { ok: false, error: 'invalidValue' }
    expect(updateProjectSettings(makeProject(), { defaultDoorWidth: 0 })).toEqual(invalid)
    expect(updateProjectSettings(makeProject(), { defaultWindowWidth: 1200.5 })).toEqual(invalid)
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

describe('asCopy', () => {
  const withScan = () =>
    setBackdrop(makeProject({ walls: [makeWall('w1', [0, 0], [1000, 0])] }), {
      imageId: 'img1',
      widthPx: 2,
      heightPx: 1,
      source: { kind: 'image' },
    })

  it('gives the copy a new id, a new scan id, re-keyed images and a suffixed name', () => {
    const original = withScan()
    const scan = new Blob(['scan'])
    const images = { img1: scan }
    const snapshot = structuredClone(original)

    const copy = asCopy(original, images, { newId: sequentialIds('new'), suffix: ' (copy)' })

    expect(copy.project).toEqual({
      ...snapshot,
      id: 'new1',
      name: 'Test plan (copy)',
      backdrop: { ...snapshot.backdrop, imageId: 'new2' },
    })
    expect(Object.keys(copy.images)).toEqual(['new2'])
    expect(copy.images.new2).toBe(scan)
    // The original is untouched.
    expect(original).toEqual(snapshot)
    expect(images).toEqual({ img1: scan })
  })

  it('copies a project without a scan', () => {
    const original = makeProject()
    const copy = asCopy(original, {}, { newId: sequentialIds('new'), suffix: ' (kopio)' })
    expect(copy.project).toEqual({ ...original, id: 'new1', name: 'Test plan (kopio)' })
    expect(copy.images).toEqual({})
  })
})
