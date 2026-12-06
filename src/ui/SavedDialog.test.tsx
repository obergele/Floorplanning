import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { makeProject } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { SavedDialog } from './SavedDialog'

beforeEach(() => {
  resetEditor()
  useEditor.getState().openProject(makeProject(), {})
  useEditor.getState().setDialog({ kind: 'saved', name: 'Plan.floorplan', downloaded: false })
})

describe('SavedDialog', () => {
  it('names the file and closes with OK, which has the focus', async () => {
    render(<SavedDialog name="Plan.floorplan" downloaded={false} />)
    const dialog = screen.getByRole('dialog', { name: 'File saved' })
    expect(dialog).toHaveTextContent('The project was saved to Plan.floorplan.')
    const ok = screen.getByRole('button', { name: 'OK' })
    expect(ok).toHaveFocus()
    await userEvent.click(ok)
    expect(useEditor.getState().dialog).toBe(null)
  })

  it('says that a downloaded file went to the downloads', () => {
    render(<SavedDialog name="Plan.floorplan" downloaded />)
    expect(screen.getByRole('dialog', { name: 'File saved' })).toHaveTextContent(
      'The project was saved to your downloads as Plan.floorplan.',
    )
  })

  it('closes with Enter and with Esc', async () => {
    const { unmount } = render(<SavedDialog name="Plan.floorplan" downloaded={false} />)
    await userEvent.keyboard('{Enter}')
    expect(useEditor.getState().dialog).toBe(null)
    unmount()

    useEditor.getState().setDialog({ kind: 'saved', name: 'Plan.floorplan', downloaded: false })
    render(<SavedDialog name="Plan.floorplan" downloaded={false} />)
    await userEvent.keyboard('{Escape}')
    expect(useEditor.getState().dialog).toBe(null)
  })
})
