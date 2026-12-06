import { describe, expect, it } from 'vitest'
import {
  addFurniture,
  findFurnitureAt,
  moveFurniture,
  rotateFurniture,
  updateFurniture,
  type NewFurniture,
} from './furniture'
import { loadProjectData } from './migrate'
import { makeFurniture, makeProject, PLAN_ID, unwrap, withPlan } from './testing'
import type { Project } from './types'
import { deleteElements } from './walls'

const sofa: NewFurniture = {
  catalogId: 'sofa',
  position: { x: 1000.4, y: 1999.6 },
  rotationDeg: -90,
  width: 2000,
  depth: 900,
}

const furnished = (): Project =>
  withPlan(makeProject(), {
    furniture: [
      makeFurniture('f1', [1000, 1000]),
      makeFurniture('f2', [3000, 1000], {
        catalogId: 'chair',
        width: 450,
        depth: 500,
        label: 'Mine',
      }),
    ],
  })

const items = (project: Project) => project.variants[0].furniture

describe('addFurniture', () => {
  it('adds an item to the plan, rounding its position and normalising its angle', () => {
    const project = unwrap(addFurniture(makeProject(), PLAN_ID, sofa, () => 'f9'))
    expect(items(project)).toEqual([
      {
        id: 'f9',
        catalogId: 'sofa',
        position: { x: 1000, y: 2000 },
        rotationDeg: 270,
        width: 2000,
        depth: 900,
      },
    ])
    expect(project.base).toEqual(makeProject().base)
  })

  it('refuses bad sizes, angles, and catalog ids, and unknown plans', () => {
    const add = (spec: NewFurniture, plan = PLAN_ID) =>
      addFurniture(makeProject(), plan, spec, () => 'f9')
    expect(add({ ...sofa, width: 0 })).toEqual({ ok: false, error: 'invalidValue' })
    expect(add({ ...sofa, depth: 10.5 })).toEqual({ ok: false, error: 'invalidValue' })
    expect(add({ ...sofa, rotationDeg: Number.NaN })).toEqual({ ok: false, error: 'invalidValue' })
    expect(add({ ...sofa, catalogId: '' })).toEqual({ ok: false, error: 'invalidValue' })
    expect(add(sofa, 'nope')).toEqual({ ok: false, error: 'unknownElement' })
  })
})

describe('updateFurniture', () => {
  it('changes size, angle, and position of the given items only', () => {
    const project = unwrap(
      updateFurniture(furnished(), PLAN_ID, ['f1'], {
        width: 1000,
        depth: 1900,
        rotationDeg: 450,
        position: { x: 1200.7, y: 800.2 },
      }),
    )
    expect(items(project)[0]).toEqual(
      makeFurniture('f1', [1201, 800], { width: 1000, depth: 1900, rotationDeg: 90 }),
    )
    expect(items(project)[1]).toEqual(items(furnished())[1])
  })

  it('sets a trimmed label, and removes it when cleared', () => {
    const labelled = unwrap(updateFurniture(furnished(), PLAN_ID, ['f1'], { label: ' Guest bed ' }))
    expect(items(labelled)[0].label).toBe('Guest bed')
    const cleared = unwrap(updateFurniture(labelled, PLAN_ID, ['f1', 'f2'], { label: '' }))
    expect(items(cleared).map((f) => 'label' in f)).toEqual([false, false])
    const nulled = unwrap(updateFurniture(furnished(), PLAN_ID, ['f2'], { label: null }))
    expect('label' in items(nulled)[1]).toBe(false)
  })

  it('refuses sizes that are not positive whole numbers', () => {
    expect(updateFurniture(furnished(), PLAN_ID, ['f1'], { width: -5 })).toEqual({
      ok: false,
      error: 'invalidValue',
    })
    expect(updateFurniture(furnished(), PLAN_ID, ['f1'], { rotationDeg: Infinity })).toEqual({
      ok: false,
      error: 'invalidValue',
    })
  })
})

describe('moving and turning', () => {
  it('moves items by a distance, rounding to whole millimetres', () => {
    const project = unwrap(
      moveFurniture(furnished(), PLAN_ID, ['f1', 'f2'], { x: 100.4, y: -50.6 }),
    )
    expect(items(project).map((f) => f.position)).toEqual([
      { x: 1100, y: 949 },
      { x: 3100, y: 949 },
    ])
  })

  it('turns items around their own centres', () => {
    const turned = unwrap(updateFurniture(furnished(), PLAN_ID, ['f1'], { rotationDeg: 300 }))
    const project = unwrap(rotateFurniture(turned, PLAN_ID, ['f1', 'f2'], 90))
    expect(items(project).map((f) => f.rotationDeg)).toEqual([30, 90])
    expect(items(project).map((f) => f.position)).toEqual(items(turned).map((f) => f.position))
  })

  it('finds the topmost item under a point, also when it is turned', () => {
    const list = [
      makeFurniture('a', [1000, 1000]),
      makeFurniture('b', [1000, 1000], { width: 2000, depth: 500, rotationDeg: 90 }),
    ]
    // b, turned a quarter, covers x 750–1250 and y 0–2000; a covers x 550–1450 and y 0–2000.
    expect(findFurnitureAt(list, { x: 1000, y: 100 })?.id).toBe('b')
    expect(findFurnitureAt(list, { x: 1400, y: 100 })?.id).toBe('a')
    expect(findFurnitureAt(list, { x: 1600, y: 100 })).toBe(null)
  })
})

describe('furniture in project files and deletion', () => {
  it('passes validation unchanged', () => {
    const project = furnished()
    expect(loadProjectData(JSON.parse(JSON.stringify(project)))).toEqual({ ok: true, project })
  })

  it('is deleted by id', () => {
    expect(items(unwrap(deleteElements(furnished(), ['f2']))).map((f) => f.id)).toEqual(['f1'])
  })
})
