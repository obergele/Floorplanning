import { toPointsAttr } from '../geometry/wallShape'
import type { Opening, Wall } from '../model/types'
import { openingShapes } from './openingGeometry'

export function OpeningLayer({
  walls,
  openings,
  selected,
}: {
  walls: readonly Wall[]
  openings: readonly Opening[]
  selected: ReadonlySet<string>
}) {
  const wallsById = new Map(walls.map((w) => [w.id, w]))
  return (
    <g className="openings">
      {openings.map((opening) => {
        const wall = wallsById.get(opening.wallId)
        if (!wall) return null
        const s = openingShapes(wall, opening)
        return (
          <g
            key={opening.id}
            data-testid="opening"
            data-id={opening.id}
            className={`opening opening--${opening.kind}${selected.has(opening.id) ? ' is-selected' : ''}`}
          >
            <polygon className="opening-gap" points={toPointsAttr(s.gap)} />
            {s.leaf && (
              <line
                className="opening-leaf"
                x1={s.leaf.from.x}
                y1={s.leaf.from.y}
                x2={s.leaf.to.x}
                y2={s.leaf.to.y}
              />
            )}
            {s.arc && (
              <path
                className="opening-arc"
                d={`M ${s.arc.from.x} ${s.arc.from.y} A ${s.arc.radius} ${s.arc.radius} 0 0 ${s.arc.sweep} ${s.arc.to.x} ${s.arc.to.y}`}
              />
            )}
            {s.panes?.map((pane, i) => (
              <line
                key={i}
                className="opening-pane"
                x1={pane.from.x}
                y1={pane.from.y}
                x2={pane.to.x}
                y2={pane.to.y}
              />
            ))}
          </g>
        )
      })}
    </g>
  )
}
