import { beforeEach, describe, expect, it, vi } from 'vitest'
import { writeProjectFile } from '../io/projectFile'
import type { ProjectSummary } from '../io/projectRepo'
import { setBackdrop } from '../model/backdrop'
import { makeProject, TEST_NOW } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { openProjectFile } from './projectActions'

const file = () =>
  writeProjectFile(
    setBackdrop(
      { ...makeProject(), id: 'home', name: 'Home' },
      { imageId: 'scan1', widthPx: 1, heightPx: 1, source: { kind: 'image' } },
    ),
    { scan1: new Blob([new Uint8Array([1])], { type: 'image/png' }) },
  )

/** Fake storage that records the order of calls, so the test can check flush runs first. */
function storageWith(stored: ProjectSummary[]) {
  const calls: string[] = []
  return {
    calls,
    repo: {
      list: vi.fn(async () => {
        calls.push('list')
        return stored
      }),
    },
    autosaver: {
      flush: vi.fn(async () => {
        calls.push('flush')
      }),
    },
  }
}

beforeEach(() => resetEditor())

describe('openProjectFile', () => {
  it('opens the file as it is when this browser has no project with its id', async () => {
    const storage = storageWith([{ id: 'other', name: 'Other', updatedAt: TEST_NOW }])
    expect(await openProjectFile(await file(), storage)).toBe(null)
    const state = useEditor.getState()
    expect(state.history?.present).toMatchObject({ id: 'home', name: 'Home' })
    expect(state.history?.present.backdrop?.imageId).toBe('scan1')
    expect(Object.keys(state.images)).toEqual(['scan1'])
    expect(state.message).toBe(null)
  })

  it('opens the file as it is when the stored project is the same version', async () => {
    const storage = storageWith([{ id: 'home', name: 'Home', updatedAt: TEST_NOW }])
    expect(await openProjectFile(await file(), storage)).toBe(null)
    expect(useEditor.getState().history?.present.id).toBe('home')
    expect(useEditor.getState().message).toBe(null)
    expect(storage.calls).toEqual(['flush', 'list'])
  })

  it('opens a copy when the stored project is a different version', async () => {
    const storage = storageWith([
      { id: 'home', name: 'Home', updatedAt: '2026-03-01T00:00:00.000Z' },
    ])
    expect(await openProjectFile(await file(), storage)).toBe(null)
    const state = useEditor.getState()
    const project = state.history?.present
    expect(project?.id).not.toBe('home')
    expect(project?.name).toBe('Home (copy)')
    expect(project?.backdrop?.imageId).not.toBe('scan1')
    expect(Object.keys(state.images)).toEqual([project?.backdrop?.imageId])
    expect(state.message).toEqual({ key: 'messages.openedAsCopy', tone: 'info' })
    expect(storage.calls).toEqual(['flush', 'list'])
  })

  it('reports files that are not project files without touching storage', async () => {
    const storage = storageWith([])
    expect(await openProjectFile(new Blob(['nope']), storage)).toBe('notAProjectFile')
    expect(storage.calls).toEqual([])
    expect(useEditor.getState().history).toBe(null)
  })
})
