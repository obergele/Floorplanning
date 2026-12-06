import { hitTestWall, nearestPoint, rectContains, rectFromPoints } from '../geometry/hitTest'
import { boxCorners } from '../geometry/orientedBox'
import type { SnapGuide } from '../geometry/snap'
import { add, distance, dot, lerp, pointsEqual, sub, type Point } from '../geometry/vec'
import { MIN_FURNITURE_SIZE } from '../model/defaults'
import {
  findFurnitureAt,
  furnitureBox,
  moveFurniture,
  rotateFurniture,
  updateFurniture,
} from '../model/furniture'
import { findStandingWall, layerStructure, resolvePlan } from '../model/layers'
import { hitTestOpening, moveOpening, openingSegment } from '../model/openings'
import type { ModelResult } from '../model/result'
import { findRoomAt, moveRoomCorner } from '../model/rooms'
import { slideRange, slideWall, type SlideRange } from '../model/slideWall'
import type { FurnitureItem, Project, Room } from '../model/types'
import { alongWall } from '../model/wallMath'
import { deleteElements, moveWallEndpoint } from '../model/walls'
import { guidesToOverlay, type OverlayShape } from '../render/overlay'
import {
  BOX_SIDES,
  resizeToward,
  rotateHandle,
  rotationToward,
  sideHandle,
  type BoxSide,
} from './furnitureHandles'
import { furniturePose, snapFor, snapRoomPoint, variantIdOf } from './shared'
import { HIT_TOLERANCE_PX, pxToModel, type Tool, type ToolContext } from './types'

/** Screen distance from an item's front edge to its turning handle. */
const ROTATE_HANDLE_PX = 24
/** The turning handle turns in steps of this many degrees unless Alt is held. */
const ROTATE_STEP_DEG = 15
/**
 * A press on furniture or on one of its handles becomes a drag once the pointer has moved this far
 * on screen.
 */
const DRAG_START_PX = 3

type Op = (project: Project) => ModelResult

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
  /**
   * Furniture drags. `item` is the pressed item as it was when pressed; `op` is the change the
   * drag makes so far, null until the drag starts.
   */
  | {
      mode: 'moveFurniture'
      variantId: string
      item: FurnitureItem
      ids: string[]
      from: Point
      op: Op | null
    }
  | { mode: 'turnFurniture'; variantId: string; item: FurnitureItem; from: Point; op: Op | null }
  | {
      mode: 'resizeFurniture'
      variantId: string
      item: FurnitureItem
      side: BoxSide
      from: Point
      op: Op | null
    }
  /** Sliding a dividing wall (decision 16); `shift` is along `range.normal`. */
  | {
      mode: 'slideWall'
      wallId: string
      range: SlideRange
      from: Point
      shift: number
      moved: boolean
    }

function toggle(selection: readonly string[], id: string, additive: boolean): string[] {
  if (!additive) return [id]
  return selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id]
}

/**
 * What the select tool can pick in the active tab. In the Structure tab: every base wall and
 * opening. In a plan: the plan's own walls and standing openings, its rooms, and its furniture;
 * the base is locked there and only the Demolish tool changes it. Hidden walls are never picked,
 * dragged, or slid.
 */
