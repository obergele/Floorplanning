import { describe, expect, it } from 'vitest'
import { updateFurniture } from '../model/furniture'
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
import type { Project } from '../model/types'
import { createSelectTool } from './selectTool'
import { createTestContext, type TestContextOptions, type TestToolState } from './testing'
import type { Tool, ToolContext, ToolPointer } from './types'

const at = (x: number, y: number, mods: Partial<ToolPointer> = {}): ToolPointer => ({
  point: { x, y },
  shiftKey: false,
  altKey: false,
  ...mods,
})

const click = (tool: Tool, ctx: ToolContext, p: ToolPointer) => {
  tool.pointerDown(p, ctx)
  tool.pointerUp(p, ctx)
}

const baseProject = () =>
  makeProject({
    walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])],
    openings: [makeOpening('o1', 'w1', { offset: 1000 })], // spans 1000–1900
  })

function setup() {
  return { ...createTestContext(baseProject()), tool: createSelectTool() }
}

describe('select tool', () => {
  it('selects a wall by clicking it', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, at(3000, 10))
    expect(state.selection).toEqual(['w1'])
  })

  it('prefers an opening over the wall it sits in', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, at(1450, 0))
    expect(state.selection).toEqual(['o1'])
  })

  it('adds and removes items with shift-click', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, at(3000, 10))
    click(tool, ctx, at(4000, 1500, { shiftKey: true }))
    expect(state.selection).toEqual(['w1', 'w2'])
    click(tool, ctx, at(3000, 10, { shiftKey: true }))
    expect(state.selection).toEqual(['w2'])
  })

  it('clears the selection when empty space is clicked', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, at(3000, 10))
    click(tool, ctx, at(2000, 2000))
    expect(state.selection).toEqual([])
  })

  it('box-selects walls that lie entirely inside, and openings whose centre does', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(-100, -100), ctx)
    tool.pointerMove(at(4100, 100), ctx)
    expect(tool.overlay(ctx)).toContainEqual({
      kind: 'box',
      from: { x: -100, y: -100 },
      to: { x: 4100, y: 100 },
    })
    tool.pointerUp(at(4100, 100), ctx)
    expect(state.selection).toEqual(['w1', 'o1'])
  })

  it('drags a selected wall end point, moving joined walls with it', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, at(3000, 10))
    expect(tool.overlay(ctx).filter((s) => s.kind === 'handle')).toHaveLength(2)
    tool.pointerDown(at(4003, 2), ctx)
    tool.pointerMove(at(4500, 300), ctx)
    expect(state.preview?.base.walls[0].b).toEqual({ x: 4500, y: 300 })
    expect(tool.hint(ctx)).toEqual({ key: 'hints.dragEndpoint' })
    tool.pointerUp(at(4500, 300), ctx)
    expect(state.project.base.walls[0].b).toEqual({ x: 4500, y: 300 })
    expect(state.project.base.walls[1].a).toEqual({ x: 4500, y: 300 })
    expect(state.preview).toBe(null)
  })

  it('slides an opening along its wall', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(1450, 0), ctx)
    tool.pointerMove(at(2450, 30), ctx)
    tool.pointerUp(at(2450, 30), ctx)
    expect(state.project.base.openings[0].offset).toBe(2000)
  })

  it('deletes the selection with the Delete key', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, at(3000, 10))
    expect(tool.keyDown({ key: 'Delete' }, ctx)).toBe(true)
    expect(state.project.base.walls.map((w) => w.id)).toEqual(['w2'])
    expect(state.project.base.openings).toEqual([])
    expect(state.selection).toEqual([])
  })

  it('leaves unhandled keys to the editor', () => {
    const { ctx, tool } = setup()
    expect(tool.keyDown({ key: 'Delete' }, ctx)).toBe(false)
    expect(tool.keyDown({ key: 'x' }, ctx)).toBe(false)
  })
})

/**
 * The base above, plus a plan with its own walls n1 (continuing w1 to the right) and n2 (free-standing
 * inside the room), door o2 on n1, and room r1.
 */
