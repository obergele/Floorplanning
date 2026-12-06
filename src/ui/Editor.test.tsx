import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FURNITURE_DRAG_TYPE } from '../catalog/furniture'
import { setBackdrop } from '../model/backdrop'
import { sequentialIds } from '../model/ids'
import { variantLayer } from '../model/layers'
import { makeProject, makeRoom, makeWall, PLAN_ID, withPlan } from '../model/testing'
import { addVariant } from '../model/variants'
import { fitBounds, projectBounds } from '../render/viewport'
import { resetEditor, useEditor } from '../store/editorStore'
import { Editor } from './Editor'

/** No stored projects, nothing waiting to be saved. */
const storage = { repo: { list: async () => [] }, autosaver: { flush: async () => {} } }

const walls = () => useEditor.getState().history?.present.base.walls ?? []

/** `buttons: 1` holds the left button down during a move, as in a drag. */
const pointer = (
  type: 'pointerDown' | 'pointerMove' | 'pointerUp',
  x: number,
  y: number,
  buttons = 0,
) =>
  fireEvent[type](screen.getByTestId('plan-canvas'), { clientX: x, clientY: y, button: 0, buttons })

const clickCanvas = (x: number, y: number) => {
  pointer('pointerMove', x, y)
  pointer('pointerDown', x, y)
  pointer('pointerUp', x, y)
}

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

/** jsdom has no layout; report a fixed canvas size so the editor can fit the view. */
function reportCanvasSize(size: { width: number; height: number }) {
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

  it('selects the Hand tool with H, but not while typing in a field', () => {
    render(<Editor {...storage} />)
    fireEvent.keyDown(screen.getByLabelText('Project name'), { key: 'h' })
    expect(useEditor.getState().tool).toBe('select')
    fireEvent.keyDown(window, { key: 'h' })
    expect(useEditor.getState().tool).toBe('pan')
    expect(screen.getByRole('button', { name: 'Move view' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'Drag to move the view. In any tool you can also hold Space and drag, or drag with the middle mouse button.',
    )
  })

  it('moves the view with the Hand tool and draws nothing', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Move view' }))
    pointer('pointerDown', 100, 100, 1)
    pointer('pointerMove', 130, 90, 1)
    pointer('pointerUp', 130, 90)
    expect(useEditor.getState().viewport).toEqual({ zoom: 1, panX: 30, panY: -10 })
    expect(useEditor.getState().history?.past).toEqual([])
    expect(walls()).toEqual([])
  })

  it('fits the view to a newly opened project, also when neither has a scan', () => {
    const size = { width: 800, height: 600 }
    reportCanvasSize(size)
    render(<Editor {...storage} />)
    const next = { ...makeProject({ walls: [makeWall('w1', [50000, 0], [60000, 0])] }), id: 'next' }
    act(() => useEditor.getState().openProject(next, {}))
    expect(useEditor.getState().viewport).toEqual(fitBounds(projectBounds(next), size))
  })

  describe('Rotate 90°', () => {
    const size = { width: 800, height: 600 }
    const wide = () =>
      makeProject({
        walls: [makeWall('w1', [0, 0], [20000, 0]), makeWall('w2', [20000, 0], [20000, 2000])],
      })

    it('refits the view to the turned drawing and undoes in one step', () => {
      const original = wide()
      useEditor.getState().openProject(original, {})
      reportCanvasSize(size)
      render(<Editor {...storage} />)
      act(() => useEditor.getState().setViewport({ zoom: 0.5, panX: 10, panY: 20 }))

      fireEvent.click(screen.getByRole('button', { name: 'Rotate 90°' }))
      const rotated = useEditor.getState().history?.present
      if (!rotated) throw new Error('no project')
      expect(rotated.base.walls[0].a).not.toEqual(original.base.walls[0].a)
      expect(useEditor.getState().viewport).toEqual(fitBounds(projectBounds(rotated), size))

      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
      expect(useEditor.getState().history?.present.base).toEqual(original.base)
      expect(useEditor.getState().history?.past).toHaveLength(0)
    })

    it('refits also when the drawing has a scan', () => {
      const scanned = setBackdrop(wide(), {
        imageId: 'img1',
        widthPx: 2000,
        heightPx: 1000,
        source: { kind: 'image' },
      })
      useEditor.getState().openProject(scanned, {})
      reportCanvasSize(size)
      render(<Editor {...storage} />)
      act(() => useEditor.getState().setViewport({ zoom: 0.5, panX: 10, panY: 20 }))

      fireEvent.click(screen.getByRole('button', { name: 'Rotate 90°' }))
      const rotated = useEditor.getState().history?.present
      if (!rotated) throw new Error('no project')
      expect(rotated.backdrop?.rotationDeg).toBe(90)
      expect(useEditor.getState().viewport).toEqual(fitBounds(projectBounds(rotated), size))
    })
  })

  it('creates a plan from the "+" button and switches to its tab', async () => {
    render(<Editor {...storage} />)
    await userEvent.click(screen.getByRole('button', { name: 'New plan' }))
    const dialog = screen.getByRole('dialog', { name: 'New plan' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Plan A')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create plan' }))

    expect(screen.queryByRole('dialog')).toBe(null)
    const created = useEditor.getState().history?.present.variants[1]
    expect(created?.name).toBe('Plan A')
    expect(useEditor.getState().layer).toEqual(variantLayer(created?.id ?? ''))
    expect(screen.getByRole('tab', { name: 'Plan A' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Room' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Set scale' })).toBe(null)
  })

  it('draws new walls into the open plan and leaves the structure unchanged', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Current' }))
    expect(useEditor.getState().layer).toEqual(variantLayer(PLAN_ID))
    fireEvent.click(screen.getByRole('button', { name: 'Wall' }))
    clickCanvas(100, 100)
    clickCanvas(3100, 100)
    const present = useEditor.getState().history?.present
    expect(present?.base.walls).toEqual([])
    expect(present?.variants[0].walls).toHaveLength(1)
    expect(screen.getAllByTestId('wall')).toHaveLength(1)

    fireEvent.click(screen.getByRole('tab', { name: 'Structure' }))
    expect(screen.queryAllByTestId('wall')).toEqual([])
    expect(useEditor.getState().tool).toBe('wall')
  })

  describe('switching tabs cancels the half-finished action', () => {
    it('clears a wall chain from the screen, and the next click starts a new one', () => {
      const { container } = render(<Editor {...storage} />)
      fireEvent.click(screen.getByRole('button', { name: 'Wall' }))
      clickCanvas(100, 100)
      pointer('pointerMove', 3100, 100)
      expect(container.querySelector('.overlay-wall')).not.toBe(null)
      expect(screen.getByRole('status')).toHaveTextContent('Click to place the next point')

      act(() => useEditor.getState().setLayer(variantLayer(PLAN_ID)))
      expect(container.querySelector('.overlay-wall')).toBe(null)
      expect(container.querySelector('.overlay-label')).toBe(null)
      expect(screen.getByRole('status')).toHaveTextContent(
        'Click to start a wall. Hold Alt to turn off snapping.',
      )

      clickCanvas(500, 2000)
      clickCanvas(3500, 2000)
      const plan = useEditor.getState().history?.present.variants[0]
      expect(plan?.walls).toHaveLength(1)
      expect(plan?.walls[0]).toMatchObject({ a: { x: 500, y: 2000 }, b: { x: 3500, y: 2000 } })
    })

    it('clears a room outline from the screen', () => {
      useEditor
        .getState()
        .apply((p) => addVariant(p, { id: 'plan-b', name: 'Plan B' }, sequentialIds('c')))
      useEditor.getState().setLayer(variantLayer(PLAN_ID))
      const { container } = render(<Editor {...storage} />)
      fireEvent.click(screen.getByRole('button', { name: 'Room' }))
      clickCanvas(100, 100) // no walls: the outline starts here
      clickCanvas(3100, 100)
      pointer('pointerMove', 3100, 2100)
      act(() => useEditor.getState().showMessage(null)) // "not enclosed" would hide the hint
      expect(container.querySelector('.overlay-room')).not.toBe(null)
      expect(screen.getByRole('status')).toHaveTextContent("Click the room's corners.")

      fireEvent.click(screen.getByRole('tab', { name: 'Plan B' }))
      expect(useEditor.getState().tool).toBe('room')
      expect(container.querySelector('.overlay-room')).toBe(null)
      expect(screen.getByRole('status')).toHaveTextContent(
        'Click inside a space enclosed by walls to make it a room.',
      )
    })
  })
})

