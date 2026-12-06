import { describe, expect, it } from 'vitest'
import { BASE_LAYER, variantLayer } from '../model/layers'
import { makeProject, makeWall, PLAN_ID } from '../model/testing'
import { createPanTool } from './panTool'
import { createTestContext } from './testing'

const at = (x: number, y: number) => ({ point: { x, y }, shiftKey: false, altKey: false })

describe('hand tool', () => {
  it('leaves the drawing, the selection, and the preview alone in every tab', () => {
    for (const layer of [BASE_LAYER, variantLayer(PLAN_ID)]) {
      const project = makeProject({ walls: [makeWall('w1', [0, 0], [4000, 0])] })
      const { ctx, state } = createTestContext(project, { layer })
      ctx.setSelection(['w1'])
      const tool = createPanTool()
      tool.pointerMove(at(0, 0), ctx)
      tool.pointerDown(at(0, 0), ctx)
      tool.pointerMove(at(2000, 0), ctx)
      tool.pointerUp(at(2000, 0), ctx)
      expect(tool.keyDown({ key: 'Delete' }, ctx)).toBe(false)
      tool.cancel(ctx)
      expect(state.project).toBe(project)
      expect(state.selection).toEqual(['w1'])
      expect(state.preview).toBe(null)
      expect(state.messages).toEqual([])
      expect(tool.overlay(ctx)).toEqual([])
    }
  })

  it('explains how to move the view', () => {
    const { ctx } = createTestContext(makeProject())
    const tool = createPanTool()
    expect(tool.id).toBe('pan')
    expect(tool.hint(ctx)).toEqual({ key: 'hints.pan' })
  })
})