function planSetup() {
  const project = withPlan(baseProject(), {
    walls: [makeWall('n1', [4000, 0], [7000, 0]), makeWall('n2', [2000, 800], [2000, 1800])],
    openings: [makeOpening('o2', 'n1', { offset: 1000 })], // spans x 5000–5900
    rooms: [
      makeRoom('r1', [
        [500, 500],
        [3000, 500],
        [3000, 2000],
        [500, 2000],
      ]),
    ],
  })
  return {
    ...createTestContext(project, { layer: variantLayer(PLAN_ID) }),
    tool: createSelectTool(),
  }
}

const plan = (project: Project) => project.variants[0]

describe('select tool in a plan', () => {
  it('leaves the locked base walls and openings alone', () => {
    const { ctx, state, tool } = planSetup()
    click(tool, ctx, at(3000, 10))
    expect(state.selection).toEqual([])
    click(tool, ctx, at(1450, 0))
    expect(state.selection).toEqual([])
  })

  it("selects the plan's own walls and openings", () => {
    const { ctx, state, tool } = planSetup()
    click(tool, ctx, at(6500, 10))
    expect(state.selection).toEqual(['n1'])
    click(tool, ctx, at(5450, 0))
    expect(state.selection).toEqual(['o2'])
  })

  it('selects a room by clicking inside it, with walls taking priority', () => {
    const { ctx, state, tool } = planSetup()
    click(tool, ctx, at(1000, 1000))
    expect(state.selection).toEqual(['r1'])
    click(tool, ctx, at(2000, 1000))
    expect(state.selection).toEqual(['n2'])
    click(tool, ctx, at(1000, 1000, { shiftKey: true }))
    expect(state.selection).toEqual(['n2', 'r1'])
    click(tool, ctx, at(1000, 1000, { shiftKey: true }))
    expect(state.selection).toEqual(['n2'])
  })

  it('box-selects own walls, own openings, and rooms whose corners are all inside', () => {
    const { ctx, state, tool } = planSetup()
    tool.pointerDown(at(-100, -100), ctx)
    tool.pointerMove(at(7100, 2100), ctx)
    tool.pointerUp(at(7100, 2100), ctx)
    expect(state.selection).toEqual(['n1', 'n2', 'o2', 'r1'])
  })

  it('starts a box drag inside a room without selecting the room', () => {
    const { ctx, state, tool } = planSetup()
    tool.pointerDown(at(1800, 600), ctx)
    tool.pointerMove(at(2200, 2100), ctx)
    expect(tool.overlay(ctx)).toContainEqual({
      kind: 'box',
      from: { x: 1800, y: 600 },
      to: { x: 2200, y: 2100 },
    })
    tool.pointerUp(at(2200, 2100), ctx)
    expect(state.selection).toEqual(['n2'])
  })

  it('drags an own wall end point without moving the base walls that meet there', () => {
    const { ctx, state, tool } = planSetup()
    click(tool, ctx, at(6500, 10))
    expect(tool.overlay(ctx).filter((s) => s.kind === 'handle')).toHaveLength(2)
    tool.pointerDown(at(4003, 2), ctx)
    tool.pointerMove(at(4000, 500), ctx)
    expect(state.preview?.variants[0].walls[0].a).toEqual({ x: 4000, y: 500 })
    tool.pointerUp(at(4000, 500), ctx)
    expect(plan(state.project).walls[0].a).toEqual({ x: 4000, y: 500 })
    expect(state.project.base.walls[0].b).toEqual({ x: 4000, y: 0 })
    expect(state.project.base.walls[1].a).toEqual({ x: 4000, y: 0 })
  })

  it('slides an own opening along its wall', () => {
    const { ctx, state, tool } = planSetup()
    tool.pointerDown(at(5450, 0), ctx)
    tool.pointerMove(at(6450, 30), ctx)
    tool.pointerUp(at(6450, 30), ctx)
    expect(plan(state.project).openings[0].offset).toBe(2000)
  })

  it('drags a corner of the selected room, snapping to a wall face', () => {
    const { ctx, state, tool } = planSetup()
    click(tool, ctx, at(1000, 1000))
    expect(tool.overlay(ctx).filter((s) => s.kind === 'handle')).toHaveLength(4)
    tool.pointerDown(at(502, 498), ctx)
    tool.pointerMove(at(300, 47), ctx)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.dragCorner' })
    expect(state.preview?.variants[0].rooms[0].polygon[0]).toEqual({ x: 300, y: 50 })
    tool.pointerUp(at(300, 47), ctx)
    expect(plan(state.project).rooms[0].polygon[0]).toEqual({ x: 300, y: 50 })
    expect(state.preview).toBe(null)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.select' })
  })

  it('deletes a selected room with the Delete key', () => {
    const { ctx, state, tool } = planSetup()
    click(tool, ctx, at(1000, 1000))
    expect(tool.keyDown({ key: 'Delete' }, ctx)).toBe(true)
    expect(plan(state.project).rooms).toEqual([])
    expect(state.selection).toEqual([])
  })
})

