import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { makeProject } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { SaveBanner } from './SaveBanner'

beforeEach(() => {
  resetEditor()
  useEditor.getState().openProject(makeProject(), {})
})

describe('SaveBanner', () => {
  it('warns and offers a project file while autosave is failing', () => {
    useEditor.getState().setSaveStatus('error')
    render(<SaveBanner />)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your work is not being saved in this browser.',
    )
    expect(screen.getByRole('button', { name: 'Save a project file' })).toBeInTheDocument()
  })

  it('renders nothing while autosave works', () => {
    useEditor.getState().setSaveStatus('saved')
    const { container } = render(<SaveBanner />)
    expect(container).toBeEmptyDOMElement()
  })
})
