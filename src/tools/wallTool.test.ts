import { describe, expect, it } from 'vitest'
import { sequentialIds } from '../model/ids'
import { variantLayer } from '../model/layers'
import { makeProject, PLAN_ID } from '../model/testing'
import { createTestContext } from './testing'
import type { Tool, ToolContext } from './types'
import { createWallTool } from './wallTool'

const at = (x: number, y: number) => ({ point: { x, y }, shiftKey: false, altKey: false })

function setup() {
  const { ctx, state } = createTestContext(makeProject(), { wallKind: 'exterior' })
  return { ctx, state, tool: createWallTool(sequentialIds('w')) }
}

const click = (tool: Tool, ctx: ToolContext, x: number, y: number) => {
  tool.pointerMove(at(x, y), ctx)
  tool.pointerDown(at(x, y), ctx)
  tool.pointerUp(at(x, y), ctx)
}

const type = (tool: Tool, ctx: ToolContext, keys: string[]) =>
  keys.forEach((key) => tool.keyDown({ key }, ctx))

describe('wall tool', () => {
  it('selects each wall as it is drawn, so the panel shows it', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 0, 0)
    expect(state.selection).toEqual([])
    click(tool, ctx, 3000, 0)
    expect(state.selection).toEqual(['w1'])
    click(tool, ctx, 3000, 2000)
    expect(state.selection).toEqual(['w2'])
  })

  it('selects no wall while walls are hidden', () => {
    const { ctx, state } = createTestContext(makeProject(), { wallsVisible: false })
    const tool = createWallTool(sequentialIds('w'))
    click(tool, ctx, 0, 0)
    click(tool, ctx, 3000, 0)
    expect(state.project.base.walls).toHaveLength(1)
    expect(state.selection).toEqual([])
  })

  it('draws a chain of walls using snapping and the chosen wall type', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 0, 0)
    click(tool, ctx, 3000, 5) // snaps to horizontal
    click(tool, ctx, 3000, 2000)
    expect(state.project.base.walls).toEqual([
      {
        id: 'w1',
        a: { x: 0, y: 0 },
        b: { x: 3000, y: 0 },
        kind: 'exterior',
        thickness: 300,
        height: 2600,
      },
      {
        id: 'w2',
        a: { x: 3000, y: 0 },
        b: { x: 3000, y: 2000 },
        kind: 'exterior',
        thickness: 300,
        height: 2600,
      },
    ])
  })

  it('ends the chain when the last point is clicked again', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 0, 0)
    click(tool, ctx, 1000, 0)
    click(tool, ctx, 1000, 0)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.wallStart' })
    click(tool, ctx, 5000, 5000)
    expect(state.project.base.walls).toHaveLength(1)
  })

  it('ends the chain when it closes a loop', () => {
    const { ctx, state, tool } = setup()
    for (const [x, y] of [
      [0, 0],
      [1000, 0],
      [1000, 1000],
      [0, 1000],
      [0, 0],
    ]) {
      click(tool, ctx, x, y)
    }
    expect(state.project.base.walls).toHaveLength(4)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.wallStart' })
  })

  it('places a wall of a typed length toward the cursor', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 0, 0)
    tool.pointerMove(at(500, 3), ctx)
    type(tool, ctx, ['2', '5', '0', '0'])
    expect(tool.hint(ctx)).toEqual({ key: 'hints.wallTyped', params: { value: '2500' } })
    expect(tool.keyDown({ key: 'Enter' }, ctx)).toBe(true)
    expect(state.project.base.walls[0]).toMatchObject({ a: { x: 0, y: 0 }, b: { x: 2500, y: 0 } })
  })

  it('uses Escape to clear the typed length first, then to end the chain', () => {
    const { ctx, tool } = setup()
    click(tool, ctx, 0, 0)
    type(tool, ctx, ['7'])
    tool.keyDown({ key: 'Escape' }, ctx)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.wallNext' })
    tool.keyDown({ key: 'Escape' }, ctx)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.wallStart' })
  })

  it('ignores keys when no wall is being drawn', () => {
    const { ctx, tool } = setup()
    expect(tool.keyDown({ key: '5' }, ctx)).toBe(false)
    expect(tool.keyDown({ key: 'Escape' }, ctx)).toBe(false)
  })

  it('previews the next wall with its length', () => {
    const { ctx, tool } = setup()
    click(tool, ctx, 0, 0)
    tool.pointerMove(at(1000, 0), ctx)
    const overlay = tool.overlay(ctx)
    expect(overlay).toContainEqual({
      kind: 'previewWall',
      a: { x: 0, y: 0 },
      b: { x: 1000, y: 0 },
      thickness: 300,
    })
    expect(overlay).toContainEqual({
      kind: 'dimension',
      from: { x: 0, y: 0 },
      to: { x: 1000, y: 0 },
    })
  })

  it('adds walls to the plan in a plan tab and leaves the structure alone', () => {
    const { ctx, state } = createTestContext(makeProject(), {
      wallKind: 'partition',
      layer: variantLayer(PLAN_ID),
    })
    const tool = createWallTool(sequentialIds('n'))
    click(tool, ctx, 0, 0)
    click(tool, ctx, 3000, 0)
    expect(state.project.base.walls).toEqual([])
    expect(state.project.variants[0].walls).toEqual([
      {
        id: 'n1',
        a: { x: 0, y: 0 },
        b: { x: 3000, y: 0 },
        kind: 'partition',
        thickness: 100,
        height: 2600,
      },
    ])
  })
})
