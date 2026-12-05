import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeOpening, makeProject, makeWall } from '../model/testing'
import { PlanCanvas, type PlanCanvasProps } from './PlanCanvas'

const project = makeProject({
  walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])],
  openings: [makeOpening('o1', 'w1', { offset: 1000 })],
})

function renderCanvas(overrides: Partial<PlanCanvasProps> = {}) {
  const props: PlanCanvasProps = {
    project,
    imageUrl: null,
    viewport: { zoom: 0.1, panX: 50, panY: 20 },
    selection: ['w2'],
    overlay: [],
    onViewportChange: () => {},
    onPointerDown: () => {},
    onPointerMove: () => {},
    onPointerUp: () => {},
    onResize: () => {},
    ...overrides,
  }
  return render(<PlanCanvas {...props} />)
}

describe('PlanCanvas', () => {
  it('draws walls and openings and marks the selection', () => {
    renderCanvas()
    const walls = screen.getAllByTestId('wall')
    expect(walls).toHaveLength(2)
    expect(walls[1]).toHaveClass('is-selected')
    expect(screen.getAllByTestId('opening')).toHaveLength(1)
  })

  it('reports pointer positions in plan coordinates', () => {
    const onPointerDown = vi.fn()
    renderCanvas({ onPointerDown })
    fireEvent.pointerDown(screen.getByTestId('plan-canvas'), {
      clientX: 150,
      clientY: 120,
      button: 0,
      shiftKey: true,
    })
    expect(onPointerDown).toHaveBeenCalledWith({
      point: { x: 1000, y: 1000 },
      shiftKey: true,
      altKey: false,
    })
  })

  it('still handles the press when the pointer cannot be captured', () => {
    const onPointerDown = vi.fn()
    renderCanvas({ onPointerDown })
    const svg = screen.getByTestId('plan-canvas')
    Object.assign(svg, {
      setPointerCapture: () => {
        throw new DOMException('No active pointer', 'NotFoundError')
      },
    })
    fireEvent.pointerDown(svg, { clientX: 150, clientY: 120, button: 0 })
    expect(onPointerDown).toHaveBeenCalledTimes(1)
  })

  it('pans with the middle button without involving the tool', () => {
    const onViewportChange = vi.fn()
    const onPointerDown = vi.fn()
    renderCanvas({ onViewportChange, onPointerDown })
    const svg = screen.getByTestId('plan-canvas')
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, button: 1 })
    fireEvent.pointerMove(svg, { clientX: 130, clientY: 90 })
    expect(onPointerDown).not.toHaveBeenCalled()
    expect(onViewportChange).toHaveBeenLastCalledWith({ zoom: 0.1, panX: 80, panY: 10 })
  })

  it('draws overlay shapes with length labels', () => {
    renderCanvas({
      overlay: [
        { kind: 'previewWall', a: { x: 0, y: 0 }, b: { x: 12450, y: 0 }, thickness: 100 },
        { kind: 'dimension', from: { x: 0, y: 0 }, to: { x: 12450, y: 0 } },
      ],
    })
    expect(screen.getByText('12,450 mm')).toBeInTheDocument()
  })
})