/**
 * A plan with a base wall along y = 0 (lower face at y = 50), a single bed f1 centred at
 * (3000, 3000) covering x 2550–3450 and y 2000–4000, and a chair f2 at (5000, 3000). Zoom 1: the
 * hit tolerance is 6 mm, handles 9 mm, the snap 8 mm, and the turning handle sits 24 mm in front.
 */
function furnished() {
  const project = withPlan(makeProject({ walls: [makeWall('w1', [0, 0], [6000, 0])] }), {
    furniture: [
      makeFurniture('f1', [3000, 3000]),
      makeFurniture('f2', [5000, 3000], { catalogId: 'chair', width: 450, depth: 500 }),
    ],
  })
  return {
    ...createTestContext(project, { layer: variantLayer(PLAN_ID) }),
    tool: createSelectTool(),
  }
}

const item = (state: TestToolState, id: string) =>
  state.project.variants[0].furniture.find((f) => f.id === id)

const drag = (tool: Tool, ctx: ToolContext, from: ToolPointer, to: ToolPointer) => {
  tool.pointerDown(from, ctx)
  tool.pointerMove(to, ctx)
  tool.pointerUp(to, ctx)
}

describe('select tool with furniture', () => {
  it('selects an item with a click and moves it with a drag', () => {
    const { ctx, state, tool } = furnished()
    click(tool, ctx, at(3000, 3000))
    expect(state.selection).toEqual(['f1'])
    expect(tool.hint(ctx)).toEqual({ key: 'hints.furnitureSelected' })
    drag(tool, ctx, at(3000, 3000), at(3500, 3300))
    expect(item(state, 'f1')?.position).toEqual({ x: 3500, y: 3300 })
    expect(item(state, 'f1')?.rotationDeg).toBe(0)
  })

  it('puts a dragged item flush against a wall with its back to it; Alt places it freely', () => {
    const { ctx, state, tool } = furnished()
    ctx.apply((p) => updateFurniture(p, PLAN_ID, ['f1'], { rotationDeg: 90 }))
    click(tool, ctx, at(3000, 3000))
    drag(tool, ctx, at(3000, 3000), at(3000, 1055))
    expect(item(state, 'f1')).toMatchObject({ position: { x: 3000, y: 1050 }, rotationDeg: 0 })
    drag(tool, ctx, at(3000, 1050), at(3000, 1500, { altKey: true }))
    expect(item(state, 'f1')).toMatchObject({ position: { x: 3000, y: 1500 }, rotationDeg: 0 })
  })

  it('moves several selected items together, without snapping', () => {
    const { ctx, state, tool } = furnished()
    ctx.setSelection(['f1', 'f2'])
    drag(tool, ctx, at(5000, 3000), at(5100, 1000))
    expect(item(state, 'f1')).toMatchObject({ position: { x: 3100, y: 1000 }, rotationDeg: 0 })
    expect(item(state, 'f2')).toMatchObject({ position: { x: 5100, y: 1000 }, rotationDeg: 0 })
    expect(state.selection).toEqual(['f1', 'f2'])
  })

  it('selects just the clicked item when one of several is clicked without a drag', () => {
    const { ctx, state, tool } = furnished()
    ctx.setSelection(['f1', 'f2'])
    click(tool, ctx, at(5000, 3000))
    expect(state.selection).toEqual(['f2'])
  })

  it('leaves an item where it is when the pointer barely moves', () => {
    const { ctx, state, tool } = furnished()
    click(tool, ctx, at(3000, 3000))
    const before = state.project
    drag(tool, ctx, at(3000, 3000), at(3002, 3000))
    expect(state.project).toBe(before)
  })

  it('turns an item with its round handle in steps of 15°, freely with Alt', () => {
    const { ctx, state, tool } = furnished()
    click(tool, ctx, at(3000, 3000))
    // The turning handle is 24 mm in front of the front edge at y = 4000.
    drag(tool, ctx, at(3000, 4024), at(2826, 3985))
    expect(item(state, 'f1')?.rotationDeg).toBe(15)
    ctx.apply((p) => updateFurniture(p, PLAN_ID, ['f1'], { rotationDeg: 0 }))
    drag(tool, ctx, at(3000, 4024), at(2826, 3985, { altKey: true }))
    expect(item(state, 'f1')?.rotationDeg).toBeCloseTo(10, 0)
    ctx.apply((p) => updateFurniture(p, PLAN_ID, ['f1'], { rotationDeg: 0 }))
    drag(tool, ctx, at(3000, 4024), at(4000, 3000))
    expect(item(state, 'f1')?.rotationDeg).toBe(270)
  })

  it('resizes an item from a side handle, keeping the opposite side in place', () => {
    const { ctx, state, tool } = furnished()
    click(tool, ctx, at(3000, 3000))
    drag(tool, ctx, at(3450, 3000), at(3650, 3100))
    expect(item(state, 'f1')).toMatchObject({
      position: { x: 3100, y: 3000 },
      width: 1100,
      depth: 2000,
    })
    expect(tool.hint(ctx)).toEqual({ key: 'hints.furnitureSelected' })
  })

  it('leaves an item as it is after a click with a little jitter on a handle', () => {
    const { ctx, state, tool } = furnished()
    click(tool, ctx, at(3000, 3000))
    const before = state.project
    // The right side handle is at (3450, 3000), the turning handle at (3000, 4024).
    drag(tool, ctx, at(3451, 3000), at(3452, 3001))
    expect(state.project).toBe(before)
    drag(tool, ctx, at(3001, 4024), at(3002, 4025))
    expect(state.project).toBe(before)
    expect(state.preview).toBe(null)
    expect(state.selection).toEqual(['f1'])
  })

  it('resizes by the distance dragged, wherever on the handle the press lands', () => {
    const { ctx, state, tool } = furnished()
    click(tool, ctx, at(3000, 3000))
    drag(tool, ctx, at(3455, 3004), at(3655, 3104))
    expect(item(state, 'f1')).toMatchObject({
      position: { x: 3100, y: 3000 },
      width: 1100,
      depth: 2000,
    })
  })

  it('does not resize below 100 mm', () => {
    const { ctx, state, tool } = furnished()
    click(tool, ctx, at(3000, 3000))
    drag(tool, ctx, at(3000, 4000), at(3000, 1000))
    expect(item(state, 'f1')).toMatchObject({
      position: { x: 3000, y: 2050 },
      width: 900,
      depth: 100,
    })
  })

  it('turns the selected furniture 90° with R, and leaves R alone without furniture', () => {
    const { ctx, state, tool } = furnished()
    ctx.setSelection(['f1', 'f2'])
    expect(tool.keyDown({ key: 'r' }, ctx)).toBe(true)
    expect([item(state, 'f1')?.rotationDeg, item(state, 'f2')?.rotationDeg]).toEqual([90, 90])
    ctx.setSelection([])
    expect(tool.keyDown({ key: 'r' }, ctx)).toBe(false)
  })

  it('box-selects furniture whose corners all lie inside the box', () => {
    const { ctx, state, tool } = furnished()
    drag(tool, ctx, at(2000, 1500), at(4000, 4500))
    expect(state.selection).toEqual(['f1'])
  })

  it('adds or removes an item with Shift and a click', () => {
    const { ctx, state, tool } = furnished()
    click(tool, ctx, at(3000, 3000))
    click(tool, ctx, at(5000, 3000, { shiftKey: true }))
    expect(state.selection).toEqual(['f1', 'f2'])
    click(tool, ctx, at(3000, 3000, { shiftKey: true }))
    expect(state.selection).toEqual(['f2'])
  })

  it('shows side handles and a turning handle for one selected item', () => {
    const { ctx, tool } = furnished()
    ctx.setSelection(['f1'])
    expect(tool.overlay(ctx)).toEqual([
      { kind: 'handle', at: { x: 3000, y: 2000 } },
      { kind: 'handle', at: { x: 3450, y: 3000 } },
      { kind: 'handle', at: { x: 3000, y: 4000 } },
      { kind: 'handle', at: { x: 2550, y: 3000 } },
      { kind: 'rotateHandle', from: { x: 3000, y: 4000 }, at: { x: 3000, y: 4024 } },
    ])
    ctx.setSelection(['f1', 'f2'])
    expect(tool.overlay(ctx)).toEqual([])
  })

  it('deletes selected furniture with the Delete key', () => {
    const { ctx, state, tool } = furnished()
    ctx.setSelection(['f2'])
    expect(tool.keyDown({ key: 'Delete' }, ctx)).toBe(true)
    expect(state.project.variants[0].furniture.map((f) => f.id)).toEqual(['f1'])
  })
})

