import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectRepo, ProjectSummary, StoredProject } from '../io/projectRepo'
import { makeProject, TEST_NOW } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { StartScreen } from './StartScreen'

const repoWith = (
  projects: ProjectSummary[],
  stored: StoredProject | null = null,
): ProjectRepo => ({
  save: vi.fn(async () => {}),
  load: vi.fn(async () => stored),
  list: vi.fn(async () => projects),
  remove: vi.fn(async () => {}),
})

const autosaver = { flush: async () => {} }

beforeEach(() => resetEditor())

describe('StartScreen', () => {
  it('creates a named project and opens the upload dialog', async () => {
    render(<StartScreen repo={repoWith([])} autosaver={autosaver} />)
    await userEvent.type(screen.getByLabelText('Project name'), 'My home')
    await userEvent.click(screen.getByRole('button', { name: 'Create project' }))
    const state = useEditor.getState()
    expect(state.history?.present.name).toBe('My home')
    expect(state.history?.present.variants[0].name).toBe('Current')
    expect(state.dialog).toEqual({ kind: 'upload' })
  })

  it('uses a default name when none is given', async () => {
    render(<StartScreen repo={repoWith([])} autosaver={autosaver} />)
    await userEvent.click(screen.getByRole('button', { name: 'Create project' }))
    expect(useEditor.getState().history?.present.name).toBe('Untitled plan')
  })

  it('lists and opens projects saved in this browser', async () => {
    const project = { ...makeProject(), id: 'a', name: 'Saved plan' }
    render(
      <StartScreen
        repo={repoWith([{ id: 'a', name: 'Saved plan', updatedAt: TEST_NOW }], {
          project,
          images: {},
        })}
        autosaver={autosaver}
      />,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Open' }))
    expect(useEditor.getState().history?.present.name).toBe('Saved plan')
  })

  it('shows an error for files that are not project files', async () => {
    render(<StartScreen repo={repoWith([])} autosaver={autosaver} />)
    fireEvent.change(screen.getByTestId('start-open-input'), {
      target: { files: [new File(['nope'], 'x.floorplan')] },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This is not a Floorplanning project file.',
    )
  })
})
