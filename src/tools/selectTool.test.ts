import { describe, expect, it } from 'vitest'
import { makeOpening, makeProject, makeWall } from '../model/testing'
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

function setup() {
  const project = makeProject({
    walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])],
    openings: [makeOpening('o1', 'w1', { offset: 1000 })], // spans 1000–1900
  })
  return { ...createTestContext(project), tool: createSelectTool() }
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
