import { beforeEach, describe, expect, it } from 'vitest'
import { sequentialIds } from '../model/ids'
import { BASE_LAYER, variantLayer } from '../model/layers'
import { emptyVariant } from '../model/project'
import { fail, ok } from '../model/result'
import { makeOpening, makeProject, makeWall, PLAN_ID, unwrap, withPlan } from '../model/testing'
import type { Unit } from '../model/types'
import { addVariant } from '../model/variants'
import { defaultComparison, resetEditor, selectRenderedProject, useEditor } from './editorStore'
import { BASE_TOOLS, toolsForLayer, VARIANT_TOOLS } from './types'

const project = () => makeProject({ walls: [makeWall('w1', [0, 0], [1000, 0])] })
const present = () => useEditor.getState().history?.present
const editor = () => useEditor.getState()
const planLayer = variantLayer(PLAN_ID)
const unit: Unit = { id: 'u1', name: 'Apartment A', color: '#2563eb' }

beforeEach(() => resetEditor())

describe('editor store', () => {
  it('opens and closes a project', () => {
    useEditor.getState().openProject(project(), {})
    expect(present()?.name).toBe('Test plan')
    useEditor.getState().closeProject()
    expect(useEditor.getState().history).toBe(null)
  })

  it('applies successful operations and stamps updatedAt', () => {
    useEditor.getState().openProject(project(), {})
    const applied = useEditor.getState().apply((p) => ok({ ...p, name: 'Renamed' }))
    expect(applied).toBe(true)
    expect(present()?.name).toBe('Renamed')
    expect(present()?.updatedAt).not.toBe('2026-01-01T00:00:00.000Z')
  })

  it('shows an error message for failed operations and keeps the project', () => {
    useEditor.getState().openProject(project(), {})
    const before = present()
    expect(useEditor.getState().apply(() => fail('zeroLengthWall'))).toBe(false)
    expect(present()).toBe(before)
    expect(useEditor.getState().message).toEqual({ key: 'errors.zeroLengthWall', tone: 'error' })
  })

  it('undoes and redoes, pruning stale selection', () => {
    useEditor.getState().openProject(makeProject(), {})
    useEditor
      .getState()
      .apply((p) => ok({ ...p, base: { ...p.base, walls: [makeWall('w9', [0, 0], [10, 0])] } }))
    useEditor.getState().setSelection(['w9'])
    useEditor.getState().undo()
    expect(present()?.base.walls).toEqual([])
    expect(useEditor.getState().selection).toEqual([])
    useEditor.getState().redo()
    expect(present()?.base.walls).toHaveLength(1)
  })

  it('renders the preview instead of the committed project, and clears it on commit', () => {
    useEditor.getState().openProject(project(), {})
    const preview = { ...project(), name: 'Preview' }
    useEditor.getState().setPreview(preview)
    expect(selectRenderedProject(useEditor.getState())?.name).toBe('Preview')
    useEditor.getState().update((p) => ({ ...p, name: 'Committed' }))
    expect(useEditor.getState().preview).toBe(null)
    expect(selectRenderedProject(useEditor.getState())?.name).toBe('Committed')
  })

  it('stores images by id', () => {
    useEditor.getState().openProject(project(), {})
    const blob = new Blob(['x'], { type: 'image/png' })
    useEditor.getState().addImage('img1', blob)
    expect(useEditor.getState().images.img1).toBe(blob)
  })

  it('arms a library item for the Furniture tool, and forgets it when another project opens', () => {
    editor().openProject(project(), {})
    editor().armFurniture('sofa')
    expect(editor().armedFurniture).toBe('sofa')
    editor().armFurniture(null)
    expect(editor().armedFurniture).toBe(null)
    editor().armFurniture('sofa')
    editor().openProject(project(), {})
    expect(editor().armedFurniture).toBe(null)
  })

  it('offers the Furniture tool in plans only', () => {
    expect(VARIANT_TOOLS.at(-1)).toBe('furniture')
    expect(BASE_TOOLS).not.toContain('furniture')
  })

  it('hides and shows demolished walls, and shows them again when another project opens', () => {
    editor().openProject(project(), {})
    expect(editor().demolishedVisible).toBe(true)
    editor().setDemolishedVisible(false)
    expect(editor().demolishedVisible).toBe(false)
    expect(editor().history?.past).toEqual([])
    editor().openProject(project(), {})
    expect(editor().demolishedVisible).toBe(true)
  })
})

