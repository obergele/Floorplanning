import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FURNITURE_DRAG_TYPE } from '../catalog/furniture'
import { pointInPolygon } from '../geometry/polygon'
import { BASE_LAYER, variantLayer } from '../model/layers'
import {
  makeFurniture,
  makeOpening,
  makeProject,
  makeRoom,
  makeWall,
  PLAN_ID,
  withPlan,
} from '../model/testing'
import { PlanCanvas, type PlanCanvasProps } from './PlanCanvas'

const project = makeProject({
  walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])],
  openings: [makeOpening('o1', 'w1', { offset: 1000 })],
})

const planLayer = variantLayer(PLAN_ID)

/** 4000 × 3000 mm: 12.0 m². */
const square: [number, number][] = [
  [0, 0],
  [4000, 0],
  [4000, 3000],
  [0, 3000],
]

const ids = (elements: HTMLElement[]) => elements.map((e) => e.getAttribute('data-id'))

function renderCanvas(overrides: Partial<PlanCanvasProps> = {}) {
  const props: PlanCanvasProps = {
    project,
    layer: BASE_LAYER,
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
    expect(walls[0]).not.toHaveClass('wall--new')
    expect(screen.getAllByTestId('opening')).toHaveLength(1)
    expect(screen.queryAllByTestId('demolished-wall')).toHaveLength(0)
    expect(screen.queryAllByTestId('room')).toHaveLength(0)
    expect(screen.queryAllByTestId('unit-label')).toHaveLength(0)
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
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, button: 1, buttons: 4 })
    fireEvent.pointerMove(svg, { clientX: 130, clientY: 90, buttons: 4 })
    expect(onPointerDown).not.toHaveBeenCalled()
    expect(onViewportChange).toHaveBeenLastCalledWith({ zoom: 0.1, panX: 80, panY: 10 })
  })

  it('pans with a left-drag while the Hand tool is active, without involving the tool', () => {
    const onViewportChange = vi.fn()
    const onPointerDown = vi.fn()
    const onPointerMove = vi.fn()
    const onPointerUp = vi.fn()
    renderCanvas({ handTool: true, onViewportChange, onPointerDown, onPointerMove, onPointerUp })
    const svg = screen.getByTestId('plan-canvas')
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, button: 0, buttons: 1 })
    fireEvent.pointerMove(svg, { clientX: 130, clientY: 90, buttons: 1 })
    fireEvent.pointerUp(svg, { clientX: 130, clientY: 90, button: 0 })
    expect(onViewportChange).toHaveBeenLastCalledWith({ zoom: 0.1, panX: 80, panY: 10 })
    expect(onPointerDown).not.toHaveBeenCalled()
    expect(onPointerMove).not.toHaveBeenCalled()
    expect(onPointerUp).not.toHaveBeenCalled()
  })

  it('shows a grab cursor with the Hand tool, and a grabbing one while dragging', () => {
    renderCanvas({ handTool: true })
    const svg = screen.getByTestId('plan-canvas')
    expect(svg).toHaveClass('plan-canvas--grab')
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, button: 0 })
    expect(svg).toHaveClass('plan-canvas--grabbing')
    expect(svg).not.toHaveClass('plan-canvas--grab')
    fireEvent.pointerUp(svg, { clientX: 100, clientY: 100, button: 0 })
    expect(svg).toHaveClass('plan-canvas--grab')
    expect(svg).not.toHaveClass('plan-canvas--grabbing')
  })

  it('pans with Space and a left-drag in any tool, with a grab cursor while Space is held', () => {
    const onViewportChange = vi.fn()
    const onPointerDown = vi.fn()
    renderCanvas({ onViewportChange, onPointerDown })
    const svg = screen.getByTestId('plan-canvas')
    expect(svg).not.toHaveClass('plan-canvas--grab')
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    expect(svg).toHaveClass('plan-canvas--grab')
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, button: 0, buttons: 1 })
    expect(svg).toHaveClass('plan-canvas--grabbing')
    fireEvent.pointerMove(svg, { clientX: 130, clientY: 90, buttons: 1 })
    expect(onViewportChange).toHaveBeenLastCalledWith({ zoom: 0.1, panX: 80, panY: 10 })
    fireEvent.pointerUp(svg, { clientX: 130, clientY: 90, button: 0 })
    expect(svg).toHaveClass('plan-canvas--grab')
    fireEvent.keyUp(window, { key: ' ', code: 'Space' })
    expect(svg).not.toHaveClass('plan-canvas--grab')
    expect(onPointerDown).not.toHaveBeenCalled()
  })

  it('shows a grabbing cursor while dragging with the middle button', () => {
    renderCanvas()
    const svg = screen.getByTestId('plan-canvas')
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, button: 1 })
    expect(svg).toHaveClass('plan-canvas--grabbing')
    fireEvent.pointerUp(svg, { clientX: 100, clientY: 100, button: 1 })
    expect(svg).not.toHaveClass('plan-canvas--grabbing')
    expect(svg).not.toHaveClass('plan-canvas--grab')
  })

  describe('ends a pan whose release it cannot see', () => {
    /** Starts a Hand-tool pan and moves the view once. */
    function startPan() {
      const onViewportChange = vi.fn()
      const onPointerUp = vi.fn()
      renderCanvas({ handTool: true, onViewportChange, onPointerUp })
      const svg = screen.getByTestId('plan-canvas')
      fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, button: 0, buttons: 1 })
      fireEvent.pointerMove(svg, { clientX: 130, clientY: 90, buttons: 1 })
      expect(onViewportChange).toHaveBeenCalledTimes(1)
      expect(svg).toHaveClass('plan-canvas--grabbing')
      return { svg, onViewportChange, onPointerUp }
    }

    it.each([
      ['pointercancel', fireEvent.pointerCancel],
      ['lostpointercapture', fireEvent.lostPointerCapture],
    ])('on %s, without telling the tool', (_, end) => {
      const { svg, onViewportChange, onPointerUp } = startPan()
      end(svg)
      expect(svg).not.toHaveClass('plan-canvas--grabbing')
      expect(svg).toHaveClass('plan-canvas--grab')
      fireEvent.pointerMove(svg, { clientX: 160, clientY: 80, buttons: 1 })
      expect(onViewportChange).toHaveBeenCalledTimes(1)
      expect(onPointerUp).not.toHaveBeenCalled()
    })

    it('on a move with no button held', () => {
      const { svg, onViewportChange } = startPan()
      fireEvent.pointerMove(svg, { clientX: 160, clientY: 80, buttons: 0 })
      expect(svg).not.toHaveClass('plan-canvas--grabbing')
      fireEvent.pointerMove(svg, { clientX: 190, clientY: 70, buttons: 0 })
      expect(onViewportChange).toHaveBeenCalledTimes(1)
    })
  })

  it('ignores Space typed into a text field, and forgets it when the window loses focus', () => {
    renderCanvas()
    const svg = screen.getByTestId('plan-canvas')
    const input = document.body.appendChild(document.createElement('input'))
    fireEvent.keyDown(input, { key: ' ', code: 'Space' })
    expect(svg).not.toHaveClass('plan-canvas--grab')
    input.remove()
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    expect(svg).toHaveClass('plan-canvas--grab')
    fireEvent.blur(window)
    expect(svg).not.toHaveClass('plan-canvas--grab')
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

  it('draws a room outline being drawn', () => {
    const { container } = renderCanvas({
      overlay: [
        {
          kind: 'previewRoom',
          points: [
            { x: 0, y: 0 },
            { x: 1000, y: 0 },
            { x: 1000, y: 1000 },
          ],
        },
      ],
    })
    expect(container.querySelector('.overlay-room')).toHaveAttribute(
      'points',
      '0,0 1000,0 1000,1000',
    )
  })

  it('draws a plan: new and demolished walls, rooms, apartments, and entrances', () => {
    renderCanvas({
      layer: planLayer,
      selection: ['r1'],
      project: withPlan(project, {
        demolishedBaseWallIds: ['w2'],
        walls: [makeWall('n1', [0, 3000], [4000, 3000])],
        rooms: [makeRoom('r1', square, { name: 'Living room', unitId: 'u1' })],
        units: [{ id: 'u1', name: 'Apartment A', color: '#db2777', entranceOpeningIds: ['o1'] }],
      }),
    })

    const walls = screen.getAllByTestId('wall')
    expect(ids(walls)).toEqual(['w1', 'n1'])
    expect(walls[0]).not.toHaveClass('wall--new')
    expect(walls[1]).toHaveClass('wall--new')
    const demolished = screen.getAllByTestId('demolished-wall')
    expect(ids(demolished)).toEqual(['w2'])
    expect(demolished[0]).toHaveClass('wall--demolished')

    const room = screen.getByTestId('room')
    expect(room).toHaveClass('is-selected')
    expect(room).toHaveAttribute('fill', '#db2777')
    expect(room).toHaveAttribute('fill-opacity', '0.25')
    const roomLabel = screen.getByTestId('room-label')
    expect(roomLabel).toHaveTextContent('Living room')
    expect(roomLabel).toHaveTextContent('12.0 m²')

    const unitLabel = screen.getByTestId('unit-label')
    expect(unitLabel).toHaveTextContent('Apartment A')
    expect(unitLabel).toHaveTextContent('12.0 m²')
    expect(unitLabel).not.toHaveAttribute('fill')
    expect(within(unitLabel).getByTestId('unit-label-marker')).toHaveAttribute('fill', '#db2777')

    const entrance = screen.getByTestId('opening')
    expect(entrance).toHaveClass('is-entrance')
    expect(entrance).toHaveAttribute('stroke', '#db2777')
  })

  it('labels an L-shaped room inside the room, not at its centroid outside it', () => {
    const lShape: [number, number][] = [
      [0, 0],
      [4000, 0],
      [4000, 1000],
      [1000, 1000],
      [1000, 4000],
      [0, 4000],
    ]
    renderCanvas({
      layer: planLayer,
      project: withPlan(project, { rooms: [makeRoom('r1', lShape, { name: 'Hall' })] }),
    })
    const label = screen.getByTestId('room-label')
    const at = { x: Number(label.getAttribute('x')), y: Number(label.getAttribute('y')) }
    expect(pointInPolygon(at, makeRoom('r1', lShape).polygon)).toBe(true)
  })

  it('draws demolished openings, and rooms outside any apartment in grey', () => {
    renderCanvas({
      layer: planLayer,
      project: withPlan(project, {
        demolishedBaseOpeningIds: ['o1'],
        rooms: [makeRoom('r1', square, { name: 'Hall' })],
      }),
    })
    expect(screen.queryAllByTestId('opening')).toHaveLength(0)
    const demolished = screen.getAllByTestId('demolished-opening')
    expect(ids(demolished)).toEqual(['o1'])
    expect(demolished[0]).toHaveClass('opening--demolished')
    expect(screen.getByTestId('room')).toHaveAttribute('fill', '#94a3b8')
    expect(screen.getByTestId('room')).not.toHaveClass('is-selected')
    expect(screen.getByTestId('room-label')).toHaveTextContent('Hall')
    expect(screen.queryAllByTestId('unit-label')).toHaveLength(0)
  })
  it('draws furniture over the rooms and under the walls, keeping labels upright', () => {
    const { container } = renderCanvas({
      layer: planLayer,
      selection: ['f1'],
      project: withPlan(project, {
        rooms: [makeRoom('r1', square, { name: 'Bedroom' })],
        furniture: [
          makeFurniture('f1', [2000, 1500], {
            catalogId: 'doubleBed',
            width: 1600,
            depth: 2000,
            rotationDeg: 90,
            label: 'Guest bed',
          }),
          makeFurniture('f2', [500, 500], { catalogId: 'chair', width: 450, depth: 500 }),
        ],
      }),
    })
    const items = screen.getAllByTestId('furniture')
    expect(ids(items)).toEqual(['f1', 'f2'])
    expect(items[0]).toHaveClass('is-selected')
    expect(items[1]).not.toHaveClass('is-selected')
    expect(items[0].querySelector('g')).toHaveAttribute(
      'transform',
      'translate(2000 1500) rotate(90) translate(-800 -1000)',
    )
    // Outline plus two pillows and the blanket line.
    expect(items[0].querySelectorAll('.furniture-outline')).toHaveLength(1)
    expect(items[0].querySelectorAll('.furniture-detail')).toHaveLength(3)
    // The label is not inside the turned group, so it stays upright.
    expect(within(items[0]).getByText('Guest bed')).toBeInTheDocument()
    expect(items[0].querySelector(':scope > g[transform] text')).toBe(null)

    const order = [...container.querySelectorAll('[data-testid]')].map((e) =>
      e.getAttribute('data-testid'),
    )
    expect(order.indexOf('room')).toBeLessThan(order.indexOf('furniture'))
    expect(order.indexOf('furniture')).toBeLessThan(order.indexOf('wall'))
    expect(order.indexOf('wall')).toBeLessThan(order.indexOf('room-label'))
  })

  it('draws no furniture in the Structure tab', () => {
    renderCanvas({
      project: withPlan(project, { furniture: [makeFurniture('f1', [2000, 1500])] }),
    })
    expect(screen.queryAllByTestId('furniture')).toHaveLength(0)
  })

  it('draws an item being placed and the turning handle', () => {
    const { container } = renderCanvas({
      overlay: [
        {
          kind: 'previewFurniture',
          catalogId: 'sofa',
          position: { x: 1000, y: 1000 },
          rotationDeg: 0,
          width: 2000,
          depth: 900,
        },
        { kind: 'rotateHandle', from: { x: 0, y: 0 }, at: { x: 0, y: 240 } },
      ],
    })
    expect(container.querySelector('.furniture-item--ghost')).not.toBe(null)
    expect(container.querySelector('.overlay-rotate-handle')).toHaveAttribute('cy', '240')
    expect(container.querySelector('.overlay-rotate-stem')).toHaveAttribute('y2', '240')
  })

  it('can leave out demolished walls and openings, keeping everything that stands', () => {
    renderCanvas({
      layer: planLayer,
      demolishedVisible: false,
      project: withPlan(project, {
        demolishedBaseWallIds: ['w2'],
        demolishedBaseOpeningIds: ['o1'],
      }),
    })
    expect(screen.queryAllByTestId('demolished-wall')).toHaveLength(0)
    expect(screen.queryAllByTestId('demolished-opening')).toHaveLength(0)
    expect(ids(screen.getAllByTestId('wall'))).toEqual(['w1'])
  })
})

