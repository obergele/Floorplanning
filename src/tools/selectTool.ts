import { hitTestWall, nearestPoint, rectContains, rectFromPoints } from '../geometry/hitTest'
import type { SnapGuide } from '../geometry/snap'
import { distance, lerp, pointsEqual, type Point } from '../geometry/vec'
import { findBaseWall, hitTestOpening, moveOpening, openingSegment } from '../model/openings'
import { alongWall } from '../model/wallMath'
import { deleteElements, moveWallEndpoint } from '../model/walls'
import { guidesToOverlay, type OverlayShape } from '../render/overlay'
import { snapFor } from './shared'
import { HIT_TOLERANCE_PX, pxToModel, type Tool, type ToolContext } from './types'

type SelectState =
  | { mode: 'idle' }
  | { mode: 'box'; from: Point; to: Point; additive: boolean }
  | { mode: 'endpoint'; from: Point; to: Point; guides: SnapGuide[]; moved: boolean }
  | { mode: 'opening'; id: string; along: number; moved: boolean }

function toggle(selection: readonly string[], id: string, additive: boolean): string[] {
  if (!additive) return [id]
  return selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id]
}

const selectedWalls = (ctx: ToolContext) =>
  ctx.project.base.walls.filter((w) => ctx.selection.includes(w.id))

export function createSelectTool(): Tool {
  let state: SelectState = { mode: 'idle' }

  return {
    id: 'select',

    pointerDown(e, ctx) {
      const tolerance = pxToModel(HIT_TOLERANCE_PX, ctx.zoom)
      const handles = selectedWalls(ctx).flatMap((w) => [w.a, w.b])
      const handle = nearestPoint(e.point, handles, tolerance * 1.5)
      if (handle) {
        state = { mode: 'endpoint', from: handle, to: handle, guides: [], moved: false }
        return
      }
      const opening = hitTestOpening(ctx.project, e.point, tolerance)
      const hit = opening ?? hitTestWall(e.point, ctx.project.base.walls, tolerance)
      if (hit) {
        ctx.setSelection(toggle(ctx.selection, hit.id, e.shiftKey))
        state = opening
          ? { mode: 'opening', id: opening.id, along: 0, moved: false }
          : { mode: 'idle' }
        return
      }
      if (!e.shiftKey) ctx.setSelection([])
      state = { mode: 'box', from: e.point, to: e.point, additive: e.shiftKey }
    },

    pointerMove(e, ctx) {
      const s = state
      if (s.mode === 'endpoint') {
        const from = s.from
        const snap = snapFor(ctx, e.point, {
          altKey: e.altKey,
          exclude: (w) => pointsEqual(w.a, from) || pointsEqual(w.b, from),
        })
        const to = snap.point
        state = { ...s, to, guides: snap.guides, moved: true }
        ctx.preview((p) => moveWallEndpoint(p, from, to))
      } else if (s.mode === 'opening') {
        const opening = ctx.project.base.openings.find((o) => o.id === s.id)
        const wall = opening && findBaseWall(ctx.project, opening.wallId)
        if (!wall) return
        const along = alongWall(wall, e.point)
        state = { ...s, along, moved: true }
        ctx.preview((p) => moveOpening(p, s.id, along))
      } else if (s.mode === 'box') {
        state = { ...s, to: e.point }
      }
    },

    pointerUp(_e, ctx) {
      const s = state
      state = { mode: 'idle' }
      if (s.mode === 'endpoint' && s.moved) {
        ctx.preview(null)
        ctx.apply((p) => moveWallEndpoint(p, s.from, s.to))
      } else if (s.mode === 'opening' && s.moved) {
        ctx.preview(null)
        ctx.apply((p) => moveOpening(p, s.id, s.along))
      } else if (s.mode === 'box') {
        if (distance(s.from, s.to) <= pxToModel(HIT_TOLERANCE_PX, ctx.zoom)) return
        const rect = rectFromPoints(s.from, s.to)
        const wallIds = ctx.project.base.walls
          .filter((w) => rectContains(rect, w.a) && rectContains(rect, w.b))
          .map((w) => w.id)
        const openingIds = ctx.project.base.openings
          .filter((o) => {
            const wall = findBaseWall(ctx.project, o.wallId)
            if (!wall) return false
            const { start, end } = openingSegment(wall, o)
            return rectContains(rect, lerp(start, end, 0.5))
          })
          .map((o) => o.id)
        const ids = [...wallIds, ...openingIds]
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
      if (state.mode === 'endpoint' || state.mode === 'opening') ctx.preview(null)
      state = { mode: 'idle' }
    },

    overlay(ctx) {
      const shapes: OverlayShape[] = selectedWalls(ctx).flatMap((w): OverlayShape[] => [
        { kind: 'handle', at: w.a },
        { kind: 'handle', at: w.b },
      ])
      const s = state
      if (s.mode === 'box') shapes.push({ kind: 'box', from: s.from, to: s.to })
      if (s.mode === 'endpoint') shapes.push(...guidesToOverlay(s.guides))
      return shapes
    },

    hint() {
      return { key: state.mode === 'endpoint' ? 'hints.dragEndpoint' : 'hints.select' }
    },
  }
}
