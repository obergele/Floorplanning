import { hitTestWall } from '../geometry/hitTest'
import { hitTestOpening } from '../model/openings'
import { isDemolished, toggleDemolition } from '../model/variants'
import { variantIdOf } from './shared'
import { HIT_TOLERANCE_PX, pxToModel, type Tool } from './types'

/** Marks base walls and openings for removal in the active plan, or keeps them again. */
export function createDemolishTool(): Tool {
  return {
    id: 'demolish',

    pointerDown(e, ctx) {
      const variantId = variantIdOf(ctx)
      if (!variantId) return
      const tolerance = pxToModel(HIT_TOLERANCE_PX, ctx.zoom)
      // Every base element is a target, standing or demolished, so a second click restores it.
      // hitTestOpening without a layer searches all base openings. An opening in a demolished
      // wall goes with the wall, so a click there targets the wall.
      const opening = hitTestOpening(ctx.project, e.point, tolerance)
      const target =
        opening && !isDemolished(ctx.project, variantId, opening.wallId)
          ? opening
          : hitTestWall(e.point, ctx.project.base.walls, tolerance)
      if (!target) return
      if (!ctx.apply((p) => toggleDemolition(p, variantId, target.id))) return
      const wall = ctx.project.base.walls.find((w) => w.id === target.id)
      if (wall?.kind === 'loadBearing' && isDemolished(ctx.project, variantId, wall.id)) {
        ctx.showMessage({ key: 'messages.loadBearingDemolished', tone: 'warning' })
      }
    },

    pointerMove() {},

    pointerUp() {},

    keyDown() {
      return false
    },

    cancel() {},

    overlay() {
      return []
    },

    hint() {
      return { key: 'hints.demolish' }
    },
  }
}
