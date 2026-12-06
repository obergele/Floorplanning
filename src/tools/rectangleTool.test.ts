import { describe, expect, it } from 'vitest'
import { sequentialIds } from '../model/ids'
import { variantLayer } from '../model/layers'
import { makeProject, PLAN_ID } from '../model/testing'
import { createRectangleTool } from './rectangleTool'
import { createTestContext } from './testing'

const at = (x: number, y: number) => ({ point: { x, y }, shiftKey: false, altKey: false })

function setup() {
  const { ctx, state } = createTestContext(makeProject())
  return { ctx, state, tool: createRectangleTool(sequentialIds('w')) }
}

describe('rectangle tool', () => {
  it('drags out four walls', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(0, 0), ctx)
    tool.pointerMove(at(4000, 3000), ctx)
    expect(tool.overlay(ctx).filter((s) => s.kind === 'previewWall')).toHaveLength(4)
    tool.pointerUp(at(4000, 3000), ctx)
    expect(state.project.base.walls).toHaveLength(4)
  })

  it('selects the four new walls, so the panel shows them', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(0, 0), ctx)
    tool.pointerUp(at(4000, 3000), ctx)
    expect(state.selection).toEqual(['w1', 'w2', 'w3', 'w4'])
    expect(state.project.base.walls.map((w) => w.id)).toEqual(['w1', 'w2', 'w3', 'w4'])
  })

  it('selects no wall while walls are hidden', () => {
    const { ctx, state } = createTestContext(makeProject(), { wallsVisible: false })
    const tool = createRectangleTool(sequentialIds('w'))
    tool.pointerDown(at(0, 0), ctx)
    tool.pointerUp(at(4000, 3000), ctx)
    expect(state.project.base.walls).toHaveLength(4)
    expect(state.selection).toEqual([])
  })

  it('ignores a click without a drag', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(100, 100), ctx)
    tool.pointerUp(at(100, 100), ctx)
    expect(state.project.base.walls).toEqual([])
    expect(state.messages).toEqual([])
  })

  it('reports a flat rectangle', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(0, 0), ctx)
    tool.pointerUp(at(4000, 0), ctx)
    expect(state.messages).toEqual([{ key: 'errors.degenerateRectangle', tone: 'error' }])
  })

  it('adds the four walls to the plan in a plan tab', () => {
    const { ctx, state } = createTestContext(makeProject(), { layer: variantLayer(PLAN_ID) })
    const tool = createRectangleTool(sequentialIds('n'))
    tool.pointerDown(at(0, 0), ctx)
    tool.pointerUp(at(4000, 3000), ctx)
    expect(state.project.base.walls).toEqual([])
    expect(state.project.variants[0].walls.map((w) => w.id)).toEqual(['n1', 'n2', 'n3', 'n4'])
  })
})