/**
 * A 4000 × 3000 box of exterior walls divided by partition p1 at x = 2000, with door o1 on p1 at
 * y 1000–1900, and a plan with a room on each side (inner faces at x 1950 and 2050).
 */
function dividedBox(options: TestContextOptions = {}) {
  const exterior = { kind: 'exterior' as const }
  const project = withPlan(
    makeProject({
      walls: [
        makeWall('w1', [0, 0], [4000, 0], exterior),
        makeWall('w2', [4000, 0], [4000, 3000], exterior),
        makeWall('w3', [4000, 3000], [0, 3000], exterior),
        makeWall('w4', [0, 3000], [0, 0], exterior),
        makeWall('p1', [2000, 0], [2000, 3000]),
      ],
      openings: [makeOpening('o1', 'p1', { offset: 1000 })],
    }),
    {
      rooms: [
        makeRoom('r1', [
          [50, 50],
          [1950, 50],
          [1950, 2950],
          [50, 2950],
        ]),
        makeRoom('r2', [
          [2050, 50],
          [3950, 50],
          [3950, 2950],
          [2050, 2950],
        ]),
      ],
    },
  )
  return {
    ...createTestContext(project, { layer: BASE_LAYER, ...options }),
    tool: createSelectTool(),
  }
}

const p1 = (state: TestToolState) => state.project.base.walls.find((w) => w.id === 'p1')

