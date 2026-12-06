import { toPointsAttr } from '../geometry/wallShape'
import type { Opening, Wall } from '../model/types'
import { openingShapes, type OpeningShapes } from './openingGeometry'

function OpeningParts({ shapes }: { shapes: OpeningShapes }) {
  return (
    <>
      <polygon className="opening-gap" points={toPointsAttr(shapes.gap)} />
      {shapes.leaf && (
        <line
          className="opening-leaf"
          x1={shapes.leaf.from.x}
          y1={shapes.leaf.from.y}
          x2={shapes.leaf.to.x}
          y2={shapes.leaf.to.y}
        />
      )}
      {shapes.arc && (
        <path
          className="opening-arc"
          d={`M ${shapes.arc.from.x} ${shapes.arc.from.y} A ${shapes.arc.radius} ${shapes.arc.radius} 0 0 ${shapes.arc.sweep} ${shapes.arc.to.x} ${shapes.arc.to.y}`}
        />
      )}
      {shapes.panes?.map((pane, i) => (
        <line
          key={i}
          className="opening-pane"
          x1={pane.from.x}
          y1={pane.from.y}
          x2={pane.to.x}
          y2={pane.to.y}
        />
      ))}
    </>
  )
}

export function OpeningLayer({
  walls,
  openings,
  demolished,
  selected,
  entrances,
  wallsHidden = false,
}: {
  /** Every wall an opening may sit on, standing or demolished. */
  walls: readonly Wall[]
  /** Standing openings. */
  openings: readonly Opening[]
  /** Openings demolished in the plan, or whose wall is. */
  demolished: readonly Opening[]
  selected: ReadonlySet<string>
  /** Opening id → colour of the apartment whose entrance it is. */
  entrances: ReadonlyMap<string, string>
  /** The walls are not drawn: gaps get no fill, so the scan under them shows. */
  wallsHidden?: boolean
}) {
  const wallsById = new Map(walls.map((w) => [w.id, w]))
  return (
    <g className={wallsHidden ? 'openings openings--walls-hidden' : 'openings'}>
      {openings.map((opening) => {
        const wall = wallsById.get(opening.wallId)
        if (!wall) return null
        const entrance = entrances.get(opening.id)
        return (
          <g
            key={opening.id}
            data-testid="opening"
            data-id={opening.id}
            className={`opening opening--${opening.kind}${entrance ? ' is-entrance' : ''}${selected.has(opening.id) ? ' is-selected' : ''}`}
            stroke={entrance}
          >
            <OpeningParts shapes={openingShapes(wall, opening)} />
          </g>
        )
      })}
      {demolished.map((opening) => {
        const wall = wallsById.get(opening.wallId)
        if (!wall) return null
        return (
          <g
            key={opening.id}
            data-testid="demolished-opening"
            data-id={opening.id}
            className={`opening opening--${opening.kind} opening--demolished`}
          >
            <OpeningParts shapes={openingShapes(wall, opening)} />
          </g>
        )
      })}
    </g>
  )
}