function selectable(ctx: ToolContext) {
  const plan = resolvePlan(ctx.project, ctx.layer)
  return {
    plan,
    walls: ctx.wallsVisible ? plan.walls.filter((w) => plan.ownWallIds.has(w.id)) : [],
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

/** The item that gets handles: only when it is the whole selection. */
function selectedFurniture(ctx: ToolContext): FurnitureItem | null {
  if (ctx.selection.length !== 1) return null
  return (
    resolvePlan(ctx.project, ctx.layer).furniture.find((f) => f.id === ctx.selection[0]) ?? null
  )
}

const selectedFurnitureIds = (ctx: ToolContext): string[] =>
  resolvePlan(ctx.project, ctx.layer)
    .furniture.filter((f) => ctx.selection.includes(f.id))
    .map((f) => f.id)

const rotateHandleAt = (item: FurnitureItem, zoom: number): Point =>
  rotateHandle(furnitureBox(item), ROTATE_HANDLE_PX / zoom)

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
      const handled = selectedFurniture(ctx)
      if (handled && variantId) {
        const box = furnitureBox(handled)
        if (distance(e.point, rotateHandleAt(handled, ctx.zoom)) <= tolerance * 1.5) {
          state = { mode: 'turnFurniture', variantId, item: handled, from: e.point, op: null }
          return
        }
        const side = BOX_SIDES.find((s) => distance(e.point, sideHandle(box, s)) <= tolerance * 1.5)
        if (side) {
          state = {
            mode: 'resizeFurniture',
            variantId,
            item: handled,
            side,
            from: e.point,
            op: null,
          }
          return
        }
      }
      const hitOpening = hitTestOpening(ctx.project, e.point, tolerance, ctx.layer)
      const opening = hitOpening && plan.ownOpeningIds.has(hitOpening.id) ? hitOpening : null
      const hit = opening ?? hitTestWall(e.point, walls, tolerance)
      if (hit) {
        ctx.setSelection(toggle(ctx.selection, hit.id, e.shiftKey))
        const range = opening || e.shiftKey ? null : slideRange(ctx.project, ctx.layer, hit.id)
        if (opening) state = { mode: 'opening', id: opening.id, along: 0, moved: false }
        else if (range) {
          state = {
            mode: 'slideWall',
            wallId: hit.id,
            range,
            from: e.point,
            shift: 0,
            moved: false,
          }
        } else state = { mode: 'idle' }
        return
      }
      const pressed = variantId ? findFurnitureAt(plan.furniture, e.point) : null
      if (pressed && variantId) {
        if (e.shiftKey) {
          ctx.setSelection(toggle(ctx.selection, pressed.id, true))
          state = { mode: 'idle' }
          return
        }
        const keep = ctx.selection.includes(pressed.id)
        const ids = keep
          ? plan.furniture.filter((f) => ctx.selection.includes(f.id)).map((f) => f.id)
          : [pressed.id]
        if (!keep) ctx.setSelection([pressed.id])
        state = { mode: 'moveFurniture', variantId, item: pressed, ids, from: e.point, op: null }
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
      } else if (s.mode === 'slideWall') {
        if (!s.moved && distance(e.point, s.from) <= pxToModel(DRAG_START_PX, ctx.zoom)) return
        const { min, max, normal } = s.range
        const shift = Math.min(max, Math.max(min, dot(sub(e.point, s.from), normal)))
        state = { ...s, shift, moved: true }
        ctx.preview((p) => slideWall(p, layer, s.wallId, shift))
      } else if (s.mode === 'moveFurniture') {
        if (!s.op && distance(e.point, s.from) <= pxToModel(DRAG_START_PX, ctx.zoom)) return
        const { variantId, item, ids } = s
        const delta = sub(e.point, s.from)
        let op: Op
        if (ids.length === 1) {
          const pose = furniturePose(
            ctx,
            add(item.position, delta),
            item.rotationDeg,
            item.depth,
            e.altKey,
          )
          op = (p) =>
            updateFurniture(p, variantId, ids, {
              position: pose.center,
              rotationDeg: pose.rotationDeg,
            })
        } else {
          op = (p) => moveFurniture(p, variantId, ids, delta)
        }
        state = { ...s, op }
        ctx.preview(op)
      } else if (s.mode === 'turnFurniture') {
        if (!s.op && distance(e.point, s.from) <= pxToModel(DRAG_START_PX, ctx.zoom)) return
        const { variantId, item } = s
        const free = rotationToward(furnitureBox(item), e.point)
        const rotationDeg = e.altKey ? free : Math.round(free / ROTATE_STEP_DEG) * ROTATE_STEP_DEG
        const op: Op = (p) => updateFurniture(p, variantId, [item.id], { rotationDeg })
        state = { ...s, op }
        ctx.preview(op)
      } else if (s.mode === 'resizeFurniture') {
        if (!s.op && distance(e.point, s.from) <= pxToModel(DRAG_START_PX, ctx.zoom)) return
        const { variantId, item } = s
        const box = furnitureBox(item)
        // The side moves as far as the pointer has, wherever on the handle the press landed.
        const to = add(sideHandle(box, s.side), sub(e.point, s.from))
        const size = resizeToward(box, s.side, to, MIN_FURNITURE_SIZE)
        const op: Op = (p) =>
          updateFurniture(p, variantId, [item.id], {
            position: size.center,
            width: size.width,
            depth: size.depth,
          })
        state = { ...s, op }
        ctx.preview(op)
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
      } else if (s.mode === 'slideWall' && s.moved) {
        ctx.preview(null)
        // A drag along the wall, or one clamped to no shift, changes nothing: no undo step.
        if (s.shift !== 0) ctx.apply((p) => slideWall(p, layer, s.wallId, s.shift))
      } else if (
        s.mode === 'moveFurniture' ||
        s.mode === 'turnFurniture' ||
        s.mode === 'resizeFurniture'
      ) {
        if (s.op) {
          ctx.preview(null)
          ctx.apply(s.op)
        } else if (s.mode === 'moveFurniture' && s.ids.length > 1) {
          ctx.setSelection([s.item.id])
        }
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
        const furnitureIds = plan.furniture
          .filter((f) => boxCorners(furnitureBox(f)).every((corner) => rectContains(rect, corner)))
          .map((f) => f.id)
        const ids = [...wallIds, ...openingIds, ...roomIds, ...furnitureIds]
        ctx.setSelection(s.additive ? [...new Set([...ctx.selection, ...ids])] : ids)
      }
    },

    keyDown(e, ctx) {
      if (e.key === 'r' || e.key === 'R') {
        const variantId = variantIdOf(ctx)
        const ids = selectedFurnitureIds(ctx)
        if (!variantId || ids.length === 0) return false
        ctx.apply((p) => rotateFurniture(p, variantId, ids, 90))
        return true
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.selection.length > 0) {
        const ids = [...ctx.selection]
        if (ctx.apply((p) => deleteElements(p, ids))) ctx.setSelection([])
        return true
      }
      return false
    },

    cancel(ctx) {
      if (state.mode !== 'idle' && state.mode !== 'box') ctx.preview(null)
      state = { mode: 'idle' }
    },

    overlay(ctx) {
      const shapes: OverlayShape[] =
        state.mode === 'slideWall'
          ? []
          : selectedWalls(ctx).flatMap((w): OverlayShape[] => [
              { kind: 'handle', at: w.a },
              { kind: 'handle', at: w.b },
            ])
      const room = selectedRoom(ctx)
      if (room) shapes.push(...room.polygon.map((at): OverlayShape => ({ kind: 'handle', at })))
      const s = state
      const item = selectedFurniture(ctx)
      // While an item is dragged its handles would lag behind the preview, so they are hidden.
      if (item && s.mode === 'idle') {
        const box = furnitureBox(item)
        shapes.push(
          ...BOX_SIDES.map((side): OverlayShape => ({ kind: 'handle', at: sideHandle(box, side) })),
          {
            kind: 'rotateHandle',
            from: sideHandle(box, 'front'),
            at: rotateHandleAt(item, ctx.zoom),
          },
        )
      }
      if (s.mode === 'box') shapes.push({ kind: 'box', from: s.from, to: s.to })
      if (s.mode === 'endpoint' || s.mode === 'corner') shapes.push(...guidesToOverlay(s.guides))
      return shapes
    },

    hint(ctx) {
      if (state.mode === 'endpoint') return { key: 'hints.dragEndpoint' }
      if (state.mode === 'corner') return { key: 'hints.dragCorner' }
      if (state.mode === 'slideWall' && state.moved) return { key: 'hints.slideWall' }
      if (state.mode === 'moveFurniture' && state.op) return { key: 'hints.dragFurniture' }
      if (state.mode === 'turnFurniture') return { key: 'hints.rotateFurniture' }
      if (state.mode === 'resizeFurniture') return { key: 'hints.resizeFurniture' }
      if (selectedFurniture(ctx)) return { key: 'hints.furnitureSelected' }
      return { key: 'hints.select' }
    },
  }
}
