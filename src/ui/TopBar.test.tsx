import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileHandleLike } from '../io/fileAccess'
import { sequentialIds } from '../model/ids'
import { BASE_LAYER, variantLayer } from '../model/layers'
import { makeProject } from '../model/testing'
import { addVariant } from '../model/variants'
import { resetEditor, useEditor } from '../store/editorStore'
import { TopBar } from './TopBar'

const storage = { repo: { list: async () => [] }, autosaver: { flush: async () => {} } }

/** A file handle whose writes succeed until `fail` is set. */
function handle(state: { fail: boolean }): FileHandleLike {
  return {
    createWritable: async () => ({
      write: async () => {
        if (state.fail) throw new DOMException('The file was moved', 'NotFoundError')
      },
      close: async () => {},
    }),
  }
}

beforeEach(() => {
  resetEditor()
  useEditor.getState().openProject(makeProject(), {})
})

afterEach(() => {
  delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker
})

describe('TopBar', () => {
  it('asks for a new file after saving to the previous one failed', async () => {
    const first = { fail: false }
    const picker = vi
      .fn<() => Promise<FileHandleLike>>()
      .mockResolvedValueOnce(handle(first))
      .mockResolvedValueOnce(handle({ fail: false }))
    Object.assign(window, { showSaveFilePicker: picker })
    render(<TopBar {...storage} />)
    const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save file' }))

    save()
    await waitFor(() => expect(picker).toHaveBeenCalledTimes(1))
    first.fail = true
    save()
    await waitFor(() =>
      expect(useEditor.getState().message).toEqual({ key: 'errors.saveFailed', tone: 'error' }),
    )
    save()
    await waitFor(() => expect(picker).toHaveBeenCalledTimes(2))
  })
})

describe('TopBar plan tabs', () => {
  it('shows the structure and one tab per plan, and switches between them', () => {
    useEditor
      .getState()
      .apply((p) => addVariant(p, { id: 'plan-b', name: 'Plan B' }, sequentialIds('c')))
    render(<TopBar {...storage} />)
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Structure',
      'Current',
      'Plan B',
    ])
    expect(screen.getByRole('tab', { name: 'Structure' })).toHaveAttribute('aria-selected', 'true')

    fireEvent.click(screen.getByRole('tab', { name: 'Plan B' }))
    expect(useEditor.getState().layer).toEqual(variantLayer('plan-b'))
    expect(screen.getByRole('tab', { name: 'Plan B' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Structure' })).toHaveAttribute('aria-selected', 'false')

    fireEvent.click(screen.getByRole('tab', { name: 'Structure' }))
    expect(useEditor.getState().layer).toEqual(BASE_LAYER)
  })

  it('opens the new plan dialog from the "+" button', () => {
    render(<TopBar {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'New plan' }))
    expect(useEditor.getState().dialog).toEqual({ kind: 'newVariant' })
  })
})
