import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { variantLayer } from '../model/layers'
import { makeProject, makeRoom, makeWall, PLAN_ID, withPlan } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { NewVariantDialog } from './NewVariantDialog'

const present = () => {
  const p = useEditor.getState().history?.present
  if (!p) throw new Error('no project')
  return p
}

beforeEach(() => {
  resetEditor()
  // The first plan, "Current", demolishes the base wall and has one room.
  const project = withPlan(makeProject({ walls: [makeWall('w1', [0, 0], [4000, 0])] }), {
    demolishedBaseWallIds: ['w1'],
    rooms: [
      makeRoom(
        'r1',
        [
          [0, 0],
          [3000, 0],
          [3000, 2000],
          [0, 2000],
        ],
        { name: 'Kitchen' },
      ),
    ],
  })
  useEditor.getState().openProject(project, {})
  useEditor.getState().setDialog({ kind: 'newVariant' })
})

describe('NewVariantDialog', () => {
  it('suggests the next plan name and creates a plan from the structure only', async () => {
    render(<NewVariantDialog />)
    expect(screen.getByLabelText('Name')).toHaveValue('Plan A')
    expect(screen.getByLabelText('Start from')).toHaveDisplayValue('The structure only')
    await userEvent.click(screen.getByRole('button', { name: 'Create plan' }))

    const created = present().variants[1]
    expect(created).toMatchObject({
      name: 'Plan A',
      demolishedBaseWallIds: [],
      walls: [],
      rooms: [],
      units: [],
    })
    const state = useEditor.getState()
    expect(state.layer).toEqual(variantLayer(created.id))
    expect(state.dialog).toBe(null)
  })

  it('creates a copy of an existing plan under a new name', async () => {
    render(<NewVariantDialog />)
    expect(screen.getByRole('option', { name: 'A copy of “Current”' })).toBeInTheDocument()
    const name = screen.getByLabelText('Name')
    await userEvent.clear(name)
    await userEvent.type(name, 'Option 2')
    await userEvent.selectOptions(screen.getByLabelText('Start from'), PLAN_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Create plan' }))

    const [original, copy] = present().variants
    expect(copy.name).toBe('Option 2')
    expect(copy.demolishedBaseWallIds).toEqual(['w1'])
    expect(copy.rooms).toHaveLength(1)
    expect(copy.rooms[0].name).toBe('Kitchen')
    expect(copy.rooms[0].id).not.toBe(original.rooms[0].id)
    expect(useEditor.getState().layer).toEqual(variantLayer(copy.id))
  })

  it('needs a name, and Cancel closes without adding a plan', async () => {
    render(<NewVariantDialog />)
    await userEvent.clear(screen.getByLabelText('Name'))
    expect(screen.getByRole('button', { name: 'Create plan' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(useEditor.getState().dialog).toBe(null)
    expect(present().variants).toHaveLength(1)
  })
})
