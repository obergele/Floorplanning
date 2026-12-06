import { findEnclosedSpace } from '../geometry/roomFill'
import type { SnapResult, SnapSegment } from '../geometry/snap'
import { distance, pointsEqual, type Point } from '../geometry/vec'
import i18n from '../i18n'
import { newId as defaultNewId, type IdGen } from '../model/ids'
import { resolvePlan } from '../model/layers'
import { addRoom, findRoomAt } from '../model/rooms'
import { guidesToOverlay, type OverlayShape } from '../render/overlay'
import { snapRoomPoint, variantIdOf } from './shared'
import { pxToModel, SNAP_TOLERANCE_PX, type Tool, type ToolContext } from './types'

const translatedRoomName = (n: number): string => i18n.t('rooms.defaultName', { n })

/**
 * Click inside a space enclosed by walls to add a room that fills it to the inner wall faces.
 * Where the space is not enclosed, the click starts an outline instead: click the corners, then
 * the first corner again to finish, or press Esc to cancel.
 */
export function createRoomTool(
  newId: IdGen = defaultNewId,
  defaultName: (n: number) => string = translatedRoomName,
): Tool {
  /** The outline drawn so far; empty when no outline is being drawn. */
  let corners: Point[] = []
  let cursor: SnapResult | null = null

  const reset = () => {
    corners = []
    cursor = null
  }

  const snap = (ctx: ToolContext, raw: Point, altKey: boolean): SnapResult => {
    const outline: SnapSegment[] = corners.slice(1).map((b, i) => ({ a: corners[i], b }))
    return snapRoomPoint(ctx, raw, { anchor: corners.at(-1), altKey, extra: outline })
  }

  /** Adds a room under the first unused default name and selects it. */
  const create = (ctx: ToolContext, variantId: string, polygon: readonly Point[]) => {
    const names = new Set(resolvePlan(ctx.project, ctx.layer).rooms.map((r) => r.name))
    let n = 1
    while (names.has(defaultName(n))) n += 1
    const name = defaultName(n)
    const id = newId()
    if (ctx.apply((p) => addRoom(p, variantId, polygon, name, () => id))) ctx.setSelection([id])
  }

  return {
    id: 'room',

    pointerDown(e, ctx) {
      const variantId = variantIdOf(ctx)
      if (!variantId) return

      if (corners.length === 0) {
        const plan = resolvePlan(ctx.project, ctx.layer)
        const existing = findRoomAt(plan.rooms, e.point)
        if (existing) {
          ctx.setSelection([existing.id])
          return
        }
        const fill = findEnclosedSpace(e.point, plan.walls)
        if (fill.ok) {
          create(ctx, variantId, fill.polygon)
          return
        }
        if (fill.reason === 'notEnclosed') {
          ctx.showMessage({ key: 'messages.notEnclosed', tone: 'info' })
        }
        cursor = snap(ctx, e.point, e.altKey)
        corners = [cursor.point]
        return
      }

      cursor = snap(ctx, e.point, e.altKey)
      const p = cursor.point
      const first = corners[0]
      const atFirst =
        pointsEqual(p, first) || distance(e.point, first) <= pxToModel(SNAP_TOLERANCE_PX, ctx.zoom)
      if (atFirst) {
        if (corners.length < 3) {
          ctx.showMessage({ key: 'errors.invalidRoom', tone: 'error' })
          return
        }
        const outline = corners
        reset()
        // addRoom rounds, simplifies, and validates; a crossing outline fails with invalidRoom.
        create(ctx, variantId, outline)
        return
      }
      if (pointsEqual(p, corners[corners.length - 1])) return
      corners = [...corners, p]
    },

    pointerMove(e, ctx) {
      cursor = corners.length > 0 ? snap(ctx, e.point, e.altKey) : null
    },

    pointerUp() {},

    keyDown(e) {
      if (e.key === 'Escape' && corners.length > 0) {
        reset()
        return true
      }
      return false
    },

    cancel() {
      reset()
    },

    overlay() {
      if (corners.length === 0) return []
      const shapes: OverlayShape[] = cursor ? guidesToOverlay(cursor.guides) : []
      const last = corners[corners.length - 1]
      const points =
        cursor && !pointsEqual(cursor.point, last) ? [...corners, cursor.point] : corners
      shapes.push({ kind: 'previewRoom', points })
      return shapes
    },

    hint() {
      return { key: corners.length > 0 ? 'hints.roomCorners' : 'hints.room' }
    },
  }
}
