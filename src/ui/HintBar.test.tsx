import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { makeProject } from '../model/testing'
import { resetEditor, useEditor } from '../store/editorStore'
import { HintBar } from './HintBar'

const size = { width: 800, height: 600 }

beforeEach(() => {
  resetEditor()
  useEditor.getState().openProject(makeProject(), {})
})

describe('HintBar', () => {
  it('shows the tool hint when there is no message', () => {
    render(<HintBar hint={{ key: 'hints.room' }} size={size} />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Click inside a space enclosed by walls to make it a room.')
    expect(status).not.toHaveClass('hint--warning')
    expect(status).not.toHaveClass('hint--error')
  })

  it('shows warnings in amber', () => {
    useEditor.getState().showMessage({ key: 'messages.loadBearingDemolished', tone: 'warning' })
    render(<HintBar hint={{ key: 'hints.room' }} size={size} />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('This is a load-bearing wall.')
    expect(status).toHaveClass('hint--warning')
    expect(status).not.toHaveClass('hint--error')
  })

  it('shows errors in red', () => {
    useEditor.getState().showMessage({ key: 'errors.lastVariant', tone: 'error' })
    render(<HintBar hint={{ key: 'hints.room' }} size={size} />)
    expect(screen.getByRole('status')).toHaveClass('hint--error')
  })
})
