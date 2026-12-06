import { furnitureDefFor } from '../../catalog/furniture'
import { furnitureLabelSize, symbolShapes, type ResolvedShape } from '../../catalog/symbols'
import { interiorPoint } from '../../geometry/polygon'
import { wallPolygon } from '../../geometry/wallShape'
import { formatArea } from '../../i18n/format'
import type { Language } from '../../i18n/language'
import { roomArea, summarizeVariant, unitLabelPoint } from '../../model/areas'
import { findVariant, resolvePlan, variantLayer } from '../../model/layers'
import type {
  Backdrop,
  FurnitureItem,
  Opening,
  Project,
  Room,
  Variant,
  Wall,
} from '../../model/types'
import { openingShapes } from '../../render/openingGeometry'
import {
  ARC_DASH,
  DASH,
  DEMOLISHED,
  FONT_FAMILY,
  FURNITURE_DETAIL,
  FURNITURE_LINE,
  INK,
  LINE,
  NEW_WALL_FILL,
  OPENING_LINE,
  ROOM_FILL_OPACITY,
  ROOM_LINE,
  TEXT,
  UNASSIGNED_FILL,
  WALL_FILL,
} from './style'
import { el, num, pointsAttr, type SvgNode } from './svg'

export interface DrawPlanOptions {
  /**
   * Plan millimetres per paper millimetre: the scale's denominator. Line widths and text sizes
   * are given on paper and multiplied by it.
   */
  unitsPerMm: number
  language: Language
  /** The scan as a data: URL; null leaves the scan out. */
  scanHref: string | null
  /** False leaves out demolished walls and openings (decision 19). */
  includeDemolished: boolean
}

type Attrs = SvgNode['attrs']

const dash = (pattern: readonly number[], u: number): string =>
  pattern.map((part) => num(part * u)).join(' ')

const text = (content: string, x: number, y: number, size: number, extra: Attrs = {}): SvgNode =>
  el(
    'text',
    {
      x,
      y,
      'font-size': size,
      'font-family': FONT_FAMILY,
      fill: INK,
      'text-anchor': 'middle',
      ...extra,
    },
    content,
  )

function scanImage(backdrop: Backdrop | undefined, href: string | null): SvgNode | null {
  if (!backdrop || !href) return null
  const { offset, rotationDeg, mmPerPx } = backdrop
  return el('image', {
    'data-kind': 'scan',
    href,
    x: 0,
    y: 0,
    width: backdrop.widthPx,
    height: backdrop.heightPx,
    opacity: backdrop.opacity,
    preserveAspectRatio: 'none',
    transform: `translate(${offset.x} ${offset.y}) rotate(${rotationDeg}) scale(${mmPerPx})`,
  })
}

const roomShape = (room: Room, colors: ReadonlyMap<string, string>, u: number): SvgNode =>
  el('polygon', {
    'data-kind': 'room',
    'data-id': room.id,
    points: pointsAttr(room.polygon),
    fill: (room.unitId ? colors.get(room.unitId) : undefined) ?? UNASSIGNED_FILL,
    'fill-opacity': ROOM_FILL_OPACITY,
    stroke: ROOM_LINE,
    'stroke-width': LINE.room * u,
  })

function roomLabel(room: Room, u: number, language: Language): SvgNode {
  const at = interiorPoint(room.polygon)
  const size = TEXT.room * u
  return el(
    'g',
    { 'data-kind': 'room-label' },
    text(room.name, at.x, at.y, size),
    text(formatArea(roomArea(room), language), at.x, at.y + size * 1.2, size),
  )
}

function unitLabels(variant: Variant, u: number, language: Language): SvgNode[] {
  return summarizeVariant(variant).units.flatMap(({ unit, area }) => {
    const at = unitLabelPoint(variant, unit.id)
    if (!at) return []
    const size = TEXT.unit * u
    return [
      text(`${unit.name} · ${formatArea(area, language)}`, at.x, at.y - size * 1.6, size, {
        'data-kind': 'unit-label',
        'font-weight': 'bold',
      }),
    ]
  })
}

function shapeNode(shape: ResolvedShape, attrs: Attrs): SvgNode {
  switch (shape.kind) {
    case 'rect':
      return el('rect', {
        x: shape.x,
        y: shape.y,
        width: shape.width,
        height: shape.height,
        rx: shape.r,
        ry: shape.r,
        ...attrs,
      })
    case 'ellipse':
      return el('ellipse', { cx: shape.cx, cy: shape.cy, rx: shape.rx, ry: shape.ry, ...attrs })
    case 'line':
      return el('line', { x1: shape.x1, y1: shape.y1, x2: shape.x2, y2: shape.y2, ...attrs })
  }
}

