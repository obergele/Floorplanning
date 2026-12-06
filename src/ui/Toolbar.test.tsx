import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { variantLayer } from '../model/layers'
import { makeProject, PLAN_ID } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { Toolbar } from './Toolbar'

const buttonNames = () => screen.getAllByRole('button').map((button) => button.textContent)

beforeEach(() => {
  resetEditor()
  useEditor.getState().openProject(makeProject(), {})
})

describe('Toolbar', () => {
  it('offers the structure tools and the scan upload in the Structure tab', () => {
    render(<Toolbar />)
    expect(buttonNames()).toEqual([
      'Select',
      'Move view',
      'Wall',
      'Rectangle',
      'Door',
      'Window',
      'Set scale',
      'Straighten scan',
      'Upload scan',
    ])
    expect(screen.getByLabelText('Wall type')).toBeInTheDocument()
  })

  it('offers the plan tools in a plan tab', () => {
    useEditor.getState().setLayer(variantLayer(PLAN_ID))
    render(<Toolbar />)
    expect(buttonNames()).toEqual([
      'Select',
      'Move view',
      'Wall',
      'Rectangle',
      'Door',
      'Window',
      'Demolish',
      'Room',
      'Apartment',
      'Furniture',
    ])
    expect(screen.getByLabelText('Wall type')).toBeInTheDocument()
  })

  it('switches tools and marks the active one', () => {
    useEditor.getState().setLayer(variantLayer(PLAN_ID))
    render(<Toolbar />)
    fireEvent.click(screen.getByRole('button', { name: 'Room' }))
    expect(useEditor.getState().tool).toBe('room')
    expect(screen.getByRole('button', { name: 'Room' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Select' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('turns the walls off and on with "Show walls", in every tab', () => {
    render(<Toolbar />)
    const toggle = screen.getByLabelText('Show walls')
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)
    expect(useEditor.getState().wallsVisible).toBe(false)
    expect(toggle).not.toBeChecked()
    fireEvent.click(toggle)
    expect(useEditor.getState().wallsVisible).toBe(true)
  })
  it('offers "Show demolished walls" in plan tabs only', () => {
    const { unmount } = render(<Toolbar />)
    expect(screen.queryByLabelText('Show demolished walls')).toBe(null)
    unmount()
    useEditor.getState().setLayer(variantLayer(PLAN_ID))
    render(<Toolbar />)
    const toggle = screen.getByLabelText('Show demolished walls')
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)
    expect(useEditor.getState().demolishedVisible).toBe(false)
  })
})
