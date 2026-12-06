import { interiorPoint } from '../geometry/polygon'
import { toPointsAttr } from '../geometry/wallShape'
import { formatArea } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import { roomArea } from '../model/areas'
import type { Room, Unit } from '../model/types'

/** Fill of rooms that belong to no apartment. */
const UNASSIGNED_FILL = '#94a3b8'
const FILL_OPACITY = 0.25

/** Room floors, filled with their apartment's colour. Drawn under furniture and walls. */
export function RoomLayer({
  rooms,
  units,
  selected,
}: {
  rooms: readonly Room[]
  units: readonly Unit[]
  selected: ReadonlySet<string>
}) {
  const colors = new Map(units.map((u) => [u.id, u.color]))
  return (
    <g className="rooms">
      {rooms.map((room) => (
        <polygon
          key={room.id}
          data-testid="room"
          data-id={room.id}
          className={`room${selected.has(room.id) ? ' is-selected' : ''}`}
          points={toPointsAttr(room.polygon)}
          fill={(room.unitId ? colors.get(room.unitId) : undefined) ?? UNASSIGNED_FILL}
          fillOpacity={FILL_OPACITY}
        />
      ))}
    </g>
  )
}

/** Each room's name and area, drawn above furniture and walls so they stay readable. */
export function RoomLabelLayer({ rooms, zoom }: { rooms: readonly Room[]; zoom: number }) {
  const language = useLanguage()
  const px = 1 / zoom // one screen pixel in plan units
  return (
    <g className="room-labels">
      {rooms.map((room) => {
        const center = interiorPoint(room.polygon)
        return (
          <text
            key={room.id}
            data-testid="room-label"
            className="room-label"
            x={center.x}
            y={center.y}
            fontSize={12 * px}
            textAnchor="middle"
          >
            <tspan x={center.x}>{room.name}</tspan>
            <tspan x={center.x} dy={14 * px}>
              {formatArea(roomArea(room), language)}
            </tspan>
          </text>
        )
      })}
    </g>
  )
}
