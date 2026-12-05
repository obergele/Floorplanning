import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { makeOpening, makeProject, makeWall } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { PropertiesPanel } from './PropertiesPanel'

const present = () => {
  const p = useEditor.getState().history?.present
  if (!p) throw new Error('no project')
  return p
}

beforeEach(() => {
  resetEditor()
  useEditor.getState().openProject(
    makeProject({
      walls: [
        makeWall('w1', [0, 0], [4000, 0], { height: 2600 }),
        makeWall('w2', [0, 0], [0, 3000], { height: 2400 }),
      ],
      openings: [makeOpening('o1', 'w1', { offset: 1000 })],
    }),
    {},
  )
})

describe('PropertiesPanel', () => {
  it('edits the height of several walls at once', async () => {
    useEditor.getState().setSelection(['w1', 'w2'])
    render(<PropertiesPanel />)
    expect(screen.getByText('2 walls selected')).toBeInTheDocument()
    const height = screen.getByLabelText('Height (mm)')
    expect(height).toHaveValue('')
    expect(height).toHaveAttribute('placeholder', 'Mixed')
    await userEvent.type(height, '2800{Enter}')
    expect(present().base.walls.map((w) => w.height)).toEqual([2800, 2800])
  })

  it('shows the length of a single wall', () => {
    useEditor.getState().setSelection(['w1'])
    render(<PropertiesPanel />)
    expect(screen.getByLabelText('Length')).toHaveTextContent('4,000 mm')
  })

  it('rejects values that are not positive whole numbers', async () => {
    useEditor.getState().setSelection(['w1'])
    render(<PropertiesPanel />)
    const thickness = screen.getByLabelText('Thickness (mm)')
    await userEvent.clear(thickness)
    await userEvent.type(thickness, '-5{Enter}')
    expect(present().base.walls[0].thickness).toBe(100)
    expect(useEditor.getState().message).toEqual({ key: 'errors.invalidValue', tone: 'error' })
  })

  it('sets the default wall height and applies it to every wall', async () => {
    render(<PropertiesPanel />)
    const field = screen.getByLabelText('Default wall height (mm)')
    await userEvent.clear(field)
    await userEvent.type(field, '2700{Enter}')
    expect(present().defaultWallHeight).toBe(2700)
    await userEvent.click(screen.getByRole('button', { name: 'Apply to all walls' }))
    expect(present().base.walls.map((w) => w.height)).toEqual([2700, 2700])
  })

  it('edits openings and flips doors', async () => {
    useEditor.getState().setSelection(['o1'])
    render(<PropertiesPanel />)
    expect(screen.getByText('1 opening selected')).toBeInTheDocument()
    const width = screen.getByLabelText('Width (mm)')
    await userEvent.clear(width)
    await userEvent.type(width, '1000{Enter}')
    expect(present().base.openings[0].width).toBe(1000)
    await userEvent.click(screen.getByRole('button', { name: 'Flip hinge side' }))
    expect(present().base.openings[0].hinge).toBe('b')
  })

  it('deletes the selection', async () => {
    useEditor.getState().setSelection(['w2'])
    render(<PropertiesPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(present().base.walls.map((w) => w.id)).toEqual(['w1'])
    expect(useEditor.getState().selection).toEqual([])
  })
})
