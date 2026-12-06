import { hitTestWall, nearestPoint, rectContains, rectFromPoints } from '../geometry/hitTest'
import type { SnapGuide } from '../geometry/snap'
import { distance, lerp, pointsEqual, type Point } from '../geometry/vec'
import { findStandingWall, layerStructure, resolvePlan } from '../model/layers'
import { hitTestOpening, moveOpening, openingSegment } from '../model/openings'
import { findRoomAt, moveRoomCorner } from '../model/rooms'
import type { Room } from '../model/types'
import { alongWall } from '../model/wallMath'
import { deleteElements, moveWallEndpoint } from '../model/walls'
import { guidesToOverlay, type OverlayShape } from '../render/overlay'
import { snapFor, snapRoomPoint, variantIdOf } from './shared'
import { HIT_TOLERANCE_PX, pxToModel, type Tool, type ToolContext } from './types'

type SelectState =
  | { mode: 'idle' }
  /** roomId: the room under the press, selected on release unless the press becomes a drag. */
  | { mode: 'box'; from: Point; to: Point; additive: boolean; roomId: string | null }
  | { mode: 'endpoint'; from: Point; to: Point; guides: SnapGuide[]; moved: boolean }
  | { mode: 'opening'; id: string; along: number; moved: boolean }
  | {
      mode: 'corner'
      variantId: string
      roomId: string
      index: number
      to: Point
      guides: SnapGuide[]
      moved: boolean
    }

function toggle(selection: readonly string[], id: string, additive: boolean): string[] {
  if (!additive) return [id]
  return selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id]
}

/**
 * What the select tool can pick in the active tab. In the Structure tab: every base wall and
 * opening. In a plan: the plan's own walls and standing openings, and its rooms; the base is
 * locked there and only the Demolish tool changes it.
 */
function selectable(ctx: ToolContext) {
  const plan = resolvePlan(ctx.project, ctx.layer)
  return {
    plan,
    walls: plan.walls.filter((w) => plan.ownWallIds.has(w.id)),
    openings: plan.openings.filter((o) => plan.ownOpeningIds.has(o.id)),
  }
}

const selectedWalls = (ctx: ToolContext) =>
  selectable(ctx).walls.filter((w) => ctx.selection.includes(w.id))

/** The room whose corners get handles: only when it is the whole selection. */
function selectedRoom(ctx: ToolContext): Room | null {
  if (ctx.selection.length !== 1) return null
  return resolvePlan(ctx.project, ctx.layer).rooms.find((r) => r.id === ctx.selection[0]) ?? null
}

