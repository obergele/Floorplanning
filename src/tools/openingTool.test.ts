import { describe, expect, it } from 'vitest'
import { sequentialIds } from '../model/ids'
import { makeProject, makeWall } from '../model/testing'
import { createOpeningTool } from './openingTool'
import { createTestContext } from './testing'

const at = (x: number, y: number) => ({ point: { x, y }, shiftKey: false, altKey: false })

function setup(wallLength = 4000) {
  const { ctx, state } = createTestContext(
    makeProject({ walls: [makeWall('w1', [0, 0], [wallLength, 0])] }),
  )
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

  it('has a window variant', () => {
    expect(createOpeningTool('window').id).toBe('window')
    const { ctx } = setup()
    expect(createOpeningTool('window').hint(ctx)).toEqual({ key: 'hints.window' })
  })
})
