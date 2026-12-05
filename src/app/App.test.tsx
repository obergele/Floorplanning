import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetEditor } from '../store/editorStore'
import { App } from './App'

beforeEach(() => resetEditor())

describe('App', () => {
  it('shows the start screen when no project is open', async () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Floorplanning' })).toBeInTheDocument()
    expect(await screen.findByText('No saved projects yet.')).toBeInTheDocument()
  })
})
