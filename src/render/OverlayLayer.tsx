import { lerp, distance } from '../geometry/vec'
import { toPointsAttr, wallPolygon } from '../geometry/wallShape'
import { formatLength } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import { FurnitureSymbol } from './FurnitureLayer'
import type { OverlayShape } from './overlay'

export function OverlayLayer({ shapes, zoom }: { shapes: readonly OverlayShape[]; zoom: number }) {
  const language = useLanguage()
  const px = 1 / zoom // one screen pixel in plan units
  return (
    <g className="overlay">
      {shapes.map((shape, i) => {
        switch (shape.kind) {
          case 'previewWall':
            return (
              <polygon
                key={i}
                className="overlay-wall"
                points={toPointsAttr(
                  wallPolygon(
                    { id: 'preview', a: shape.a, b: shape.b, thickness: shape.thickness },
                    [],
                  ),
                )}
              />
            )
          case 'guide':
            return (
              <line
                key={i}
                className="overlay-guide"
                x1={shape.from.x}
                y1={shape.from.y}
                x2={shape.to.x}
                y2={shape.to.y}
              />
            )
          case 'snap':
            return (
              <circle key={i} className="overlay-snap" cx={shape.at.x} cy={shape.at.y} r={5 * px} />
            )
          case 'handle':
            return (
              <rect
                key={i}
                className="overlay-handle"
                x={shape.at.x - 4 * px}
                y={shape.at.y - 4 * px}
                width={8 * px}
                height={8 * px}
              />
            )
          case 'box':
            return (
              <rect
                key={i}
                className="overlay-box"
                x={Math.min(shape.from.x, shape.to.x)}
                y={Math.min(shape.from.y, shape.to.y)}
                width={Math.abs(shape.to.x - shape.from.x)}
                height={Math.abs(shape.to.y - shape.from.y)}
              />
            )
          case 'measure':
            return (
              <g key={i}>
                <line
                  className="overlay-measure"
                  x1={shape.from.x}
                  y1={shape.from.y}
                  x2={shape.to.x}
                  y2={shape.to.y}
                />
                <circle
                  className="overlay-measure-end"
                  cx={shape.from.x}
                  cy={shape.from.y}
                  r={4 * px}
                />
                <circle
                  className="overlay-measure-end"
                  cx={shape.to.x}
                  cy={shape.to.y}
                  r={4 * px}
                />
              </g>
            )
          case 'previewRoom':
            return shape.points.length >= 3 ? (
              <polygon key={i} className="overlay-room" points={toPointsAttr(shape.points)} />
            ) : (
              <polyline key={i} className="overlay-room" points={toPointsAttr(shape.points)} />
            )
          case 'previewFurniture':
            return (
              <FurnitureSymbol
                key={i}
                item={shape}
                className="furniture-item furniture-item--ghost"
              />
            )
          case 'rotateHandle':
            return (
              <g key={i}>
                <line
                  className="overlay-rotate-stem"
                  x1={shape.from.x}
                  y1={shape.from.y}
                  x2={shape.at.x}
                  y2={shape.at.y}
                />
                <circle
                  className="overlay-rotate-handle"
                  cx={shape.at.x}
                  cy={shape.at.y}
                  r={5 * px}
                />
              </g>
            )
          case 'dimension': {
            const mid = lerp(shape.from, shape.to, 0.5)
            return (
              <text
                key={i}
                className="overlay-label"
                x={mid.x}
                y={mid.y - 10 * px}
                fontSize={12 * px}
                textAnchor="middle"
              >
                {formatLength(distance(shape.from, shape.to), language)}
              </text>
            )
          }
        }
      })}
    </g>
  )
}
