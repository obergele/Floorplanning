import { toPointsAttr, wallPolygon } from '../geometry/wallShape'
import type { Wall } from '../model/types'

export function WallLayer({
  walls,
  selected,
}: {
  walls: readonly Wall[]
  selected: ReadonlySet<string>
}) {
  return (
    <g className="walls">
      {walls.map((wall) => (
        <polygon
          key={wall.id}
          data-testid="wall"
          data-id={wall.id}
          className={`wall wall--${wall.kind}${selected.has(wall.id) ? ' is-selected' : ''}`}
          points={toPointsAttr(wallPolygon(wall, walls))}
        />
      ))}
    </g>
  )
}
