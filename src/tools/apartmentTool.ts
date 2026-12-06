import { findVariant } from '../model/layers'
import { hitTestOpening } from '../model/openings'
import { findRoomAt } from '../model/rooms'
import type { Unit } from '../model/types'
import { toggleRoomInUnit, updateUnit } from '../model/units'
import { variantIdOf } from './shared'
import { HIT_TOLERANCE_PX, pxToModel, type Tool, type ToolContext } from './types'

interface ActiveUnit {
  variantId: string
  unit: Unit
}

/** The active apartment, if the tab is a plan and the apartment still exists in it. */
function activeUnit(ctx: ToolContext): ActiveUnit | null {
  const variantId = variantIdOf(ctx)
  const unitId = ctx.activeUnitId
  if (!variantId || unitId === null) return null
  const unit = findVariant(ctx.project, variantId)?.units.find((u) => u.id === unitId)
  return unit ? { variantId, unit } : null
}

/**
 * Builds the active apartment: a click on a room adds it, or removes it if it already belongs to
 * the apartment; a click on a door makes it the entrance, or clears the entrance if it already is.
 */
export function createApartmentTool(): Tool {
  return {
    id: 'apartment',

    pointerDown(e, ctx) {
      const active = activeUnit(ctx)
      if (!active) {
        ctx.showMessage({ key: 'hints.apartmentNone', tone: 'error' })
        return
      }
      const { variantId, unit } = active
      const tolerance = pxToModel(HIT_TOLERANCE_PX, ctx.zoom)
      const opening = hitTestOpening(ctx.project, e.point, tolerance, ctx.layer)
      if (opening) {
        // Windows and passages are refused by the model with errors.notADoor.
        const clear = unit.entranceOpeningId === opening.id
        const applied = ctx.apply((p) =>
          updateUnit(p, variantId, unit.id, { entranceOpeningId: clear ? null : opening.id }),
        )
        if (applied && !clear) {
          ctx.showMessage({
            key: 'messages.entranceSet',
            tone: 'info',
            params: { name: unit.name },
          })
        }
        return
      }
      const rooms = findVariant(ctx.project, variantId)?.rooms ?? []
      const room = findRoomAt(rooms, e.point)
      if (room) ctx.apply((p) => toggleRoomInUnit(p, variantId, room.id, unit.id))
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

    hint(ctx) {
      const active = activeUnit(ctx)
      return active
        ? { key: 'hints.apartment', params: { name: active.unit.name } }
        : { key: 'hints.apartmentNone' }
    },
  }
}