/**
 * A drag event as a browser sends it. jsdom has no DragEvent or DataTransfer, so this is a mouse
 * event with a stand-in for dataTransfer.
 */
function dragEvent(type: 'dragover' | 'drop', catalogId: string | null, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })
  Object.defineProperty(event, 'dataTransfer', {
    value: {
      types: catalogId === null ? ['text/plain'] : [FURNITURE_DRAG_TYPE],
      getData: (format: string) => (format === FURNITURE_DRAG_TYPE ? (catalogId ?? '') : ''),
      dropEffect: 'none',
      files: [],
    },
  })
  return event
}

describe('PlanCanvas drop target', () => {
  it('reports an item dropped from the furniture library at its plan position', () => {
    const onDropFurniture = vi.fn()
    renderCanvas({ onDropFurniture })
    const svg = screen.getByTestId('plan-canvas')
    // Returning false means the canvas accepted the drag by preventing the default.
    expect(fireEvent(svg, dragEvent('dragover', 'doubleBed', 150, 120))).toBe(false)
    fireEvent(svg, dragEvent('drop', 'doubleBed', 150, 120))
    expect(onDropFurniture).toHaveBeenCalledWith('doubleBed', {
      point: { x: 1000, y: 1000 },
      shiftKey: false,
      altKey: false,
    })
  })

  it('refuses other drags, and every drag without a handler', () => {
    const onDropFurniture = vi.fn()
    const { unmount } = renderCanvas({ onDropFurniture })
    expect(fireEvent(screen.getByTestId('plan-canvas'), dragEvent('dragover', null, 0, 0))).toBe(
      true,
    )
    unmount()
    renderCanvas()
    expect(fireEvent(screen.getByTestId('plan-canvas'), dragEvent('dragover', 'sofa', 0, 0))).toBe(
      true,
    )
  })

  it('can leave the walls out, keeping the openings with see-through gaps', () => {
    const { container } = renderCanvas({
      layer: planLayer,
      wallsVisible: false,
      project: withPlan(project, { demolishedBaseWallIds: ['w2'] }),
    })
    expect(screen.queryAllByTestId('wall')).toHaveLength(0)
    expect(screen.queryAllByTestId('demolished-wall')).toHaveLength(0)
    expect(screen.getAllByTestId('opening')).toHaveLength(1)
    expect(container.querySelector('.openings')).toHaveClass('openings--walls-hidden')
  })

  it('draws the walls when nothing says otherwise', () => {
    const { container } = renderCanvas()
    expect(screen.getAllByTestId('wall')).toHaveLength(2)
    expect(container.querySelector('.openings')).not.toHaveClass('openings--walls-hidden')
  })
})