describe('select tool dragging an inner wall', () => {
  it('slides the partition sideways, and the rooms on both sides follow', () => {
    const { ctx, state, tool } = dividedBox()
    tool.pointerDown(at(2000, 500), ctx)
    tool.pointerMove(at(2400, 450), ctx)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.dragWall' })
    tool.pointerUp(at(2400, 450), ctx)
    expect(p1(state)).toMatchObject({ a: { x: 2400, y: 0 }, b: { x: 2400, y: 3000 } })
    expect(state.project.variants[0].rooms[0].polygon[1]).toEqual({ x: 2350, y: 50 })
    expect(state.project.variants[0].rooms[1].polygon[0]).toEqual({ x: 2450, y: 50 })
    expect(state.selection).toEqual(['p1'])
  })

  it('waits at a limit while the pointer goes on, and follows it back', () => {
    const { ctx, state, tool } = dividedBox()
    tool.pointerDown(at(2000, 500), ctx)
    // The room right of p1 would be squeezed to nothing at x = 3900.
    tool.pointerMove(at(6000, 500), ctx)
    expect(state.preview?.base.walls.find((w) => w.id === 'p1')).toMatchObject({
      a: { x: 3899, y: 0 },
    })
    tool.pointerMove(at(9000, 500), ctx)
    expect(state.preview?.base.walls.find((w) => w.id === 'p1')).toMatchObject({
      a: { x: 3899, y: 0 },
    })
    tool.pointerMove(at(2400, 500), ctx)
    tool.pointerUp(at(2400, 500), ctx)
    expect(p1(state)).toMatchObject({ a: { x: 2400, y: 0 }, b: { x: 2400, y: 3000 } })
  })

  it('stretches a wall attached to the dragged one', () => {
    const { ctx, state, tool } = dividedBox()
    state.project = {
      ...state.project,
      base: {
        ...state.project.base,
        walls: [...state.project.base.walls, makeWall('q1', [2000, 1500], [4000, 1500])],
      },
    }
    tool.pointerDown(at(2000, 500), ctx)
    tool.pointerMove(at(1600, 500), ctx)
    tool.pointerUp(at(1600, 500), ctx)
    expect(p1(state)).toMatchObject({ a: { x: 1600, y: 0 } })
    expect(state.project.base.walls.find((w) => w.id === 'q1')).toMatchObject({
      a: { x: 1600, y: 1500 },
      b: { x: 4000, y: 1500 },
    })
  })

  it('does not move the wall on a click, or on a drag along it', () => {
    const { ctx, state, tool } = dividedBox()
    const before = state.project
    click(tool, ctx, at(2000, 500))
    expect(state.selection).toEqual(['p1'])
    expect(state.project).toBe(before)
    tool.pointerDown(at(2000, 500), ctx)
    tool.pointerMove(at(2000, 900), ctx)
    tool.pointerUp(at(2000, 900), ctx)
    expect(p1(state)).toMatchObject({ a: { x: 2000, y: 0 } })
    // No change is committed, so no empty undo step.
    expect(state.project).toBe(before)
    expect(state.preview).toBe(null)
  })

  it('leaves outer walls in place when they are dragged', () => {
    const { ctx, state, tool } = dividedBox()
    const before = state.project
    tool.pointerDown(at(1000, 0), ctx)
    tool.pointerMove(at(1000, 400), ctx)
    tool.pointerUp(at(1000, 400), ctx)
    expect(state.project).toBe(before)
    expect(state.selection).toEqual(['w1'])
  })

  it('still slides a door along the partition rather than the partition', () => {
    const { ctx, state, tool } = dividedBox()
    tool.pointerDown(at(2000, 1450), ctx)
    tool.pointerMove(at(2300, 2000), ctx)
    tool.pointerUp(at(2300, 2000), ctx)
    expect(p1(state)).toMatchObject({ a: { x: 2000, y: 0 } })
    expect(state.project.base.openings[0].offset).toBe(1550)
  })

  it('toggles the selection with Shift without sliding', () => {
    const { ctx, state, tool } = dividedBox()
    const before = state.project
    tool.pointerDown(at(2000, 500, { shiftKey: true }), ctx)
    tool.pointerMove(at(2400, 500, { shiftKey: true }), ctx)
    tool.pointerUp(at(2400, 500, { shiftKey: true }), ctx)
    expect(state.selection).toEqual(['p1'])
    expect(state.project).toBe(before)
  })
})

