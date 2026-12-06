import type { SnapResult } from '../geometry/snap'
import {
  add,
  distance,
  normalize,
  pointsEqual,
  roundPoint,
  scale,
  sub,
  type Point,
} from '../geometry/vec'
import { WALL_THICKNESS } from '../model/defaults'
import { newId as defaultNewId, type IdGen } from '../model/ids'
import { addWall } from '../model/walls'
import { guidesToOverlay, type OverlayShape } from '../render/overlay'
import { snapFor, wallSpecFor } from './shared'
import { pxToModel, SNAP_TOLERANCE_PX, type Tool, type ToolContext } from './types'

const MAX_TYPED_DIGITS = 6

export function createWallTool(newId: IdGen = defaultNewId): Tool {
  let anchor: Point | null = null
  let chainStart: Point | null = null
  let cursor: SnapResult | null = null
  let typed = ''

  const endChain = () => {
    anchor = null
    chainStart = null
    typed = ''
  }

  /** End point of a wall of the typed length, from `from` toward the cursor. */
  const typedTarget = (from: Point): Point | null => {
    const length = Number.parseInt(typed, 10)
    if (!Number.isFinite(length) || length <= 0) return null
    let dir = cursor ? normalize(sub(cursor.point, from)) : { x: 1, y: 0 }
    if (dir.x === 0 && dir.y === 0) dir = { x: 1, y: 0 }
    return roundPoint(add(from, scale(dir, length)))
  }

  const place = (ctx: ToolContext, from: Point, target: Point) => {
    const id = newId()
    if (!ctx.apply((p) => addWall(p, from, target, wallSpecFor(ctx), () => id, ctx.layer))) return
    // The wall just drawn is selected, so the panel shows its properties. Hidden walls are never
    // selected.
    if (ctx.wallsVisible) ctx.setSelection([id])
    typed = ''
    if (chainStart && pointsEqual(target, chainStart)) endChain()
    else anchor = target
  }

  return {
    id: 'wall',

    pointerDown(e, ctx) {
      const from = anchor
      cursor = snapFor(ctx, e.point, { anchor: from ?? undefined, altKey: e.altKey })
      const p = cursor.point
      if (!from) {
        anchor = p
        chainStart = p
        return
      }
      if (distance(p, from) <= pxToModel(SNAP_TOLERANCE_PX, ctx.zoom)) {
        endChain()
        return
      }
      place(ctx, from, p)
    },

    pointerMove(e, ctx) {
      cursor = snapFor(ctx, e.point, { anchor: anchor ?? undefined, altKey: e.altKey })
    },

    pointerUp() {},

    keyDown(e, ctx) {
      const from = anchor
      if (!from) return false
      if (/^[0-9]$/.test(e.key)) {
        if (typed.length < MAX_TYPED_DIGITS) typed += e.key
        return true
      }
      if (e.key === 'Backspace' && typed) {
        typed = typed.slice(0, -1)
        return true
      }
      if (e.key === 'Enter' && typed) {
        const target = typedTarget(from)
        if (target) place(ctx, from, target)
        return true
      }
      if (e.key === 'Escape') {
        if (typed) typed = ''
        else endChain()
        return true
      }
      return false
    },

    cancel() {
      endChain()
      cursor = null
    },

    overlay(ctx) {
      const shapes: OverlayShape[] = cursor ? guidesToOverlay(cursor.guides) : []
      const from = anchor
      if (!from) {
        if (cursor) shapes.push({ kind: 'snap', at: cursor.point })
        return shapes
      }
      const to = (typed ? typedTarget(from) : null) ?? cursor?.point
      if (!to || pointsEqual(to, from)) return shapes
      shapes.push(
        { kind: 'previewWall', a: from, b: to, thickness: WALL_THICKNESS[ctx.wallKind] },
        { kind: 'dimension', from, to },
      )
      return shapes
    },

    hint() {
      if (!anchor) return { key: 'hints.wallStart' }
      if (typed) return { key: 'hints.wallTyped', params: { value: typed } }
      return { key: 'hints.wallNext' }
    },
  }
}
