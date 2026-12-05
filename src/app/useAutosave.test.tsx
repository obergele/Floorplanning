import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectRepo } from '../io/projectRepo'
import { updateProjectSettings } from '../model/project'
import { makeProject } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { useAutosave } from './useAutosave'

const save = vi.fn<ProjectRepo['save']>(async () => {})
const repo: ProjectRepo = {
  save,
  load: async () => null,
  list: async () => [],
  remove: async () => {},
}

beforeEach(() => {
  vi.useFakeTimers()
  save.mockClear()
  resetEditor()
})

afterEach(() => vi.useRealTimers())

const rename = (name: string) =>
  useEditor.getState().apply((p) => updateProjectSettings(p, { name }))

describe('useAutosave', () => {
  it('debounces edits within one project into a single save', async () => {
    renderHook(() => useAutosave(repo))
    useEditor.getState().openProject({ ...makeProject(), id: 'a' }, {})
    rename('First')
    rename('Second')
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0].name).toBe('Second')
  })

  it("saves the previous project's pending edit when another project is opened", async () => {
    renderHook(() => useAutosave(repo))
    useEditor.getState().openProject({ ...makeProject(), id: 'a' }, {})
    rename('Edited A')
    useEditor.getState().openProject({ ...makeProject(), id: 'b', name: 'B' }, {})
    await vi.advanceTimersByTimeAsync(1000)
    expect(save.mock.calls.map(([p]) => [p.id, p.name])).toEqual([
      ['a', 'Edited A'],
      ['b', 'B'],
    ])
  })
})
