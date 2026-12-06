import { describe, expect, it } from 'vitest'
import { variantLayer } from '../model/layers'
import { makeOpening, makeProject, makeRoom, makeWall, PLAN_ID, withPlan } from '../model/testing'
import type { Project } from '../model/types'
import { createApartmentTool } from './apartmentTool'
import { createTestContext } from './testing'
import type { Tool, ToolContext } from './types'

const at = (x: number, y: number) => ({ point: { x, y }, shiftKey: false, altKey: false })

const click = (tool: Tool, ctx: ToolContext, x: number, y: number) => {
  tool.pointerDown(at(x, y), ctx)
  tool.pointerUp(at(x, y), ctx)
}

/** Two rooms side by side, a door o1 in the top wall and a window o2 in the right wall. */
function setup(activeUnitId: string | null = 'u1') {
  const structure = makeProject({
    walls: [
      makeWall('w1', [0, 0], [4000, 0]),
      makeWall('w2', [4000, 0], [4000, 3000]),
      makeWall('w3', [4000, 3000], [0, 3000]),
      makeWall('w4', [0, 3000], [0, 0]),
      makeWall('w5', [2000, 0], [2000, 3000]),
    ],
    openings: [
      makeOpening('o1', 'w1', { offset: 1000 }), // door, x 1000–1900
      makeOpening('o2', 'w2', { kind: 'window', offset: 1000, width: 1200, sill: 900 }), // y 1000–2200
      makeOpening('o3', 'w3', { offset: 1000 }), // door on the bottom wall, x 2100–3000
    ],
  })
  const project = withPlan(structure, {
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
    units: [{ id: 'u1', name: 'Apartment A', color: '#2563eb' }],
  })
  const { ctx, state } = createTestContext(project, {
    layer: variantLayer(PLAN_ID),
    activeUnitId,
  })
  return { ctx, state, tool: createApartmentTool() }
}

const plan = (project: Project) => project.variants[0]

describe('apartment tool', () => {
  it('names the active apartment in the hint', () => {
    const { ctx, tool } = setup()
    expect(tool.hint(ctx)).toEqual({ key: 'hints.apartment', params: { name: 'Apartment A' } })
  })

  it('adds a room to the active apartment and removes it on a second click', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 1000, 1500)
    expect(plan(state.project).rooms[0].unitId).toBe('u1')
    expect(plan(state.project).rooms[1].unitId).toBeUndefined()
    click(tool, ctx, 1000, 1500)
    expect(plan(state.project).rooms[0].unitId).toBeUndefined()
  })

  it('adds doors as entrances, and removes one on a second click', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 1450, 0)
    click(tool, ctx, 2550, 3000)
    expect(plan(state.project).units[0].entranceOpeningIds).toEqual(['o1', 'o3'])
    expect(state.messages).toEqual([
      { key: 'messages.entranceAdded', tone: 'info', params: { name: 'Apartment A' } },
      { key: 'messages.entranceAdded', tone: 'info', params: { name: 'Apartment A' } },
    ])
    click(tool, ctx, 1450, 0)
    expect(plan(state.project).units[0].entranceOpeningIds).toEqual(['o3'])
    expect(state.messages).toHaveLength(2)
  })

  it('refuses a window as the entrance', () => {
    const { ctx, state, tool } = setup()
    click(tool, ctx, 4000, 1600)
    expect(plan(state.project).units[0].entranceOpeningIds).toBeUndefined()
    expect(state.messages).toEqual([{ key: 'errors.notADoor', tone: 'error' }])
  })

  it('asks for an apartment first', () => {
    const { ctx, state, tool } = setup(null)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.apartmentNone' })
    click(tool, ctx, 1000, 1500)
    expect(plan(state.project).rooms[0].unitId).toBeUndefined()
    expect(state.messages).toEqual([{ key: 'hints.apartmentNone', tone: 'error' }])
  })

  it('treats an apartment that no longer exists as none', () => {
    const { ctx, state, tool } = setup('gone')
    expect(tool.hint(ctx)).toEqual({ key: 'hints.apartmentNone' })
    click(tool, ctx, 1000, 1500)
    expect(state.messages).toEqual([{ key: 'hints.apartmentNone', tone: 'error' }])
  })
})
