import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAutosaver, type Autosaver } from '../io/autosave'
import type { ProjectRepo, StoredProject } from '../io/projectRepo'
import { updateProjectSettings } from '../model/project'
import { makeProject } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { StartScreen } from '../ui/StartScreen'
import { useAutosave } from './useAutosave'

const save = vi.fn<ProjectRepo['save']>(async () => {})
const repo: ProjectRepo = {
  save,
  load: async () => null,
  list: async () => [],
  remove: async () => {},
}

let saver: Autosaver

beforeEach(() => {
  vi.useFakeTimers()
  saver = createAutosaver({ repo, onStatus: () => {} })
  save.mockClear()
  resetEditor()
})

afterEach(() => vi.useRealTimers())

const rename = (name: string) =>
  useEditor.getState().apply((p) => updateProjectSettings(p, { name }))

describe('useAutosave', () => {
  it('debounces edits within one project into a single save', async () => {
    renderHook(() => useAutosave(saver))
    useEditor.getState().openProject({ ...makeProject(), id: 'a' }, {})
    rename('First')
    rename('Second')
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0].name).toBe('Second')
  })

  it("saves the previous project's pending edit when another project is opened", async () => {
    renderHook(() => useAutosave(saver))
    useEditor.getState().openProject({ ...makeProject(), id: 'a' }, {})
    rename('Edited A')
    useEditor.getState().openProject({ ...makeProject(), id: 'b', name: 'B' }, {})
    await vi.advanceTimersByTimeAsync(1000)
    expect(save.mock.calls.map(([p]) => [p.id, p.name])).toEqual([
      ['a', 'Edited A'],
      ['b', 'B'],
    ])
  })

  it('saves a pending edit at once when the project is closed', async () => {
    renderHook(() => useAutosave(saver))
    useEditor.getState().openProject({ ...makeProject(), id: 'a' }, {})
    rename('Edited')
    useEditor.getState().closeProject()
    await vi.advanceTimersByTimeAsync(0)
    expect(save.mock.calls.map(([p]) => p.name)).toEqual(['Edited'])
  })
})

/** An in-memory repository whose saves take half a second, like a big scan in IndexedDB. */
function slowRepo(): ProjectRepo & { stored: Map<string, StoredProject> } {
  const stored = new Map<string, StoredProject>()
  return {
    stored,
    save: async (project, images) => {
      await new Promise((resolve) => setTimeout(resolve, 500))
      stored.set(project.id, { project, images })
    },
    load: async (id) => stored.get(id) ?? null,
    list: async () =>
      [...stored.values()].map(({ project: { id, name, updatedAt } }) => ({ id, name, updatedAt })),
    remove: async (id) => {
      stored.delete(id)
    },
  }
}

function App({ repo, autosaver }: { repo: ProjectRepo; autosaver: Autosaver }) {
  useAutosave(autosaver)
  const open = useEditor((s) => s.history !== null)
  return open ? null : <StartScreen repo={repo} autosaver={autosaver} />
}

describe('closing and reopening a project', () => {
  it('reopens the edited version when reopened less than a second after the edit', async () => {
    const slow = slowRepo()
    slow.stored.set('a', { project: { ...makeProject(), id: 'a', name: 'Saved' }, images: {} })
    const autosaver = createAutosaver({ repo: slow, onStatus: () => {} })
    render(<App repo={slow} autosaver={autosaver} />)
    const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
    const clickOpen = () => fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    await wait(0)
    clickOpen()
    await wait(0)
    act(() => {
      rename('Edited')
    })
    await wait(300)
    act(() => useEditor.getState().closeProject())
    await wait(600) // the list is back once the closing save is done: 900 ms after the edit
    clickOpen()
    await wait(0)
    expect(useEditor.getState().history?.present.name).toBe('Edited')

    await wait(3000)
    expect(slow.stored.get('a')?.project.name).toBe('Edited')
  })
})
