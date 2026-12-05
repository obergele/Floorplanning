import { hitTestWall } from '../geometry/hitTest'
import type { Point } from '../geometry/vec'
import { newId as defaultNewId, type IdGen } from '../model/ids'
import { addOpening } from '../model/openings'
import { alongWall } from '../model/wallMath'
import { HIT_TOLERANCE_PX, pxToModel, type Tool, type ToolContext } from './types'

interface Target {
  wallId: string
  along: number
}

export function createOpeningTool(kind: 'door' | 'window', newId: IdGen = defaultNewId): Tool {
  const locate = (ctx: ToolContext, p: Point): Target | null => {
    const wall = hitTestWall(p, ctx.project.base.walls, pxToModel(HIT_TOLERANCE_PX, ctx.zoom))
    return wall ? { wallId: wall.id, along: alongWall(wall, p) } : null
  }

  return {
    id: kind,

    pointerDown(e, ctx) {
      ctx.preview(null)
      const target = locate(ctx, e.point)
      if (!target) return
      ctx.apply((p) => addOpening(p, target.wallId, kind, target.along, newId))
    },

    pointerMove(e, ctx) {
      const target = locate(ctx, e.point)
      ctx.preview(
        target
          ? (p) => addOpening(p, target.wallId, kind, target.along, () => 'preview-opening')
          : null,
      )
    },

    pointerUp() {},

    keyDown() {
      return false
    },

    cancel(ctx) {
      ctx.preview(null)
    },

    overlay() {
      return []
    },

    hint() {
      return { key: kind === 'door' ? 'hints.door' : 'hints.window' }
    },
  }
}
