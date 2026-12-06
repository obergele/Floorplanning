import { findFurnitureDef, type FurnitureDef } from '../catalog/furniture'
import type { Point } from '../geometry/vec'
import i18n from '../i18n'
import { addFurniture } from '../model/furniture'
import { newId as defaultNewId, type IdGen } from '../model/ids'
import { furniturePose, selectionKeyDown, variantIdOf } from './shared'
import type { Tool, ToolContext } from './types'

/**
 * Adds an item of the catalog to the plan being edited, landing as furniturePose decides, at its
 * default size, and selects it. False in the Structure tab, for an unknown catalog id, or if the
 * model refuses.
 */
export function placeFurniture(
  ctx: ToolContext,
  catalogId: string,
  point: Point,
  rotationDeg: number,
  altKey: boolean,
  newId: IdGen = defaultNewId,
): boolean {
  const variantId = variantIdOf(ctx)
  const def = findFurnitureDef(catalogId)
  if (!variantId || !def) return false
  const pose = furniturePose(ctx, point, rotationDeg, def.depth, altKey)
  const id = newId()
  const placed = ctx.apply((p) =>
    addFurniture(
      p,
      variantId,
      {
        catalogId,
        position: pose.center,
        rotationDeg: pose.rotationDeg,
        width: def.width,
        depth: def.depth,
      },
      () => id,
    ),
  )
  if (placed) ctx.setSelection([id])
  return placed
}

/**
 * Places the item armed in the furniture library where the plan is clicked. R turns the next item
 * a quarter turn; Esc disarms the library. With nothing armed, R and Delete edit the selection.
 */
export function createFurnitureTool(newId: IdGen = defaultNewId): Tool {
  let cursor: { point: Point; altKey: boolean } | null = null
  /** The turn given with R, used where no wall turns the item. */
  let rotationDeg = 0

  const armed = (ctx: ToolContext): FurnitureDef | null =>
    ctx.armedFurniture === null ? null : (findFurnitureDef(ctx.armedFurniture) ?? null)

  return {
    id: 'furniture',

    pointerDown(e, ctx) {
      if (!variantIdOf(ctx)) return
      const def = armed(ctx)
      if (!def) {
        ctx.showMessage({ key: 'hints.furniturePick', tone: 'error' })
        return
      }
      placeFurniture(ctx, def.id, e.point, rotationDeg, e.altKey, newId)
    },

    pointerMove(e) {
      cursor = { point: e.point, altKey: e.altKey }
    },

    pointerUp() {},

    keyDown(e, ctx) {
      // With nothing armed, R and Delete act on the selection, as in the Select tool.
      if (!armed(ctx)) return selectionKeyDown(e, ctx)
      if (e.key === 'r' || e.key === 'R') {
        rotationDeg = (rotationDeg + 90) % 360
        return true
      }
      if (e.key === 'Escape') {
        ctx.armFurniture(null)
        return true
      }
      return false
    },

    cancel() {
      cursor = null
    },

    overlay(ctx) {
      const def = armed(ctx)
      if (!def || !cursor || !variantIdOf(ctx)) return []
      const pose = furniturePose(ctx, cursor.point, rotationDeg, def.depth, cursor.altKey)
      return [
        {
          kind: 'previewFurniture',
          catalogId: def.id,
          position: pose.center,
          rotationDeg: pose.rotationDeg,
          width: def.width,
          depth: def.depth,
        },
      ]
    },

    hint(ctx) {
      const def = armed(ctx)
      return def
        ? { key: 'hints.furniturePlace', params: { name: i18n.t(`furniture.items.${def.id}`) } }
        : { key: 'hints.furniturePick' }
    },
  }
}
