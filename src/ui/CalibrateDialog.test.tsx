import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { setBackdrop } from '../model/backdrop'
import { makeProject } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { CalibrateDialog } from './CalibrateDialog'

const p1 = { x: 0, y: 0 }
const p2 = { x: 1000, y: 0 }

beforeEach(() => {
  resetEditor()
  const project = setBackdrop(makeProject(), {
    imageId: 'img',
    widthPx: 2000,
    heightPx: 1000,
    source: { kind: 'image' },
  })
  useEditor.getState().openProject(project, {})
  useEditor.getState().setDialog({ kind: 'calibrate', p1, p2 })
})

describe('CalibrateDialog', () => {
  it('sets the scale and moves on to the wall tool', async () => {
    render(<CalibrateDialog p1={p1} p2={p2} />)
    await userEvent.type(screen.getByLabelText('Length (mm)'), '5000')
    await userEvent.click(screen.getByRole('button', { name: 'Use this length' }))
    const state = useEditor.getState()
    expect(state.history?.present.backdrop).toMatchObject({ mmPerPx: 50, calibrated: true })
    expect(state.tool).toBe('wall')
    expect(state.dialog).toBe(null)
  })

  it('rejects a length that is not a positive whole number', async () => {
    render(<CalibrateDialog p1={p1} p2={p2} />)
    await userEvent.type(screen.getByLabelText('Length (mm)'), 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Use this length' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a positive whole number.')
    expect(useEditor.getState().dialog).not.toBe(null)
  })
})
