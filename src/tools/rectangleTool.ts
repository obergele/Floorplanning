import type { SnapResult } from '../geometry/snap'
import { pointsEqual, type Point } from '../geometry/vec'
import { WALL_THICKNESS } from '../model/defaults'
import { newId as defaultNewId, type IdGen } from '../model/ids'
import { addRectangle } from '../model/walls'
import { guidesToOverlay, type OverlayShape } from '../render/overlay'
import { snapFor, wallSpecFor } from './shared'
import type { Tool } from './types'

export function createRectangleTool(newId: IdGen = defaultNewId): Tool {
  let start: Point | null = null
  let cursor: SnapResult | null = null

  return {
    id: 'rectangle',

    pointerDown(e, ctx) {
      cursor = snapFor(ctx, e.point, { altKey: e.altKey })
      start = cursor.point
    },

    pointerMove(e, ctx) {
      cursor = snapFor(ctx, e.point, { altKey: e.altKey })
    },

    pointerUp(e, ctx) {
      const from = start
      start = null
      if (!from) return
      const to = snapFor(ctx, e.point, { altKey: e.altKey }).point
      if (pointsEqual(from, to)) return
      // The four new walls are selected, so the panel shows their properties. Hidden walls are
      // never selected.
      const ids = [newId(), newId(), newId(), newId()]
      const added = ctx.apply((p) => {
        let next = 0
        return addRectangle(p, from, to, wallSpecFor(ctx), () => ids[next++], ctx.layer)
      })
      if (added && ctx.wallsVisible) ctx.setSelection(ids)
    },

    keyDown(e) {
      if (e.key === 'Escape' && start) {
        start = null
        return true
      }
      return false
    },

    cancel() {
      start = null
      cursor = null
    },

    overlay(ctx) {
      const shapes: OverlayShape[] = cursor ? guidesToOverlay(cursor.guides) : []
      if (!start || !cursor) return shapes
      const a = start
      const c = cursor.point
      if (a.x === c.x || a.y === c.y) return shapes
      const corners: Point[] = [a, { x: c.x, y: a.y }, c, { x: a.x, y: c.y }]
      const thickness = WALL_THICKNESS[ctx.wallKind]
      corners.forEach((corner, i) => {
        shapes.push({ kind: 'previewWall', a: corner, b: corners[(i + 1) % 4], thickness })
      })
      shapes.push(
        { kind: 'dimension', from: corners[0], to: corners[1] },
        { kind: 'dimension', from: corners[1], to: corners[2] },
      )
      return shapes
    },

    hint() {
      return { key: 'hints.rectangle' }
    },
  }
}