describe('select tool while the walls are hidden', () => {
  it('neither selects nor slides a hidden wall, but still selects its door', () => {
    const { ctx, state, tool } = dividedBox({ wallsVisible: false })
    const before = state.project
    tool.pointerDown(at(2000, 500), ctx)
    tool.pointerMove(at(2400, 450), ctx)
    tool.pointerUp(at(2400, 450), ctx)
    expect(state.selection).toEqual([])
    expect(state.project).toBe(before)
    click(tool, ctx, at(2000, 1450))
    expect(state.selection).toEqual(['o1'])
  })

  it('leaves the walls out of a box selection', () => {
    const { ctx, state, tool } = dividedBox({ wallsVisible: false })
    drag(tool, ctx, at(-200, -200), at(4200, 3200))
    expect(state.selection).toEqual(['o1'])
  })

  it('neither shows nor drags the end handles of a selected hidden wall', () => {
    const { ctx, state, tool } = dividedBox({ wallsVisible: false })
    ctx.setSelection(['p1'])
    expect(tool.overlay(ctx)).toEqual([])
    drag(tool, ctx, at(2000, 3000), at(2500, 3500))
    expect(p1(state)).toMatchObject({ a: { x: 2000, y: 0 }, b: { x: 2000, y: 3000 } })
  })
})