export function createSelectTool(): Tool {
  let state: SelectState = { mode: 'idle' }

  return {
    id: 'select',

    pointerDown(e, ctx) {
      const tolerance = pxToModel(HIT_TOLERANCE_PX, ctx.zoom)
      const { plan, walls } = selectable(ctx)
      const handles = walls.filter((w) => ctx.selection.includes(w.id)).flatMap((w) => [w.a, w.b])
      const handle = nearestPoint(e.point, handles, tolerance * 1.5)
      if (handle) {
        state = { mode: 'endpoint', from: handle, to: handle, guides: [], moved: false }
        return
      }
      const room = selectedRoom(ctx)
      const variantId = variantIdOf(ctx)
      const corner = room && nearestPoint(e.point, room.polygon, tolerance * 1.5)
      if (room && corner && variantId) {
        state = {
          mode: 'corner',
          variantId,
          roomId: room.id,
          index: room.polygon.indexOf(corner),
          to: corner,
          guides: [],
          moved: false,
        }
        return
      }
      const hitOpening = hitTestOpening(ctx.project, e.point, tolerance, ctx.layer)
      const opening = hitOpening && plan.ownOpeningIds.has(hitOpening.id) ? hitOpening : null
      const hit = opening ?? hitTestWall(e.point, walls, tolerance)
      if (hit) {
        ctx.setSelection(toggle(ctx.selection, hit.id, e.shiftKey))
        state = opening
          ? { mode: 'opening', id: opening.id, along: 0, moved: false }
          : { mode: 'idle' }
        return
      }
      const inside = findRoomAt(plan.rooms, e.point)
      if (!e.shiftKey && !inside) ctx.setSelection([])
      state = {
        mode: 'box',
        from: e.point,
        to: e.point,
        additive: e.shiftKey,
        roomId: inside?.id ?? null,
      }
    },

    pointerMove(e, ctx) {
      const s = state
      const layer = ctx.layer
      if (s.mode === 'endpoint') {
        const from = s.from
        const own = resolvePlan(ctx.project, layer).ownWallIds
        // The own walls that move with this end are no snap targets; locked base walls still are.
        const snap = snapFor(ctx, e.point, {
          altKey: e.altKey,
          exclude: (w) => own.has(w.id) && (pointsEqual(w.a, from) || pointsEqual(w.b, from)),
        })
        const to = snap.point
        state = { ...s, to, guides: snap.guides, moved: true }
        ctx.preview((p) => moveWallEndpoint(p, from, to, layer))
      } else if (s.mode === 'corner') {
        const snap = snapRoomPoint(ctx, e.point, { altKey: e.altKey, excludeRoomId: s.roomId })
        const to = snap.point
        state = { ...s, to, guides: snap.guides, moved: true }
        ctx.preview((p) => moveRoomCorner(p, s.variantId, s.roomId, s.index, to))
      } else if (s.mode === 'opening') {
        const opening = layerStructure(ctx.project, layer).openings.find((o) => o.id === s.id)
        const wall = opening && findStandingWall(ctx.project, layer, opening.wallId)
        if (!wall) return
        const along = alongWall(wall, e.point)
        state = { ...s, along, moved: true }
        ctx.preview((p) => moveOpening(p, s.id, along, layer))
      } else if (s.mode === 'box') {
        state = { ...s, to: e.point }
      }
    },

    pointerUp(_e, ctx) {
      const s = state
      const layer = ctx.layer
      state = { mode: 'idle' }
      if (s.mode === 'endpoint' && s.moved) {
        ctx.preview(null)
        ctx.apply((p) => moveWallEndpoint(p, s.from, s.to, layer))
      } else if (s.mode === 'corner' && s.moved) {
        ctx.preview(null)
        ctx.apply((p) => moveRoomCorner(p, s.variantId, s.roomId, s.index, s.to))
      } else if (s.mode === 'opening' && s.moved) {
        ctx.preview(null)
        ctx.apply((p) => moveOpening(p, s.id, s.along, layer))
      } else if (s.mode === 'box') {
        if (distance(s.from, s.to) <= pxToModel(HIT_TOLERANCE_PX, ctx.zoom)) {
          if (s.roomId) ctx.setSelection(toggle(ctx.selection, s.roomId, s.additive))
          return
        }
        const rect = rectFromPoints(s.from, s.to)
        const { plan, walls, openings } = selectable(ctx)
        const wallIds = walls
          .filter((w) => rectContains(rect, w.a) && rectContains(rect, w.b))
          .map((w) => w.id)
        const standing = new Map(plan.walls.map((w) => [w.id, w]))
        const openingIds = openings
          .filter((o) => {
            const wall = standing.get(o.wallId)
            if (!wall) return false
            const { start, end } = openingSegment(wall, o)
            return rectContains(rect, lerp(start, end, 0.5))
          })
          .map((o) => o.id)
        const roomIds = plan.rooms
          .filter((r) => r.polygon.every((corner) => rectContains(rect, corner)))
          .map((r) => r.id)
        const ids = [...wallIds, ...openingIds, ...roomIds]
        ctx.setSelection(s.additive ? [...new Set([...ctx.selection, ...ids])] : ids)
      }
    },

    keyDown(e, ctx) {
      if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.selection.length > 0) {
        const ids = [...ctx.selection]
        if (ctx.apply((p) => deleteElements(p, ids))) ctx.setSelection([])
        return true
      }
      return false
    },

    cancel(ctx) {
      if (state.mode === 'endpoint' || state.mode === 'opening' || state.mode === 'corner') {
        ctx.preview(null)
      }
      state = { mode: 'idle' }
    },

    overlay(ctx) {
      const shapes: OverlayShape[] = selectedWalls(ctx).flatMap((w): OverlayShape[] => [
        { kind: 'handle', at: w.a },
        { kind: 'handle', at: w.b },
      ])
      const room = selectedRoom(ctx)
      if (room) shapes.push(...room.polygon.map((at): OverlayShape => ({ kind: 'handle', at })))
      const s = state
      if (s.mode === 'box') shapes.push({ kind: 'box', from: s.from, to: s.to })
      if (s.mode === 'endpoint' || s.mode === 'corner') shapes.push(...guidesToOverlay(s.guides))
      return shapes
    },

    hint() {
      if (state.mode === 'endpoint') return { key: 'hints.dragEndpoint' }
      if (state.mode === 'corner') return { key: 'hints.dragCorner' }
      return { key: 'hints.select' }
    },
  }
}
