import { memo } from 'react'
import { furnitureDefFor } from '../catalog/furniture'
import { furnitureLabelSize, symbolShapes, type ResolvedShape } from '../catalog/symbols'
import type { FurnitureItem } from '../model/types'

/** One shape of a furniture symbol, in box-local millimetres. */
export function SymbolShapeElement({
  shape,
  className,
}: {
  shape: ResolvedShape
  className: string
}) {
  switch (shape.kind) {
    case 'rect':
      return (
        <rect
          className={className}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={shape.r}
          ry={shape.r}
        />
      )
    case 'ellipse':
      return (
        <ellipse className={className} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} />
      )
    case 'line':
      return <line className={className} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} />
  }
}

/** What drawing an item needs: a stored item, or an item about to be placed. */
export type FurnitureLook = Pick<
  FurnitureItem,
  'catalogId' | 'position' | 'rotationDeg' | 'width' | 'depth' | 'label'
>

/**
 * An item's symbol, turned and placed in the plan, with its label kept upright at the centre.
 * Memoised: while one item is dragged, the others keep their identity and are not drawn again.
 */
export const FurnitureSymbol = memo(function FurnitureSymbol({
  item,
  className,
  testId,
  id,
}: {
  item: FurnitureLook
  className: string
  testId?: string
  id?: string
}) {
  const { x, y } = item.position
  const shapes = symbolShapes(furnitureDefFor(item.catalogId), item.width, item.depth)
  const size = furnitureLabelSize(item.width, item.depth)
  return (
    <g data-testid={testId} data-id={id} className={className}>
      <g
        transform={`translate(${x} ${y}) rotate(${item.rotationDeg}) translate(${-item.width / 2} ${-item.depth / 2})`}
      >
        {shapes.map((shape, i) => (
          <SymbolShapeElement
            key={i}
            shape={shape}
            className={i === 0 ? 'furniture-outline' : 'furniture-detail'}
          />
        ))}
      </g>
      {item.label && (
        <text
          className="furniture-label"
          x={x}
          y={y + size * 0.35}
          fontSize={size}
          textAnchor="middle"
        >
          {item.label}
        </text>
      )}
    </g>
  )
})

/**
 * The plan's furniture. Memoised on the item list and the selection, which keep their identity
 * while the view pans and zooms, so 300 items do not slow panning down (spec §13).
 */
export const FurnitureLayer = memo(function FurnitureLayer({
  items,
  selection,
}: {
  items: readonly FurnitureItem[]
  selection: readonly string[]
}) {
  const selected = new Set(selection)
  return (
    <g className="furniture">
      {items.map((item) => (
        <FurnitureSymbol
          key={item.id}
          item={item}
          id={item.id}
          testId="furniture"
          className={`furniture-item${selected.has(item.id) ? ' is-selected' : ''}`}
        />
      ))}
    </g>
  )
})
