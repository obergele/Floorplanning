import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProject, makeWall } from '../model/testing'
import { fitBounds, projectBounds } from '../render/viewport'
import { resetEditor, useEditor } from '../store/editorStore'
import { Editor } from './Editor'

/** No stored projects, nothing waiting to be saved. */
const storage = { repo: { list: async () => [] }, autosaver: { flush: async () => {} } }

const walls = () => useEditor.getState().history?.present.base.walls ?? []

const pointer = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number) =>
  fireEvent[type](screen.getByTestId('plan-canvas'), { clientX: x, clientY: y, button: 0 })

const clickCanvas = (x: number, y: number) => {
  pointer('pointerMove', x, y)
  pointer('pointerDown', x, y)
  pointer('pointerUp', x, y)
}

afterEach(() => vi.unstubAllGlobals())

beforeEach(() => {
  resetEditor()
  useEditor.getState().openProject(makeProject(), {})
  useEditor.getState().setViewport({ zoom: 1, panX: 0, panY: 0 })
})

describe('Editor', () => {
  it('switches tools from the toolbar and shows the tool hint', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Wall' }))
    expect(useEditor.getState().tool).toBe('wall')
    expect(screen.getByRole('button', { name: 'Wall' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Click to start a wall.')
  })

  it('draws a wall on the canvas', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Wall' }))
    clickCanvas(100, 100)
    clickCanvas(3100, 100)
    expect(walls()).toHaveLength(1)
    expect(screen.getAllByTestId('wall')).toHaveLength(1)
  })

  it('places a wall of a typed length and undoes it with Ctrl+Z', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Wall' }))
    clickCanvas(0, 0)
    pointer('pointerMove', 500, 0)
    for (const key of ['4', '0', '0', '0', 'Enter']) fireEvent.keyDown(window, { key })
    expect(walls()[0]).toMatchObject({ a: { x: 0, y: 0 }, b: { x: 4000, y: 0 } })
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(walls()).toEqual([])
  })

  it('fits the view to a newly opened project, also when neither has a scan', () => {
    const size = { width: 800, height: 600 }
    // jsdom has no layout; report a fixed canvas size so the editor can fit the view.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        report: ResizeObserverCallback
        constructor(report: ResizeObserverCallback) {
          this.report = report
        }
        observe() {
          this.report([{ contentRect: size } as ResizeObserverEntry], this as never)
        }
        disconnect() {}
      },
    )
    render(<Editor {...storage} />)
    const next = { ...makeProject({ walls: [makeWall('w1', [50000, 0], [60000, 0])] }), id: 'next' }
    act(() => useEditor.getState().openProject(next, {}))
    expect(useEditor.getState().viewport).toEqual(fitBounds(projectBounds(next), size))
  })
})
