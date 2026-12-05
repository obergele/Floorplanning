import { add, cross, leftNormal, scale, sub, type Point } from '../geometry/vec'
import type { Opening, Wall } from '../model/types'
import { pointAlongWall, wallDirection } from '../model/wallMath'

export interface OpeningShapes {
  /** Covers the wall where the opening is, so the wall fill shows a gap. */
  gap: Point[]
  leaf?: { from: Point; to: Point }
  arc?: { from: Point; to: Point; radius: number; sweep: 0 | 1 }
  panes?: { from: Point; to: Point }[]
}

export function openingShapes(wall: Wall, opening: Opening): OpeningShapes {
  const normal = leftNormal(wallDirection(wall))
  const start = pointAlongWall(wall, opening.offset)
  const end = pointAlongWall(wall, opening.offset + opening.width)
  const reach = scale(normal, wall.thickness / 2 + 5)
  const gap = [add(start, reach), add(end, reach), sub(end, reach), sub(start, reach)]

  if (opening.kind === 'door') {
    const hinge = opening.hinge === 'a' ? start : end
    const closing = opening.hinge === 'a' ? end : start
    const side = opening.swing === 'left' ? normal : scale(normal, -1)
    const leafEnd = add(hinge, scale(side, opening.width))
    // SVG's sweep flag 1 draws clockwise on screen, which is a positive cross product with y down.
    const sweep = cross(sub(leafEnd, hinge), sub(closing, hinge)) > 0 ? 1 : 0
    return {
      gap,
      leaf: { from: hinge, to: leafEnd },
      arc: { from: leafEnd, to: closing, radius: opening.width, sweep },
    }
  }

  if (opening.kind === 'window') {
    const pane = scale(normal, wall.thickness / 4)
    return {
      gap,
      panes: [
        { from: add(start, pane), to: add(end, pane) },
        { from: sub(start, pane), to: sub(end, pane) },
      ],
    }
  }

  return { gap }
}
