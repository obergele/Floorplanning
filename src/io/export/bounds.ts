import type { Rect } from '../../geometry/hitTest'
import { boxCorners } from '../../geometry/orientedBox'
import type { Point } from '../../geometry/vec'
import { wallPolygon } from '../../geometry/wallShape'
import { backdropCorners } from '../../model/backdrop'
import { furnitureBox } from '../../model/furniture'
import { resolvePlan, variantLayer } from '../../model/layers'
import type { Project } from '../../model/types'

/**
 * The area exported plans cover: the footprints of their standing and demolished walls, their
 * rooms and furniture, and the scan if it is included. Null when there is nothing to draw.
 */
export function exportBounds(
  project: Project,
  variantIds: readonly string[],
  includeScan: boolean,
): Rect | null {
  const points: Point[] = []
  for (const variantId of variantIds) {
    const plan = resolvePlan(project, variantLayer(variantId))
    const walls = [...plan.walls, ...plan.demolishedWalls]
    for (const wall of walls) points.push(...wallPolygon(wall, walls))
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
