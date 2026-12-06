import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileHandleLike } from '../io/fileAccess'
import { sequentialIds } from '../model/ids'
import { BASE_LAYER, variantLayer } from '../model/layers'
import { makeProject, makeWall, PLAN_ID } from '../model/testing'
import { addVariant } from '../model/variants'
import { resetEditor, useEditor } from '../store/editorStore'
import { TopBar } from './TopBar'

const storage = { repo: { list: async () => [] }, autosaver: { flush: async () => {} } }

/** A file handle whose writes succeed until `fail` is set. */
function handle(state: { fail: boolean }): FileHandleLike {
  return {
    name: 'Saved plan.floorplan',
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

  it('confirms every save in a dialog, also when it writes to the same file again', async () => {
    const picker = vi.fn<() => Promise<FileHandleLike>>().mockResolvedValue(handle({ fail: false }))
    Object.assign(window, { showSaveFilePicker: picker })
    render(<TopBar {...storage} />)
    const saved = { kind: 'saved', name: 'Saved plan.floorplan', downloaded: false }

    fireEvent.click(screen.getByRole('button', { name: 'Save file' }))
    await waitFor(() => expect(useEditor.getState().dialog).toEqual(saved))
    act(() => useEditor.getState().setDialog(null))
    fireEvent.click(screen.getByRole('button', { name: 'Save file' }))
    await waitFor(() => expect(useEditor.getState().dialog).toEqual(saved))
    expect(picker).toHaveBeenCalledTimes(1)
  })

  it('shows no dialog when the save dialog is cancelled', async () => {
    const picker = vi.fn(async () => {
      throw new DOMException('Cancelled', 'AbortError')
    })
    Object.assign(window, { showSaveFilePicker: picker })
    render(<TopBar {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save file' }))
    await waitFor(() => expect(picker).toHaveBeenCalledTimes(1))
    await act(async () => {})
    expect(useEditor.getState().dialog).toBe(null)
    expect(useEditor.getState().message).toBe(null)
  })

  it('says that a downloaded copy went to the downloads', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<TopBar {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save file' }))
    await waitFor(() =>
      expect(useEditor.getState().dialog).toEqual({
        kind: 'saved',
        name: 'Test plan.floorplan',
        downloaded: true,
      }),
    )
    expect(click).toHaveBeenCalledTimes(1)
    click.mockRestore()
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

describe('TopBar rotate button', () => {
  const walls = () => useEditor.getState().history?.present.base.walls ?? []

  it('is offered once there is something to turn', () => {
    render(<TopBar {...storage} />)
    const rotate = screen.getByRole('button', { name: 'Rotate 90°' })
    expect(rotate).toHaveAttribute('title', 'Rotate the drawing 90° clockwise')
    expect(rotate).toBeDisabled()
    act(() =>
      useEditor
        .getState()
        .update((p) => ({ ...p, base: { ...p.base, walls: [makeWall('w1', [0, 0], [4000, 0])] } })),
    )
    expect(rotate).toBeEnabled()
  })

  it('turns the whole drawing clockwise in one undoable step, also in a plan tab', () => {
    useEditor
      .getState()
      .openProject(makeProject({ walls: [makeWall('w1', [0, 0], [4000, 0])] }), {})
    useEditor.getState().setLayer(variantLayer(PLAN_ID))
    render(<TopBar {...storage} />)

    fireEvent.click(screen.getByRole('button', { name: 'Rotate 90°' }))
    // Around the wall's midpoint (2000, 0): the level wall now runs down the screen.
    expect(walls()[0]).toMatchObject({ a: { x: 2000, y: -2000 }, b: { x: 2000, y: 2000 } })
    expect(useEditor.getState().history?.past).toHaveLength(1)
    expect(useEditor.getState().layer).toEqual(variantLayer(PLAN_ID))

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(walls()[0]).toMatchObject({ a: { x: 0, y: 0 }, b: { x: 4000, y: 0 } })
  })
})

describe('TopBar Compare button', () => {
  it('is disabled while there is one plan, and says why', () => {
    render(<TopBar {...storage} />)
    const button = screen.getByRole('button', { name: 'Compare' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', 'Add a second plan to compare plans')
  })

  it('starts and ends a comparison of the open plan and the next one', () => {
    useEditor
      .getState()
      .apply((p) => addVariant(p, { id: 'plan-b', name: 'Plan B' }, sequentialIds('c')))
    useEditor.getState().setLayer(variantLayer('plan-b'))
    render(<TopBar {...storage} />)
    const button = screen.getByRole('button', { name: 'Compare' })
    expect(button).toHaveAttribute('title', 'Show two plans side by side')
    fireEvent.click(button)
    expect(useEditor.getState().compare).toEqual({ left: 'plan-b', right: PLAN_ID })
    expect(button).toHaveAttribute('aria-pressed', 'true')
    // No tab is open while comparing, so a click on any tab opens it.
    expect(screen.getByRole('tab', { name: 'Plan B' })).toHaveAttribute('aria-selected', 'false')
    fireEvent.click(button)
    expect(useEditor.getState().compare).toBe(null)
  })
})

describe('TopBar Export button', () => {
  it('opens the export dialog', () => {
    render(<TopBar {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    expect(useEditor.getState().dialog).toEqual({ kind: 'export' })
  })
})
