import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { writeProjectFile } from '../io/projectFile'
import { makeProject } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { useProjectFileDrop } from './useProjectFileDrop'

function dropOnWindow(file: File): Event {
  const event = new Event('drop', { cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: { files: [file], types: ['Files'] } })
  window.dispatchEvent(event)
  return event
}

const storage = { repo: { list: async () => [] }, autosaver: { flush: async () => {} } }

beforeEach(() => resetEditor())

describe('useProjectFileDrop', () => {
  it('opens a project file dropped on the window', async () => {
    const blob = await writeProjectFile({ ...makeProject(), name: 'Dropped' }, {})
    renderHook(() => useProjectFileDrop(storage, () => {}))
    const event = dropOnWindow(new File([blob], 'Dropped.floorplan'))
    expect(event.defaultPrevented).toBe(true)
    await waitFor(() => expect(useEditor.getState().history?.present.name).toBe('Dropped'))
  })

  it('reports damaged project files and ignores other files', async () => {
    const onError = vi.fn()
    renderHook(() => useProjectFileDrop(storage, onError))
    const ignored = dropOnWindow(new File(['x'], 'scan.png'))
    expect(ignored.defaultPrevented).toBe(true) // the browser must not navigate to the file
    dropOnWindow(new File(['nope'], 'broken.floorplan'))
    await waitFor(() => expect(onError).toHaveBeenCalledWith('notAProjectFile'))
    expect(useEditor.getState().history).toBe(null)
  })
})