describe('Editor furnishing', () => {
  const furniture = () => useEditor.getState().history?.present.variants[0].furniture ?? []

  it('places the armed library item with a click on the plan', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Current' }))
    fireEvent.click(screen.getByRole('button', { name: 'Furniture' }))
    fireEvent.click(screen.getByRole('button', { name: /^Sofa/ }))
    clickCanvas(3000, 3000)
    expect(furniture()).toMatchObject([
      {
        catalogId: 'sofa',
        position: { x: 3000, y: 3000 },
        rotationDeg: 0,
        width: 2000,
        depth: 900,
      },
    ])
    expect(screen.getAllByTestId('furniture')).toHaveLength(1)
    expect(screen.getByText('1 furniture item selected')).toBeInTheDocument()
  })

  it('places an item dropped from the library and selects it', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Current' }))
    fireEvent(screen.getByTestId('plan-canvas'), dragEvent('drop', 'chair', 500, 400))
    expect(furniture()).toMatchObject([{ catalogId: 'chair', position: { x: 500, y: 400 } }])
    expect(useEditor.getState().selection).toEqual([furniture()[0].id])
  })

  it('takes no drops in the Structure tab', () => {
    render(<Editor {...storage} />)
    fireEvent(screen.getByTestId('plan-canvas'), dragEvent('drop', 'chair', 500, 400))
    expect(furniture()).toEqual([])
  })
})

