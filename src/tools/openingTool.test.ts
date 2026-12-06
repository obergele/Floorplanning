import { describe, expect, it } from 'vitest'
import { sequentialIds } from '../model/ids'
import { variantLayer } from '../model/layers'
import { makeProject, makeWall, PLAN_ID, withPlan } from '../model/testing'
import type { Variant } from '../model/types'
import { createOpeningTool } from './openingTool'
import { createTestContext } from './testing'

const at = (x: number, y: number) => ({ point: { x, y }, shiftKey: false, altKey: false })

function setup(wallLength = 4000) {
  const { ctx, state } = createTestContext(
    makeProject({ walls: [makeWall('w1', [0, 0], [wallLength, 0])] }),
  )
  return { ctx, state, tool: createOpeningTool('door', sequentialIds('o')) }
}

function planSetup(patch: Partial<Variant>) {
  const project = withPlan(makeProject({ walls: [makeWall('w1', [0, 0], [4000, 0])] }), patch)
  const { ctx, state } = createTestContext(project, { layer: variantLayer(PLAN_ID) })
  return { ctx, state, tool: createOpeningTool('door', sequentialIds('o')) }
}

describe('opening tool', () => {
  it('adds a door centred where the wall is clicked', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(2000, 20), ctx)
    expect(state.project.base.openings).toHaveLength(1)
    expect(state.project.base.openings[0]).toMatchObject({ id: 'o1', kind: 'door', offset: 1550 })
  })

  it('previews the door while hovering a wall', () => {
    const { ctx, state, tool } = setup()
    tool.pointerMove(at(2000, 20), ctx)
    expect(state.preview?.base.openings).toHaveLength(1)
    tool.pointerMove(at(2000, 2000), ctx)
    expect(state.preview).toBe(null)
  })

  it('reports a door that does not fit', () => {
    const { ctx, state, tool } = setup(800)
    tool.pointerDown(at(400, 0), ctx)
    expect(state.messages).toEqual([{ key: 'errors.openingDoesNotFit', tone: 'error' }])
  })

  it('ignores clicks away from walls', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(2000, 2000), ctx)
    expect(state.project.base.openings).toEqual([])
    expect(state.messages).toEqual([])
  })

  it('selects the new door, so the panel shows it', () => {
    const { ctx, state, tool } = setup()
    state.selection = ['w1']
    tool.pointerDown(at(2000, 20), ctx)
    expect(state.selection).toEqual(['o1'])
  })

  it('keeps the selection when no door is added', () => {
    const { ctx, state, tool } = setup(800)
    state.selection = ['w1']
    tool.pointerDown(at(400, 0), ctx)
    expect(state.selection).toEqual(['w1'])
  })

  it('has a window variant', () => {
    expect(createOpeningTool('window').id).toBe('window')
    const { ctx } = setup()
    expect(createOpeningTool('window').hint(ctx)).toEqual({ key: 'hints.window' })
  })
})

describe('opening tool in a plan', () => {
  it('adds a door on a standing base wall to the plan', () => {
    const { ctx, state, tool } = planSetup({})
    tool.pointerMove(at(2000, 20), ctx)
    expect(state.preview?.variants[0].openings).toHaveLength(1)
    tool.pointerDown(at(2000, 20), ctx)
    expect(state.project.base.openings).toEqual([])
    expect(state.project.variants[0].openings[0]).toMatchObject({
      id: 'o1',
      wallId: 'w1',
      offset: 1550,
    })
  })

  it("adds a door on one of the plan's own walls", () => {
    const { ctx, state, tool } = planSetup({ walls: [makeWall('n1', [0, 2000], [4000, 2000])] })
    tool.pointerDown(at(2000, 2020), ctx)
    expect(state.project.variants[0].openings[0]).toMatchObject({ wallId: 'n1', offset: 1550 })
  })

  it('ignores a wall demolished in the plan', () => {
    const { ctx, state, tool } = planSetup({ demolishedBaseWallIds: ['w1'] })
    tool.pointerMove(at(2000, 20), ctx)
    expect(state.preview).toBe(null)
    tool.pointerDown(at(2000, 20), ctx)
    expect(state.project.variants[0].openings).toEqual([])
    expect(state.messages).toEqual([])
  })
})
