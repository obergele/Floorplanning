import { roundPoint, type Point } from '../geometry/vec'
import type { OverlayShape } from '../render/overlay'
import type { TextRef, ToolId } from '../store/types'
import type { Tool, ToolContext } from './types'

export interface TwoPointToolOptions {
  id: Extract<ToolId, 'calibrate' | 'straighten'>
  startHint: string
  endHint: string
  onComplete(p1: Point, p2: Point, ctx: ToolContext): void
}

/** A tool that takes two clicks on the scan and then hands both points to `onComplete`. */
export function createTwoPointTool(options: TwoPointToolOptions): Tool {
  let first: Point | null = null
  let cursor: Point | null = null

  return {
    id: options.id,

    pointerDown(e, ctx) {
      if (!ctx.project.backdrop) {
        ctx.showMessage({ key: 'messages.noBackdrop', tone: 'error' })
        return
      }
      const p = roundPoint(e.point)
      if (!first) {
        first = p
        return
      }
      const p1 = first
      first = null
      options.onComplete(p1, p, ctx)
    },

    pointerMove(e) {
      cursor = roundPoint(e.point)
    },

    pointerUp() {},

    keyDown(e) {
      if (e.key === 'Escape' && first) {
        first = null
        return true
      }
      return false
    },

    cancel() {
      first = null
      cursor = null
    },

    overlay(): OverlayShape[] {
      return first && cursor ? [{ kind: 'measure', from: first, to: cursor }] : []
    },

    hint(): TextRef {
      return { key: first ? options.endHint : options.startHint }
    },
  }
}
