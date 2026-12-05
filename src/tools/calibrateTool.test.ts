import { describe, expect, it } from 'vitest'
import { setBackdrop } from '../model/backdrop'
import { makeProject } from '../model/testing'
import type { Project } from '../model/types'
import { createCalibrateTool } from './calibrateTool'
import { createStraightenTool } from './straightenTool'
import { createTestContext } from './testing'

const at = (x: number, y: number) => ({ point: { x, y }, shiftKey: false, altKey: false })

const withScan = (): Project => {
  const p = setBackdrop(makeProject(), {
    imageId: 'img',
    widthPx: 20000,
    heightPx: 10000,
    source: { kind: 'image' },
  })
  return p // 1 mm per pixel
}

describe('calibrate tool', () => {
  it('asks for the real length after two clicks', () => {
    const { ctx, state } = createTestContext(withScan())
    const tool = createCalibrateTool()
    expect(tool.hint(ctx)).toEqual({ key: 'hints.calibrateStart' })
    tool.pointerDown(at(10.4, 0), ctx)
    tool.pointerMove(at(600, 0), ctx)
    expect(tool.hint(ctx)).toEqual({ key: 'hints.calibrateEnd' })
    expect(tool.overlay(ctx)).toEqual([
      { kind: 'measure', from: { x: 10, y: 0 }, to: { x: 600, y: 0 } },
    ])
    tool.pointerDown(at(1000, 0), ctx)
    expect(state.dialogs).toEqual([
      { kind: 'calibrate', p1: { x: 10, y: 0 }, p2: { x: 1000, y: 0 } },
    ])
    expect(tool.overlay(ctx)).toEqual([])
  })

  it('needs a scan first', () => {
    const { ctx, state } = createTestContext(makeProject())
    createCalibrateTool().pointerDown(at(0, 0), ctx)
    expect(state.messages).toEqual([{ key: 'messages.noBackdrop', tone: 'error' }])
  })
})

describe('straighten tool', () => {
  it('straightens the scan and returns to the select tool', () => {
    const { ctx, state } = createTestContext(withScan())
    const tool = createStraightenTool()
    tool.pointerDown(at(0, 0), ctx)
    tool.pointerDown(at(1000, 50), ctx)
    expect(state.project.backdrop?.rotationDeg).toBeGreaterThan(356)
    expect(state.messages).toEqual([{ key: 'messages.straightened', tone: 'info' }])
    expect(state.tool).toBe('select')
  })
})