function furnitureNode(item: FurnitureItem, u: number): SvgNode {
  const { x, y } = item.position
  const shapes = symbolShapes(furnitureDefFor(item.catalogId), item.width, item.depth)
  const size = furnitureLabelSize(item.width, item.depth)
  return el(
    'g',
    { 'data-kind': 'furniture', 'data-id': item.id },
    el(
      'g',
      {
        transform: `translate(${x} ${y}) rotate(${item.rotationDeg}) translate(${-item.width / 2} ${-item.depth / 2})`,
      },
      ...shapes.map((shape, i) =>
        shapeNode(
          shape,
          i === 0
            ? { fill: '#ffffff', stroke: FURNITURE_LINE, 'stroke-width': LINE.furniture * u }
            : { fill: 'none', stroke: FURNITURE_DETAIL, 'stroke-width': LINE.detail * u },
        ),
      ),
    ),
    item.label ? text(item.label, x, y + size * 0.35, size) : null,
  )
}

function openingNode(
  wall: Wall,
  opening: Opening,
  demolished: boolean,
  stroke: string,
  width: number,
  u: number,
): SvgNode {
  const shapes = openingShapes(wall, opening)
  const line: Attrs = {
    fill: 'none',
    stroke,
    'stroke-width': width,
    'stroke-dasharray': demolished ? dash(DASH, u) : undefined,
  }
  const arc = shapes.arc
  return el(
    'g',
    { 'data-kind': demolished ? 'demolished-opening' : 'opening', 'data-id': opening.id },
    el(
      'polygon',
      demolished
        ? { points: pointsAttr(shapes.gap), ...line }
        : { points: pointsAttr(shapes.gap), fill: '#ffffff' },
    ),
    shapes.leaf
      ? el('line', {
          x1: shapes.leaf.from.x,
          y1: shapes.leaf.from.y,
          x2: shapes.leaf.to.x,
          y2: shapes.leaf.to.y,
          ...line,
        })
      : null,
    arc
      ? el('path', {
          d: `M ${num(arc.from.x)} ${num(arc.from.y)} A ${num(arc.radius)} ${num(arc.radius)} 0 0 ${arc.sweep} ${num(arc.to.x)} ${num(arc.to.y)}`,
          ...line,
          'stroke-dasharray': dash(demolished ? DASH : ARC_DASH, u),
        })
      : null,
    ...(shapes.panes ?? []).map((pane) =>
      el('line', { x1: pane.from.x, y1: pane.from.y, x2: pane.to.x, y2: pane.to.y, ...line }),
    ),
  )
}

/**
 * One plan in plan millimetres, drawn like the canvas: scan, rooms, furniture, walls (new ones in
 * teal, demolished ones dashed red), openings (an entrance in its apartment's colour), room
 * labels, and apartment labels. Every element that stands for something carries `data-kind`.
 */
export function drawPlan(project: Project, variantId: string, options: DrawPlanOptions): SvgNode {
  const plan = resolvePlan(project, variantLayer(variantId))
  const variant = findVariant(project, variantId)
  const u = options.unitsPerMm
  const colors = new Map(plan.units.map((unit) => [unit.id, unit.color]))
  const entrances = new Map<string, string>()
  for (const unit of plan.units) {
    for (const id of unit.entranceOpeningIds ?? []) entrances.set(id, unit.color)
  }
  const standing = new Map(plan.walls.map((w) => [w.id, w]))
  // Demolished walls keep the joints they had, as on the canvas.
  const before = [...plan.walls, ...plan.demolishedWalls]
  const anyWall = new Map(before.map((w) => [w.id, w]))
  const demolishedWalls = options.includeDemolished ? plan.demolishedWalls : []

  const openings = plan.openings.flatMap((o) => {
    const wall = standing.get(o.wallId)
    if (!wall) return []
    const entrance = entrances.get(o.id)
    const width = (entrance ? LINE.entrance : LINE.opening) * u
    return [openingNode(wall, o, false, entrance ?? OPENING_LINE, width, u)]
  })
  const demolishedOpenings = (options.includeDemolished ? plan.demolishedOpenings : []).flatMap(
    (o) => {
      const wall = anyWall.get(o.wallId)
      return wall ? [openingNode(wall, o, true, DEMOLISHED, LINE.demolished * u, u)] : []
    },
  )

  return el(
    'g',
    { 'data-plan': variantId },
    scanImage(project.backdrop, options.scanHref),
    el('g', {}, ...plan.rooms.map((room) => roomShape(room, colors, u))),
    el('g', {}, ...plan.furniture.map((item) => furnitureNode(item, u))),
    el(
      'g',
      {},
      ...plan.walls.map((wall) =>
        el('polygon', {
          'data-kind': 'wall',
          'data-id': wall.id,
          points: pointsAttr(wallPolygon(wall, plan.walls)),
          fill: plan.ownWallIds.has(wall.id) ? NEW_WALL_FILL : WALL_FILL[wall.kind],
        }),
      ),
      ...demolishedWalls.map((wall) =>
        el('polygon', {
          'data-kind': 'demolished-wall',
          'data-id': wall.id,
          points: pointsAttr(wallPolygon(wall, before)),
          fill: 'none',
          stroke: DEMOLISHED,
          'stroke-width': LINE.demolished * u,
          'stroke-dasharray': dash(DASH, u),
        }),
      ),
    ),
    el('g', {}, ...openings, ...demolishedOpenings),
    el('g', {}, ...plan.rooms.map((room) => roomLabel(room, u, options.language))),
    el('g', {}, ...(variant ? unitLabels(variant, u, options.language) : [])),
  )
}
