import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { roomArea } from '../model/areas'
import { updateFurniture } from '../model/furniture'
import { sequentialIds } from '../model/ids'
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
import type { Variant } from '../model/types'
import { UNIT_COLORS } from '../model/units'
import { addVariant } from '../model/variants'
import { resetEditor, useEditor } from '../store/editorStore'
import { PropertiesPanel } from './PropertiesPanel'

const present = () => {
  const p = useEditor.getState().history?.present
  if (!p) throw new Error('no project')
  return p
}

describe('PropertiesPanel in the Structure tab', () => {
  beforeEach(() => {
    resetEditor()
    useEditor.getState().openProject(
      makeProject({
        walls: [
          makeWall('w1', [0, 0], [4000, 0], { height: 2600 }),
          makeWall('w2', [0, 0], [0, 3000], { height: 2400 }),
        ],
        openings: [makeOpening('o1', 'w1', { offset: 1000 })],
      }),
      {},
    )
  })

  it('edits the height of several walls at once', async () => {
    useEditor.getState().setSelection(['w1', 'w2'])
    render(<PropertiesPanel />)
    expect(screen.getByText('2 walls selected')).toBeInTheDocument()
    const height = screen.getByLabelText('Height (mm)')
    expect(height).toHaveValue('')
    expect(height).toHaveAttribute('placeholder', 'Mixed')
    await userEvent.type(height, '2800{Enter}')
    expect(present().base.walls.map((w) => w.height)).toEqual([2800, 2800])
  })

  it('shows the length of a single wall', () => {
    useEditor.getState().setSelection(['w1'])
    render(<PropertiesPanel />)
    expect(screen.getByLabelText('Length')).toHaveTextContent('4,000 mm')
  })

  it('rejects values that are not positive whole numbers', async () => {
    useEditor.getState().setSelection(['w1'])
    render(<PropertiesPanel />)
    const thickness = screen.getByLabelText('Thickness (mm)')
    await userEvent.clear(thickness)
    await userEvent.type(thickness, '-5{Enter}')
    expect(present().base.walls[0].thickness).toBe(100)
    expect(useEditor.getState().message).toEqual({ key: 'errors.invalidValue', tone: 'error' })
  })

  it('sets the default wall height and applies it to every wall', async () => {
    render(<PropertiesPanel />)
    const field = screen.getByLabelText('Default wall height (mm)')
    await userEvent.clear(field)
    await userEvent.type(field, '2700{Enter}')
    expect(present().defaultWallHeight).toBe(2700)
    await userEvent.click(screen.getByRole('button', { name: 'Apply to all walls' }))
    expect(present().base.walls.map((w) => w.height)).toEqual([2700, 2700])
  })

  it('edits openings and flips doors', async () => {
    useEditor.getState().setSelection(['o1'])
    render(<PropertiesPanel />)
    expect(screen.getByText('1 opening selected')).toBeInTheDocument()
    const width = screen.getByLabelText('Width (mm)')
    await userEvent.clear(width)
    await userEvent.type(width, '1000{Enter}')
    expect(present().base.openings[0].width).toBe(1000)
    await userEvent.click(screen.getByRole('button', { name: 'Flip hinge side' }))
    expect(present().base.openings[0].hinge).toBe('b')
  })

  it('deletes the selection', async () => {
    useEditor.getState().setSelection(['w2'])
    render(<PropertiesPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(present().base.walls.map((w) => w.id)).toEqual(['w1'])
    expect(useEditor.getState().selection).toEqual([])
  })

  it('sets the default door and window widths under the wall height', async () => {
    render(<PropertiesPanel />)
    const height = screen.getByLabelText('Default wall height (mm)')
    const door = screen.getByLabelText('Default door width (mm)')
    const windowField = screen.getByLabelText('Default window width (mm)')
    // The widths follow the wall height in the panel.
    expect(height.compareDocumentPosition(door) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(
      door.compareDocumentPosition(windowField) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(door).toHaveValue('900')
    await userEvent.clear(door)
    await userEvent.type(door, '800{Enter}')
    expect(present().defaultDoorWidth).toBe(800)
    expect(windowField).toHaveValue('1200')
    await userEvent.clear(windowField)
    await userEvent.type(windowField, '1500{Enter}')
    expect(present().defaultWindowWidth).toBe(1500)
  })
})

/** The first plan ("Current") of the open project. */
const plan = () => present().variants[0]

const room = (id: string) => {
  const found = plan().rooms.find((r) => r.id === id)
  if (!found) throw new Error(`no room ${id}`)
  return found
}

const unit = (id: string) => {
  const found = plan().units.find((u) => u.id === id)
  if (!found) throw new Error(`no apartment ${id}`)
  return found
}

/** A 4 m × 3 m rectangle whose left edge is at x. */
const box = (x: number): [number, number][] => [
  [x, 0],
  [x + 4000, 0],
  [x + 4000, 3000],
  [x, 3000],
]

/**
 * Opens a project whose structure is a 4 m × 3 m box of 100 mm walls with a door (d1), and opens
 * its plan "Current": room r1 (on the box, in Apartment A) and room r2 (beside the box, in no
 * apartment), 12 m² each. `patch` replaces fields of the plan.
 */
function openPlan(patch: Partial<Variant> = {}) {
  resetEditor()
  const project = withPlan(
    makeProject({
      walls: [
        makeWall('w1', [0, 0], [4000, 0]),
        makeWall('w2', [4000, 0], [4000, 3000]),
        makeWall('w3', [4000, 3000], [0, 3000]),
        makeWall('w4', [0, 3000], [0, 0]),
      ],
      openings: [makeOpening('d1', 'w1', { offset: 1000 })],
    }),
    {
      rooms: [
        makeRoom('r1', box(0), { name: 'Kitchen', unitId: 'u1' }),
        makeRoom('r2', box(4000), { name: 'Bedroom' }),
      ],
      units: [{ id: 'u1', name: 'Apartment A', color: UNIT_COLORS[0] }],
      ...patch,
    },
  )
  useEditor.getState().openProject(project, {})
  useEditor.getState().setLayer(variantLayer(PLAN_ID))
}

describe('PropertiesPanel in a plan tab', () => {
  it('shows the plan and its apartments with areas when nothing is selected', () => {
    openPlan()
    render(<PropertiesPanel />)
    expect(screen.getByLabelText('Plan name')).toHaveValue('Current')
    expect(screen.queryByLabelText('Default wall height (mm)')).toBe(null)

    const rows = within(screen.getByRole('list', { name: 'Apartments' })).getAllByRole('listitem')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent(/^Apartment A\s*12\.0\sm²\s*1 room$/)
    expect(screen.getByText('Total').parentElement).toHaveTextContent(/^Total\s*24\.0\sm²$/)
    expect(screen.getByText('Not in an apartment').parentElement).toHaveTextContent(
      /^Not in an apartment\s*12\.0\sm²$/,
    )
  })

  it('says when the plan has no apartments yet', () => {
    openPlan({ rooms: [], units: [] })
    render(<PropertiesPanel />)
    expect(screen.getByText('No apartments yet.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Apartments' })).toBe(null)
    expect(screen.getByText('Total').parentElement).toHaveTextContent(/0\.0\sm²/)
  })

  it('renames the plan and ignores an empty name', async () => {
    openPlan()
    render(<PropertiesPanel />)
    const field = screen.getByLabelText('Plan name')
    await userEvent.clear(field)
    await userEvent.type(field, '{Enter}')
    expect(plan().name).toBe('Current')
    expect(useEditor.getState().message).toBe(null)

    await userEvent.clear(screen.getByLabelText('Plan name'))
    await userEvent.type(screen.getByLabelText('Plan name'), 'Option 1{Enter}')
    expect(plan().name).toBe('Option 1')
  })

  it('deletes the plan and returns to the Structure tab', async () => {
    openPlan()
    useEditor
      .getState()
      .apply((p) => addVariant(p, { id: 'plan-b', name: 'Plan B' }, sequentialIds('c')))
    useEditor.getState().setLayer(variantLayer('plan-b'))
    render(<PropertiesPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Delete plan' }))
    expect(present().variants.map((v) => v.name)).toEqual(['Current'])
    expect(useEditor.getState().layer).toEqual(BASE_LAYER)
  })

  it('refuses to delete the last plan', async () => {
    openPlan()
    render(<PropertiesPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Delete plan' }))
    expect(present().variants).toHaveLength(1)
    expect(useEditor.getState().message).toEqual({ key: 'errors.lastVariant', tone: 'error' })
    expect(useEditor.getState().layer).toEqual(variantLayer(PLAN_ID))
  })

  it('makes a listed apartment active and selects it', async () => {
    openPlan()
    render(<PropertiesPanel />)
    await userEvent.click(screen.getByRole('button', { name: /Apartment A/ }))
    expect(useEditor.getState().activeUnitId).toBe('u1')
    expect(useEditor.getState().selection).toEqual(['u1'])
    expect(screen.getByLabelText('Apartment name')).toHaveValue('Apartment A')
  })

  it('adds an apartment with the next free letter and makes it active', async () => {
    openPlan()
    render(<PropertiesPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Add apartment' }))
    const units = plan().units
    expect(units.map((u) => u.name)).toEqual(['Apartment A', 'Apartment B'])
    expect(useEditor.getState().activeUnitId).toBe(units[1].id)
    expect(useEditor.getState().selection).toEqual([])
    expect(screen.getByRole('button', { name: /Apartment B/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('edits a single room: name with suggestions, area, and apartment', async () => {
    openPlan()
    useEditor.getState().setSelection(['r1'])
    render(<PropertiesPanel />)
    expect(screen.getByText('1 room selected')).toBeInTheDocument()
    expect(screen.getByLabelText('Area')).toHaveTextContent(/^12\.0\sm²$/)

    const name = screen.getByLabelText('Room name')
    expect(name).toHaveValue('Kitchen')
    const suggestions = Array.from(document.querySelectorAll('datalist option'), (option) =>
      option.getAttribute('value'),
    )
    expect(suggestions).toHaveLength(10)
    expect(suggestions).toContain('Living room')
    await userEvent.clear(name)
    await userEvent.type(name, 'Sauna{Enter}')
    expect(room('r1').name).toBe('Sauna')

    const apartment = screen.getByLabelText('Apartment')
    expect(apartment).toHaveValue('u1')
    await userEvent.selectOptions(apartment, 'None')
    expect(room('r1').unitId).toBeUndefined()
  })

  it('refits a room to the surrounding walls', async () => {
    openPlan({
      rooms: [
        makeRoom(
          'r1',
          [
            [500, 500],
            [3000, 500],
            [3000, 2000],
            [500, 2000],
          ],
          { name: 'Kitchen' },
        ),
      ],
    })
    useEditor.getState().setSelection(['r1'])
    render(<PropertiesPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Refit to walls' }))
    // The walls are 100 mm thick on 4000 × 3000 centre lines: 3900 × 2900 mm inside.
    expect(roomArea(room('r1'))).toBe(3900 * 2900)
  })

  it('refits an L-shaped room whose centroid lies in the neighbouring room', async () => {
    // A 4 m square split by inner walls into an L (top and left) and a square room (bottom right).
    resetEditor()
    const project = withPlan(
      makeProject({
        walls: [
          makeWall('w1', [0, 0], [4000, 0]),
          makeWall('w2', [4000, 0], [4000, 4000]),
          makeWall('w3', [4000, 4000], [0, 4000]),
          makeWall('w4', [0, 4000], [0, 0]),
          makeWall('w5', [1000, 4000], [1000, 1000]),
          makeWall('w6', [1000, 1000], [4000, 1000]),
        ],
      }),
      {
        rooms: [
          // Drawn on the centre lines: 7 m², centroid (1357, 1357), which is in r2's space.
          makeRoom('r1', [
            [0, 0],
            [4000, 0],
            [4000, 1000],
            [1000, 1000],
            [1000, 4000],
            [0, 4000],
          ]),
          makeRoom('r2', [
            [1050, 1050],
            [3950, 1050],
            [3950, 3950],
            [1050, 3950],
          ]),
        ],
      },
    )
    useEditor.getState().openProject(project, {})
    useEditor.getState().setLayer(variantLayer(PLAN_ID))
    useEditor.getState().setSelection(['r1'])
    render(<PropertiesPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Refit to walls' }))
    // Inner faces of the 100 mm walls: 3900 × 900 across the top plus 900 × 3000 down the left.
    expect(room('r1').polygon).toHaveLength(6)
    expect(roomArea(room('r1'))).toBe(3900 * 900 + 900 * 3000)
  })

  it('explains when a room cannot be refitted', async () => {
    openPlan()
    useEditor.getState().setSelection(['r2'])
    render(<PropertiesPanel />)
    const before = room('r2').polygon
    await userEvent.click(screen.getByRole('button', { name: 'Refit to walls' }))
    expect(useEditor.getState().message).toEqual({
      key: 'messages.refitNotEnclosed',
      tone: 'warning',
    })
    expect(room('r2').polygon).toEqual(before)
  })

  it('assigns several rooms to an apartment at once and deletes them', async () => {
    openPlan()
    useEditor.getState().setSelection(['r1', 'r2'])
    render(<PropertiesPanel />)
    expect(screen.getByText('2 rooms selected')).toBeInTheDocument()
    expect(screen.queryByLabelText('Room name')).toBe(null)
    const apartment = screen.getByLabelText('Apartment')
    expect(apartment).toHaveDisplayValue('Mixed')
    await userEvent.selectOptions(apartment, 'Apartment A')
    expect(plan().rooms.map((r) => r.unitId)).toEqual(['u1', 'u1'])

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(plan().rooms).toEqual([])
    expect(useEditor.getState().selection).toEqual([])
  })

  it('edits an apartment: name, colour, and entrance', async () => {
    openPlan({
      units: [{ id: 'u1', name: 'Apartment A', color: UNIT_COLORS[0], entranceOpeningIds: ['d1'] }],
    })
    useEditor.getState().setSelection(['u1'])
    render(<PropertiesPanel />)
    expect(screen.getByLabelText('Area')).toHaveTextContent(/^12\.0\sm²$/)

    const name = screen.getByLabelText('Apartment name')
    await userEvent.clear(name)
    await userEvent.type(name, 'Studio{Enter}')
    expect(unit('u1').name).toBe('Studio')

    expect(screen.getAllByRole('radio')).toHaveLength(UNIT_COLORS.length)
    expect(screen.getByRole('radio', { name: 'Colour 1' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Colour 3' }))
    expect(unit('u1').color).toBe(UNIT_COLORS[2])
    expect(screen.getByRole('radio', { name: 'Colour 3' })).toBeChecked()

    expect(screen.getByText('1 door is an entrance.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear entrances' }))
    expect(unit('u1').entranceOpeningIds).toBeUndefined()
    expect(
      screen.getByText('None yet. Use the Apartment tool and click doors.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear entrances' })).toBe(null)
  })

  it('shows an entrance on a demolished wall as not set, and keeps the stored id', () => {
    openPlan({
      units: [{ id: 'u1', name: 'Apartment A', color: UNIT_COLORS[0], entranceOpeningIds: ['d1'] }],
      demolishedBaseWallIds: ['w1'],
    })
    useEditor.getState().setSelection(['u1'])
    render(<PropertiesPanel />)
    expect(
      screen.getByText('None yet. Use the Apartment tool and click doors.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear entrances' })).toBe(null)
    expect(unit('u1').entranceOpeningIds).toEqual(['d1'])
  })

  it('counts the entrances that stand in the plan', () => {
    openPlan({
      // The plan's own door d2 on the bottom wall; d9 does not exist, so it does not count.
      openings: [makeOpening('d2', 'w3', { offset: 1000 })],
      units: [
        {
          id: 'u1',
          name: 'Apartment A',
          color: UNIT_COLORS[0],
          entranceOpeningIds: ['d1', 'd2', 'd9'],
        },
      ],
    })
    useEditor.getState().setSelection(['u1'])
    render(<PropertiesPanel />)
    expect(screen.getByText('2 doors are entrances.')).toBeInTheDocument()
  })

  it('starts assigning rooms with the Apartment tool, and deletes the apartment', async () => {
    openPlan()
    useEditor.getState().setSelection(['u1'])
    render(<PropertiesPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Assign rooms' }))
    expect(useEditor.getState().activeUnitId).toBe('u1')
    expect(useEditor.getState().tool).toBe('apartment')

    await userEvent.click(screen.getByRole('button', { name: 'Delete apartment' }))
    expect(plan().units).toEqual([])
    expect(room('r1').unitId).toBeUndefined()
    expect(useEditor.getState().selection).toEqual([])
    expect(useEditor.getState().activeUnitId).toBe(null)
  })

  it("edits the plan's own openings and walls", async () => {
    openPlan({
      walls: [makeWall('n1', [0, 1500], [4000, 1500])],
      openings: [makeOpening('n2', 'n1', { offset: 500 })],
    })
    useEditor.getState().setSelection(['n2'])
    render(<PropertiesPanel />)
    expect(screen.getByText('1 opening selected')).toBeInTheDocument()
    const width = screen.getByLabelText('Width (mm)')
    await userEvent.clear(width)
    await userEvent.type(width, '1000{Enter}')
    expect(plan().openings[0].width).toBe(1000)

    act(() => useEditor.getState().setSelection(['n1']))
    expect(screen.getByText('1 wall selected')).toBeInTheDocument()
    const height = screen.getByLabelText('Height (mm)')
    await userEvent.clear(height)
    await userEvent.type(height, '2800{Enter}')
    expect(plan().walls[0].height).toBe(2800)
  })
})

describe('PropertiesPanel with furniture', () => {
  beforeEach(() => {
    resetEditor()
    useEditor.getState().openProject(
      withPlan(makeProject(), {
        furniture: [
          makeFurniture('f1', [1000, 1000]),
          makeFurniture('f2', [3000, 1000], { catalogId: 'chair', width: 450, depth: 500 }),
        ],
      }),
      {},
    )
    useEditor.getState().setLayer(variantLayer(PLAN_ID))
  })

  const furniture = () => present().variants[0].furniture

  it('shows the library with the Furniture tool, and arms an item with a click', async () => {
    useEditor.getState().setTool('furniture')
    render(<PropertiesPanel />)
    expect(screen.getByRole('heading', { name: 'Furniture library' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Bathroom and sauna' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Apartments' })).toBe(null)
    const bed = screen.getByRole('button', { name: /^Double bed/ })
    expect(bed).toHaveAccessibleName('Double bed 1,600 × 2,000 mm')
    expect(bed).toHaveAttribute('aria-pressed', 'false')
    expect(bed).toHaveAttribute('draggable', 'true')
    await userEvent.click(bed)
    expect(useEditor.getState().armedFurniture).toBe('doubleBed')
    expect(bed).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(bed)
    expect(useEditor.getState().armedFurniture).toBe(null)
  })

  it('shows the library and the placed item together with the Furniture tool', () => {
    useEditor.getState().setTool('furniture')
    useEditor.getState().setSelection(['f1'])
    render(<PropertiesPanel />)
    expect(screen.getByRole('heading', { name: 'Furniture library' })).toBeInTheDocument()
    expect(screen.getByText('1 furniture item selected')).toBeInTheDocument()
  })

  it("edits the selected item's label, size, and rotation", async () => {
    useEditor.getState().setSelection(['f1'])
    render(<PropertiesPanel />)
    expect(screen.getByText('1 furniture item selected')).toBeInTheDocument()
    expect(screen.getByLabelText('Type')).toHaveTextContent('Single bed')
    await userEvent.type(screen.getByLabelText('Label'), 'Guest bed{Enter}')
    expect(furniture()[0].label).toBe('Guest bed')
    const width = screen.getByLabelText('Width (mm)')
    await userEvent.clear(width)
    await userEvent.type(width, '1200{Enter}')
    expect(furniture()[0].width).toBe(1200)
    const rotation = screen.getByLabelText('Rotation (°)')
    await userEvent.clear(rotation)
    await userEvent.type(rotation, '45{Enter}')
    expect(furniture()[0].rotationDeg).toBe(45)
    await userEvent.click(screen.getByRole('button', { name: 'Turn 90°' }))
    expect(furniture()[0].rotationDeg).toBe(135)
  })

  it('removes the label when the field is cleared', async () => {
    useEditor.getState().apply((p) => updateFurniture(p, PLAN_ID, ['f1'], { label: 'Old' }))
    useEditor.getState().setSelection(['f1'])
    render(<PropertiesPanel />)
    await userEvent.clear(screen.getByLabelText('Label'))
    await userEvent.tab()
    expect('label' in furniture()[0]).toBe(false)
  })

  it('shows differing values as mixed for several items, and deletes them', async () => {
    useEditor.getState().setSelection(['f1', 'f2'])
    render(<PropertiesPanel />)
    expect(screen.getByText('2 furniture items selected')).toBeInTheDocument()
    expect(screen.getByLabelText('Width (mm)')).toHaveAttribute('placeholder', 'Mixed')
    expect(screen.queryByLabelText('Label')).toBe(null)
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(furniture()).toEqual([])
    expect(useEditor.getState().selection).toEqual([])
  })
})
