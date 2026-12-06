import { describe, expect, it } from 'vitest'
import { variantLayer } from '../model/layers'
import { makeOpening, makeProject, makeWall, PLAN_ID, withPlan } from '../model/testing'
import type { Project, WallKind } from '../model/types'
import { createDemolishTool } from './demolishTool'
import { createTestContext } from './testing'
import type { Tool, ToolContext } from './types'

const at = (x: number, y: number) => ({ point: { x, y }, shiftKey: false, altKey: false })

const click = (tool: Tool, ctx: ToolContext, x: number, y: number) => {
  tool.pointerDown(at(x, y), ctx)
  tool.pointerUp(at(x, y), ctx)
}

const structure = (kind: WallKind = 'partition') =>
  makeProject({
    walls: [makeWall('w1', [0, 0], [4000, 0], { kind }), makeWall('w2', [4000, 0], [4000, 3000])],
    openings: [makeOpening('o1', 'w1', { offset: 1000 })], // spans 1000–1900
  })

function setup(project: Project = structure()) {
  const { ctx, state } = createTestContext(project, { layer: variantLayer(PLAN_ID) })
  return { ctx, state, tool: createDemolishTool() }
}

const plan = (project: Project) => project.variants[0]

describe('demolish tool', () => {
  it('marks a base wall for removal, and keeps it again on a second click', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 3000, 10)
    expect(plan(state.project).demolishedBaseWallIds).toEqual(['w1'])
    expect(state.project.base.walls).toHaveLength(2)
    click(tool, ctx, 3000, 10)
    expect(plan(state.project).demolishedBaseWallIds).toEqual([])
    expect(state.messages).toEqual([])
  })

  it('prefers an opening over the wall it sits in', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 1450, 0)
    expect(plan(state.project).demolishedBaseOpeningIds).toEqual(['o1'])
    expect(plan(state.project).demolishedBaseWallIds).toEqual([])
  })

  it('restores a demolished wall when the place of its opening is clicked', () => {
    const { ctx, state, tool } = setup(withPlan(structure(), { demolishedBaseWallIds: ['w1'] }))
    click(tool, ctx, 1450, 0)
    expect(plan(state.project).demolishedBaseWallIds).toEqual([])
    expect(plan(state.project).demolishedBaseOpeningIds).toEqual([])
  })

  it('warns when a load-bearing wall is marked for removal', () => {
    const { ctx, state, tool } = setup(structure('loadBearing'))
    click(tool, ctx, 3000, 10)
    expect(state.messages).toEqual([{ key: 'messages.loadBearingDemolished', tone: 'warning' }])
    click(tool, ctx, 3000, 10)
    expect(state.messages).toHaveLength(1)
  })

  it("leaves the plan's own walls and empty space alone", () => {
    const { ctx, state, tool } = setup(
      withPlan(structure(), { walls: [makeWall('n1', [0, 2000], [3000, 2000])] }),
    )
    const before = state.project
    click(tool, ctx, 1500, 2000)
    click(tool, ctx, 2000, 1000)
    expect(state.project).toBe(before)
    expect(state.messages).toEqual([])
  })

  it('does nothing in the Structure tab', () => {
    const { ctx, state } = createTestContext(structure())
    click(createDemolishTool(), ctx, 3000, 10)
    expect(plan(state.project).demolishedBaseWallIds).toEqual([])
  })

  it('explains itself in the hint', () => {
    const { ctx, tool } = setup()
    expect(tool.hint(ctx)).toEqual({ key: 'hints.demolish' })
  })
})
