import type { Rect } from '../../geometry/hitTest'
import { boxCorners } from '../../geometry/orientedBox'
import { add, sub, type Point } from '../../geometry/vec'
import { wallPolygon } from '../../geometry/wallShape'
import { backdropCorners } from '../../model/backdrop'
import { furnitureBox } from '../../model/furniture'
import { resolvePlan, variantLayer } from '../../model/layers'
import type { Opening, Project, Wall } from '../../model/types'
import { openingShapes } from '../../render/openingGeometry'

/**
 * How far a door reaches out of its wall: the end of its leaf and the far corner of the square
 * that holds its quarter arc. Windows and passages stay inside the wall.
 */
function swingCorners(wall: Wall | undefined, opening: Opening): Point[] {
  if (!wall) return []
  const { leaf, arc } = openingShapes(wall, opening)
  if (!leaf || !arc) return []
  return [leaf.to, add(arc.to, sub(leaf.to, leaf.from))]
}

/**
 * The area exported plans cover: the footprints of their standing and demolished walls, the
 * swings of the doors drawn on them, their rooms and furniture, and the scan if it is included.
 * Demolished walls and openings count only when `includeDemolished` is true.
 * Null when there is nothing to draw.
 */
export function exportBounds(
  project: Project,
  variantIds: readonly string[],
  includeScan: boolean,
  includeDemolished: boolean,
): Rect | null {
  const points: Point[] = []
  for (const variantId of variantIds) {
    const plan = resolvePlan(project, variantLayer(variantId))
    const walls = [...plan.walls, ...plan.demolishedWalls]
    // As drawPlan draws them: standing walls join only standing walls, demolished ones any wall.
    for (const wall of plan.walls) points.push(...wallPolygon(wall, plan.walls))
    if (includeDemolished) {
      for (const wall of plan.demolishedWalls) points.push(...wallPolygon(wall, walls))
    }
    // The openings drawPlan draws: standing ones on standing walls, demolished ones on any wall.
    const standing = new Map(plan.walls.map((w) => [w.id, w]))
    const anyWall = new Map(walls.map((w) => [w.id, w]))
    for (const o of plan.openings) points.push(...swingCorners(standing.get(o.wallId), o))
    if (includeDemolished) {
      for (const o of plan.demolishedOpenings)
        points.push(...swingCorners(anyWall.get(o.wallId), o))
    }
    for (const room of plan.rooms) points.push(...room.polygon)
    for (const item of plan.furniture) points.push(...boxCorners(furnitureBox(item)))
  }
  if (includeScan && project.backdrop) points.push(...backdropCorners(project.backdrop))
  if (points.length === 0) return null
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  }
}
