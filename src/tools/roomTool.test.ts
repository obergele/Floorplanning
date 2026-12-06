import { describe, expect, it } from 'vitest'
import { polygonArea } from '../geometry/polygon'
import { sequentialIds } from '../model/ids'
import { variantLayer } from '../model/layers'
import { makeOpening, makeProject, makeWall, PLAN_ID } from '../model/testing'
import type { Project } from '../model/types'
import { createRoomTool } from './roomTool'
import { createTestContext } from './testing'
import type { Tool, ToolContext } from './types'

const at = (x: number, y: number) => ({ point: { x, y }, shiftKey: false, altKey: false })

const click = (tool: Tool, ctx: ToolContext, x: number, y: number) => {
  tool.pointerMove(at(x, y), ctx)
  tool.pointerDown(at(x, y), ctx)
  tool.pointerUp(at(x, y), ctx)
}

/**
 * A 4000 × 3000 box of 100 mm walls split by a partition at x = 2000: two enclosed spaces of
 * 1900 × 2900 mm between the inner wall faces.
 */
const twoSpaces = () =>
  makeProject({
    walls: [
      makeWall('w1', [0, 0], [4000, 0]),
      makeWall('w2', [4000, 0], [4000, 3000]),
      makeWall('w3', [4000, 3000], [0, 3000]),
      makeWall('w4', [0, 3000], [0, 0]),
      makeWall('w5', [2000, 0], [2000, 3000]),
    ],
  })

function setup(project: Project = twoSpaces()) {
  const { ctx, state } = createTestContext(project, { layer: variantLayer(PLAN_ID) })
  return { ctx, state, tool: createRoomTool(sequentialIds('r'), (n) => `Room ${n}`) }
}

const rooms = (project: Project) => project.variants[0].rooms

describe('room tool', () => {
  it('fills an enclosed space to the inner wall faces and selects the new room', () => {
    const { ctx, state, tool } = setup()
    expect(tool.hint(ctx)).toEqual({ key: 'hints.room' })
    click(tool, ctx, 1000, 1500)
    const [room] = rooms(state.project)
    expect(room).toMatchObject({ id: 'r1', name: 'Room 1' })
    expect(room.polygon).toHaveLength(4)
    expect(polygonArea(room.polygon)).toBe(1900 * 2900)
    expect(state.selection).toEqual(['r1'])
    expect(state.messages).toEqual([])
  })

  it('names new rooms with the next free number', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 1000, 1500)
    click(tool, ctx, 3000, 1500)
    expect(rooms(state.project).map((r) => r.name)).toEqual(['Room 1', 'Room 2'])
  })

  it('selects an existing room instead of adding a second one on top', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 1000, 1500)
    ctx.setSelection([])
    click(tool, ctx, 1200, 1000)
    expect(rooms(state.project)).toHaveLength(1)
    expect(state.selection).toEqual(['r1'])
  })

  it('switches to clicking corners where the space is not enclosed', () => {
    const { ctx, state, tool } = setup(makeProject())
    click(tool, ctx, 0, 0)
    expect(state.messages).toEqual([{ key: 'messages.notEnclosed', tone: 'info' }])
    expect(tool.hint(ctx)).toEqual({ key: 'hints.roomCorners' })
    click(tool, ctx, 3000, 0)
    click(tool, ctx, 3000, 2000)
    tool.pointerMove(at(0, 2000), ctx)
    expect(tool.overlay(ctx)).toContainEqual({
      kind: 'previewRoom',
      points: [
        { x: 0, y: 0 },
        { x: 3000, y: 0 },
        { x: 3000, y: 2000 },
        { x: 0, y: 2000 },
      ],
    })
    click(tool, ctx, 0, 2000)
    click(tool, ctx, 4, -3) // within snapping distance of the first corner
    expect(rooms(state.project)).toEqual([
      {
        id: 'r1',
        name: 'Room 1',
        polygon: [
          { x: 0, y: 0 },
          { x: 3000, y: 0 },
          { x: 3000, y: 2000 },
          { x: 0, y: 2000 },
        ],
      },
    ])
    expect(state.selection).toEqual(['r1'])
    expect(tool.hint(ctx)).toEqual({ key: 'hints.room' })
    expect(tool.overlay(ctx)).toEqual([])
  })

  it('reports an outline that crosses itself and starts over', () => {
    const { ctx, state, tool } = setup(makeProject())
    click(tool, ctx, 0, 0)
    click(tool, ctx, 3000, 2000)
    click(tool, ctx, 3000, 0)
    click(tool, ctx, 0, 2000)
    click(tool, ctx, 2, 2)
    expect(rooms(state.project)).toEqual([])
    expect(state.messages).toEqual([
      { key: 'messages.notEnclosed', tone: 'info' },
      { key: 'errors.invalidRoom', tone: 'error' },
    ])
    expect(tool.hint(ctx)).toEqual({ key: 'hints.room' })
  })

  it('keeps a too-short outline and explains it when the first corner is clicked', () => {
    const { ctx, state, tool } = setup(makeProject())
    click(tool, ctx, 0, 0)
    click(tool, ctx, 3000, 0)
    click(tool, ctx, 0, 0)
    expect(rooms(state.project)).toEqual([])
    expect(state.messages).toEqual([
      { key: 'messages.notEnclosed', tone: 'info' },
      { key: 'errors.invalidRoom', tone: 'error' },
    ])
    expect(tool.hint(ctx)).toEqual({ key: 'hints.roomCorners' })
    tool.pointerMove(at(3000, 2000), ctx)
    expect(tool.overlay(ctx)).toContainEqual({
      kind: 'previewRoom',
      points: [
        { x: 0, y: 0 },
        { x: 3000, y: 0 },
        { x: 3000, y: 2000 },
      ],
    })
  })

  it('treats a door in a wall as closed: openings do not break the enclosure', () => {
    const box = makeProject({
      walls: [
        makeWall('w1', [0, 0], [4000, 0]),
        makeWall('w2', [4000, 0], [4000, 3000]),
        makeWall('w3', [4000, 3000], [0, 3000]),
        makeWall('w4', [0, 3000], [0, 0]),
      ],
      openings: [makeOpening('o1', 'w1', { offset: 1000 })],
    })
    const { ctx, state, tool } = setup(box)
    click(tool, ctx, 2000, 1500)
    expect(rooms(state.project)).toHaveLength(1)
    expect(rooms(state.project)[0].polygon).toEqual([
      { x: 50, y: 50 },
      { x: 3950, y: 50 },
      { x: 3950, y: 2950 },
      { x: 50, y: 2950 },
    ])
  })

  it('cancels the outline with Escape', () => {
    const { ctx, tool } = setup(makeProject())
    click(tool, ctx, 0, 0)
    expect(tool.keyDown({ key: 'Escape' }, ctx)).toBe(true)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.room' })
    expect(tool.overlay(ctx)).toEqual([])
    expect(tool.keyDown({ key: 'Escape' }, ctx)).toBe(false)
  })

  it('does nothing in the Structure tab', () => {
    const { ctx, state } = createTestContext(twoSpaces())
    click(createRoomTool(sequentialIds('r')), ctx, 1000, 1500)
    expect(rooms(state.project)).toEqual([])
    expect(state.messages).toEqual([])
  })

  it('names rooms in the current language by default', () => {
    const { ctx, state } = createTestContext(twoSpaces(), { layer: variantLayer(PLAN_ID) })
    click(createRoomTool(sequentialIds('r')), ctx, 1000, 1500)
    expect(rooms(state.project)[0].name).toBe('Room 1')
  })
})