describe('Editor comparing plans', () => {
  beforeEach(() => {
    useEditor
      .getState()
      .apply((p) => addVariant(p, { id: 'plan-b', name: 'Plan B' }, sequentialIds('c')))
  })

  it('shows two plans side by side without tools, and Esc ends it', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    expect(screen.getAllByTestId('compare-column')).toHaveLength(2)
    expect(screen.getAllByTestId('plan-canvas')).toHaveLength(2)
    expect(screen.getByLabelText('Left plan')).toHaveValue(PLAN_ID)
    expect(screen.getByLabelText('Right plan')).toHaveValue('plan-b')
    expect(screen.queryByRole('button', { name: 'Wall' })).toBe(null)
    expect(screen.queryByRole('complementary', { name: 'Properties' })).toBe(null)
    expect(screen.getByRole('status')).toHaveTextContent('Comparing two plans.')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(useEditor.getState().compare).toBe(null)
    expect(screen.getAllByTestId('plan-canvas')).toHaveLength(1)
  })

  it('ends with Esc while a plan picker has focus, but not in a text field', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    fireEvent.keyDown(screen.getByLabelText('Project name'), { key: 'Escape' })
    expect(useEditor.getState().compare).not.toBe(null)
    fireEvent.keyDown(screen.getByLabelText('Right plan'), { key: 'Escape' })
    expect(useEditor.getState().compare).toBe(null)
  })

  it('draws each plan in its own column with its own legend', () => {
    act(() => {
      useEditor.getState().update((p) =>
        withPlan(p, {
          rooms: [
            makeRoom(
              'r1',
              [
                [0, 0],
                [4000, 0],
                [4000, 3000],
                [0, 3000],
              ],
              { unitId: 'u1' },
            ),
          ],
          units: [{ id: 'u1', name: 'Apartment A', color: '#2563eb' }],
        }),
      )
    })
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    const [left, right] = screen.getAllByTestId('compare-column')
    expect(within(left).getAllByTestId('room')).toHaveLength(1)
    expect(within(right).queryAllByTestId('room')).toHaveLength(0)
    const legend = within(left).getByRole('list', { name: 'Apartments in Current' })
    expect(legend).toHaveTextContent('Apartment A')
    expect(legend).toHaveTextContent('12.0 m²')
    expect(within(right).getByText('No apartments yet.')).toBeInTheDocument()
  })

  it('switches a column to another plan', () => {
    useEditor
      .getState()
      .apply((p) => addVariant(p, { id: 'plan-c', name: 'Plan C' }, sequentialIds('d')))
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    fireEvent.change(screen.getByLabelText('Right plan'), { target: { value: 'plan-c' } })
    expect(useEditor.getState().compare).toEqual({ left: PLAN_ID, right: 'plan-c' })
  })

  it('ends the comparison when a tab is clicked, and opens that tab', () => {
    render(<Editor {...storage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Plan B' }))
    expect(useEditor.getState().compare).toBe(null)
    expect(useEditor.getState().layer).toEqual(variantLayer('plan-b'))
  })

  it('fits the view again when the comparison opens', () => {
    const size = { width: 800, height: 600 }
    reportCanvasSize(size)
    render(<Editor {...storage} />)
    act(() => useEditor.getState().setViewport({ zoom: 0.5, panX: 10, panY: 20 }))
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    const present = useEditor.getState().history?.present
    if (!present) throw new Error('no project')
    expect(useEditor.getState().viewport).toEqual(fitBounds(projectBounds(present), size))
  })
  it('hides demolished walls in the plan and in the comparison, without changing the plan', () => {
    act(() =>
      useEditor
        .getState()
        .update((p) =>
          withPlan(
            { ...p, base: { ...p.base, walls: [makeWall('w1', [0, 100], [4000, 100])] } },
            { demolishedBaseWallIds: ['w1'] },
          ),
        ),
    )
    useEditor.getState().setLayer(variantLayer(PLAN_ID))
    render(<Editor {...storage} />)
    expect(screen.getAllByTestId('demolished-wall')).toHaveLength(1)
    const before = useEditor.getState().history?.present
    fireEvent.click(screen.getByLabelText('Show demolished walls'))
    expect(screen.queryAllByTestId('demolished-wall')).toHaveLength(0)
    expect(useEditor.getState().history?.present).toBe(before)
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    expect(screen.queryAllByTestId('demolished-wall')).toHaveLength(0)
  })
})

it('shows the export dialog from the Export button', () => {
  render(<Editor {...storage} />)
  fireEvent.click(screen.getByRole('button', { name: 'Export' }))
  expect(screen.getByRole('dialog', { name: 'Export plan' })).toBeInTheDocument()
})

it('hides the walls, and still places a door on a hidden wall', () => {
  act(() =>
    useEditor.getState().update((p) => ({
      ...p,
      base: { ...p.base, walls: [makeWall('w1', [0, 100], [4000, 100])] },
    })),
  )
  render(<Editor {...storage} />)
  expect(screen.getAllByTestId('wall')).toHaveLength(1)
  fireEvent.click(screen.getByLabelText('Show walls'))
  expect(screen.queryAllByTestId('wall')).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Door' }))
  clickCanvas(2000, 100)
  expect(useEditor.getState().history?.present.base.openings).toHaveLength(1)
  expect(screen.getAllByTestId('opening')).toHaveLength(1)
})
