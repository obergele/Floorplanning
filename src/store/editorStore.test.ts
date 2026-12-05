import { beforeEach, describe, expect, it } from 'vitest'
import { fail, ok } from '../model/result'
import { makeProject, makeWall } from '../model/testing'
import { resetEditor, selectRenderedProject, useEditor } from './editorStore'

const project = () => makeProject({ walls: [makeWall('w1', [0, 0], [1000, 0])] })
const present = () => useEditor.getState().history?.present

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
})