describe('tabs and the active apartment', () => {
  it('lists the tools each tab offers', () => {
    expect(toolsForLayer(BASE_LAYER)).toBe(BASE_TOOLS)
    expect(toolsForLayer(planLayer)).toBe(VARIANT_TOOLS)
    expect(BASE_TOOLS).toEqual([
      'select',
      'pan',
      'wall',
      'rectangle',
      'door',
      'window',
      'calibrate',
      'straighten',
    ])
    expect(VARIANT_TOOLS).toEqual([
      'select',
      'pan',
      'wall',
      'rectangle',
      'door',
      'window',
      'demolish',
      'room',
      'apartment',
      'furniture',
    ])
  })

  it('starts in the Structure tab and returns there when a project opens', () => {
    expect(editor().layer).toEqual(BASE_LAYER)
    expect(editor().activeUnitId).toBe(null)
    editor().openProject(project(), {})
    editor().setLayer(planLayer)
    expect(editor().layer).toEqual(planLayer)
    editor().openProject(project(), {})
    expect(editor().layer).toEqual(BASE_LAYER)
  })

  it('switches tabs, keeping a tool the tab offers and clearing the selection and preview', () => {
    editor().openProject(project(), {})
    editor().setTool('wall')
    editor().setSelection(['w1'])
    editor().setPreview(project())
    editor().setLayer(planLayer)
    expect(editor().layer).toEqual(planLayer)
    expect(editor().tool).toBe('wall')
    expect(editor().selection).toEqual([])
    expect(editor().preview).toBe(null)
  })

  it('keeps the Hand tool in every tab', () => {
    editor().openProject(project(), {})
    editor().setTool('pan')
    editor().setLayer(planLayer)
    expect(editor().tool).toBe('pan')
    editor().setLayer(BASE_LAYER)
    expect(editor().tool).toBe('pan')
  })

  it('falls back to the Select tool when the new tab does not offer the current one', () => {
    editor().openProject(project(), {})
    editor().setTool('calibrate')
    editor().setLayer(planLayer)
    expect(editor().tool).toBe('select')
    editor().setTool('room')
    editor().setLayer(BASE_LAYER)
    expect(editor().tool).toBe('select')
  })

  it('ignores a plan that does not exist', () => {
    editor().openProject(project(), {})
    editor().setLayer(variantLayer('missing'))
    expect(editor().layer).toEqual(BASE_LAYER)
  })

  it('clears the active apartment when the tab changes', () => {
    editor().openProject(withPlan(project(), { units: [unit] }), {})
    editor().setLayer(planLayer)
    editor().setActiveUnit('u1')
    expect(editor().activeUnitId).toBe('u1')
    editor().setLayer(BASE_LAYER)
    expect(editor().activeUnitId).toBe(null)
  })

  it('returns to the Structure tab when undo removes the active plan', () => {
    editor().openProject(project(), {})
    editor().apply((p) => ok({ ...p, variants: [...p.variants, emptyVariant('v2', 'Plan A')] }))
    editor().setLayer(variantLayer('v2'))
    editor().setTool('demolish')
    editor().undo()
    expect(editor().layer).toEqual(BASE_LAYER)
    expect(editor().tool).toBe('select')
    editor().redo()
    expect(present()?.variants).toHaveLength(2)
    expect(editor().layer).toEqual(BASE_LAYER)
  })

  it('forgets the active apartment when it is deleted, and keeps the plan', () => {
    editor().openProject(withPlan(project(), { units: [unit] }), {})
    editor().setLayer(planLayer)
    editor().setActiveUnit('u1')
    editor().update((p) => withPlan(p, { units: [] }))
    expect(editor().activeUnitId).toBe(null)
    expect(editor().layer).toEqual(planLayer)
    editor().undo()
    expect(present()?.variants[0].units).toEqual([unit])
    expect(editor().activeUnitId).toBe(null)
  })
})

describe('comparing plans', () => {
  const twoPlans = () =>
    unwrap(addVariant(project(), { id: 'plan-b', name: 'Plan B' }, sequentialIds('c')))

  it('compares the open plan, or the first, with the next other plan', () => {
    const p = twoPlans()
    expect(defaultComparison(p, BASE_LAYER)).toEqual({ left: PLAN_ID, right: 'plan-b' })
    expect(defaultComparison(p, variantLayer('plan-b'))).toEqual({ left: 'plan-b', right: PLAN_ID })
    expect(defaultComparison(project(), BASE_LAYER)).toBe(null)
  })

  it('compares existing plans only, and clears the selection', () => {
    editor().openProject(twoPlans(), {})
    editor().setSelection(['w1'])
    editor().setCompare({ left: PLAN_ID, right: 'nope' })
    expect(editor().compare).toBe(null)
    editor().setCompare({ left: PLAN_ID, right: 'plan-b' })
    expect(editor().compare).toEqual({ left: PLAN_ID, right: 'plan-b' })
    expect(editor().selection).toEqual([])
    editor().setCompare(null)
    expect(editor().compare).toBe(null)
  })

  it('ends when a compared plan goes away, or when a tab opens', () => {
    editor().openProject(project(), {})
    editor().apply((p) => addVariant(p, { id: 'plan-b', name: 'Plan B' }, sequentialIds('c')))
    editor().setCompare({ left: PLAN_ID, right: 'plan-b' })
    editor().undo()
    expect(editor().compare).toBe(null)
    editor().redo()
    editor().setCompare({ left: PLAN_ID, right: 'plan-b' })
    editor().setLayer(planLayer)
    expect(editor().compare).toBe(null)
  })

  it('hides and shows the walls, and shows them again when another project opens', () => {
    editor().openProject(project(), {})
    expect(editor().wallsVisible).toBe(true)
    editor().setWallsVisible(false)
    expect(editor().wallsVisible).toBe(false)
    expect(editor().history?.past).toEqual([])
    editor().openProject(project(), {})
    expect(editor().wallsVisible).toBe(true)
  })

  it('drops walls from the selection when the walls are hidden, keeping the rest', () => {
    const withDoor = withPlan(
      makeProject({
        walls: [makeWall('w1', [0, 0], [1000, 0])],
        openings: [makeOpening('o1', 'w1', { offset: 0 })],
      }),
      { walls: [makeWall('n1', [0, 500], [1000, 500])] },
    )
    editor().openProject(withDoor, {})
    editor().setSelection(['w1', 'o1', 'n1'])
    editor().setWallsVisible(false)
    expect(editor().selection).toEqual(['o1'])
    expect(editor().history?.past).toEqual([])
    editor().setWallsVisible(true)
    expect(editor().selection).toEqual(['o1'])
  })
})
