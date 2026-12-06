import { describe, expect, it } from 'vitest'
import { variantLayer } from '../model/layers'
import { makeOpening, makeProject, makeRoom, makeWall, PLAN_ID, withPlan } from '../model/testing'
import type { Project } from '../model/types'
import { createSelectTool } from './selectTool'
import { createTestContext } from './testing'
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
