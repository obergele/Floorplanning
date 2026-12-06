import { toPointsAttr, wallPolygon } from '../geometry/wallShape'
import type { Wall } from '../model/types'

export function WallLayer({
  walls,
  demolished,
  newIds,
  selected,
}: {
  /** Standing walls. */
  walls: readonly Wall[]
  /** Base walls demolished in the plan, drawn as dashed outlines. */
  demolished: readonly Wall[]
  /** The plan's own walls, drawn as new construction. Empty in the Structure tab. */
  newIds: ReadonlySet<string>
  selected: ReadonlySet<string>
}) {
  // Demolished walls keep the joints they had, so their outlines match the drawing before removal.
  const before = [...walls, ...demolished]
  return (
    <g className="walls">
      {walls.map((wall) => (
        <polygon
          key={wall.id}
          data-testid="wall"
          data-id={wall.id}
          className={`wall wall--${wall.kind}${newIds.has(wall.id) ? ' wall--new' : ''}${selected.has(wall.id) ? ' is-selected' : ''}`}
          points={toPointsAttr(wallPolygon(wall, walls))}
        />
      ))}
      {demolished.map((wall) => (
        <polygon
          key={wall.id}
          data-testid="demolished-wall"
          data-id={wall.id}
          className="wall wall--demolished"
          points={toPointsAttr(wallPolygon(wall, before))}
        />
      ))}
    </g>
  )
}
