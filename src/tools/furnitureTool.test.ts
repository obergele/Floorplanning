import { describe, expect, it } from 'vitest'
import { sequentialIds } from '../model/ids'
import { BASE_LAYER, variantLayer } from '../model/layers'
import { makeProject, makeWall, PLAN_ID } from '../model/testing'
import { createFurnitureTool } from './furnitureTool'
import { createTestContext, type TestContextOptions, type TestToolState } from './testing'
import type { ToolPointer } from './types'

const at = (x: number, y: number, mods: Partial<ToolPointer> = {}): ToolPointer => ({
  point: { x, y },
  shiftKey: false,
  altKey: false,
  ...mods,
})

/**
 * A plan with one 100 mm wall along y = 0, so its lower face is at y = 50. At zoom 0.1 the snap
 * reaches 80 mm. A double bed is 1600 × 2000 mm.
 */
function setup(options: TestContextOptions = {}) {
  const project = makeProject({ walls: [makeWall('w1', [0, 0], [6000, 0])] })
  const { ctx, state } = createTestContext(project, {
    layer: variantLayer(PLAN_ID),
    zoom: 0.1,
    armedFurniture: 'doubleBed',
    ...options,
  })
  return { ctx, state, tool: createFurnitureTool(sequentialIds('f')) }
}

const furniture = (state: TestToolState) => state.project.variants[0].furniture

describe('furniture tool', () => {
  it('asks for an item when none is armed', () => {
    const { ctx, state, tool } = setup({ armedFurniture: null })
    expect(tool.hint(ctx)).toEqual({ key: 'hints.furniturePick' })
    tool.pointerDown(at(3000, 3000), ctx)
    expect(furniture(state)).toEqual([])
    expect(state.messages).toEqual([{ key: 'hints.furniturePick', tone: 'error' }])
  })

  it('places the armed item at its default size where the plan is clicked, and selects it', () => {
    const { ctx, state, tool } = setup()
    expect(tool.hint(ctx)).toEqual({ key: 'hints.furniturePlace', params: { name: 'Double bed' } })
    tool.pointerDown(at(3000, 3000), ctx)
    tool.pointerUp(at(3000, 3000), ctx)
    expect(furniture(state)).toEqual([
      {
        id: 'f1',
        catalogId: 'doubleBed',
        position: { x: 3000, y: 3000 },
        rotationDeg: 0,
        width: 1600,
        depth: 2000,
      },
    ])
    expect(state.selection).toEqual(['f1'])
    expect(state.armedFurniture).toBe('doubleBed')
  })

  it('turns the next item a quarter with R', () => {
    const { ctx, state, tool } = setup()
    expect(tool.keyDown({ key: 'r' }, ctx)).toBe(true)
    tool.pointerDown(at(3000, 3000), ctx)
    expect(furniture(state)[0].rotationDeg).toBe(90)
  })

  it('puts the item flush against a nearby wall with its back to the wall', () => {
    const { ctx, state, tool } = setup()
    tool.keyDown({ key: 'R' }, ctx)
    tool.pointerDown(at(3000, 1100), ctx)
    expect(furniture(state)[0]).toMatchObject({ position: { x: 3000, y: 1050 }, rotationDeg: 0 })
  })

  it('places the item freely with Alt', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(3000, 1100, { altKey: true }), ctx)
    expect(furniture(state)[0]).toMatchObject({ position: { x: 3000, y: 1100 }, rotationDeg: 0 })
  })

  it('shows where the item will land while the pointer moves', () => {
    const { ctx, tool } = setup()
    expect(tool.overlay(ctx)).toEqual([])
    tool.pointerMove(at(3000, 1100), ctx)
    expect(tool.overlay(ctx)).toEqual([
      {
        kind: 'previewFurniture',
        catalogId: 'doubleBed',
        position: { x: 3000, y: 1050 },
        rotationDeg: 0,
        width: 1600,
        depth: 2000,
      },
    ])
  })

  it('stops placing with Esc, and then leaves Esc to the editor', () => {
    const { ctx, state, tool } = setup()
    tool.pointerMove(at(3000, 3000), ctx)
    expect(tool.keyDown({ key: 'Escape' }, ctx)).toBe(true)
    expect(state.armedFurniture).toBe(null)
    expect(tool.overlay(ctx)).toEqual([])
    expect(tool.keyDown({ key: 'Escape' }, ctx)).toBe(false)
    expect(tool.keyDown({ key: 'r' }, ctx)).toBe(false)
  })

  it('turns the selected item with R and deletes it with Delete while nothing is armed', () => {
    const { ctx, state, tool } = setup()
    tool.pointerDown(at(3000, 3000), ctx)
    tool.pointerUp(at(3000, 3000), ctx)
    tool.keyDown({ key: 'Escape' }, ctx)
    expect(state.selection).toEqual(['f1'])
    expect(tool.keyDown({ key: 'r' }, ctx)).toBe(true)
    expect(furniture(state)[0].rotationDeg).toBe(90)
    expect(tool.keyDown({ key: 'Delete' }, ctx)).toBe(true)
    expect(furniture(state)).toEqual([])
    expect(state.selection).toEqual([])
  })

  it('does nothing in the Structure tab', () => {
    const { ctx, state, tool } = setup({ layer: BASE_LAYER })
    tool.pointerMove(at(3000, 3000), ctx)
    expect(tool.overlay(ctx)).toEqual([])
    tool.pointerDown(at(3000, 3000), ctx)
    expect(state.project.variants[0].furniture).toEqual([])
    expect(state.messages).toEqual([])
  })
})
