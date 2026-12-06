import { boxCorners } from '../geometry/orientedBox'
import { backdropCorners } from '../model/backdrop'
import { furnitureBox } from '../model/furniture'
import type { Point, Project } from '../model/types'
import type { Viewport } from '../store/types'

export const MIN_ZOOM = 0.002
export const MAX_ZOOM = 2

/** Millimetres covered by one CSS pixel (96 per inch); used to express zoom as a drawing scale. */
export const MM_PER_CSS_PX = 25.4 / 96

export interface Size {
  width: number
  height: number
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

export const screenToModel = (v: Viewport, s: Point): Point => ({
  x: (s.x - v.panX) / v.zoom,
  y: (s.y - v.panY) / v.zoom,
})

export const modelToScreen = (v: Viewport, p: Point): Point => ({
  x: p.x * v.zoom + v.panX,
  y: p.y * v.zoom + v.panY,
})

/** Zooms by `factor` while the plan point under screen point `s` stays put. */
export function zoomAt(v: Viewport, factor: number, s: Point): Viewport {
  const zoom = clampZoom(v.zoom * factor)
  const anchor = screenToModel(v, s)
  return { zoom, panX: s.x - anchor.x * zoom, panY: s.y - anchor.y * zoom }
}

export function projectBounds(project: Project): Bounds | null {
  const points: Point[] = project.base.walls.flatMap((w) => [w.a, w.b])
  for (const variant of project.variants) {
    points.push(...variant.walls.flatMap((w) => [w.a, w.b]))
    points.push(...variant.rooms.flatMap((r) => r.polygon))
    for (const item of variant.furniture) points.push(...boxCorners(furnitureBox(item)))
  }
  if (project.backdrop) points.push(...backdropCorners(project.backdrop))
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

export function fitBounds(bounds: Bounds | null, size: Size, padding = 48): Viewport {
  if (!bounds || size.width <= 0 || size.height <= 0) {
    return { zoom: 0.05, panX: size.width / 2, panY: size.height / 2 }
  }
  const width = Math.max(bounds.maxX - bounds.minX, 1000)
  const height = Math.max(bounds.maxY - bounds.minY, 1000)
  const zoom = clampZoom(
    Math.min((size.width - 2 * padding) / width, (size.height - 2 * padding) / height),
  )
  const cx = (bounds.minX + bounds.maxX) / 2
  const cy = (bounds.minY + bounds.maxY) / 2
  return { zoom, panX: size.width / 2 - cx * zoom, panY: size.height / 2 - cy * zoom }
}

export const scaleDenominator = (zoom: number): number => Math.round(1 / (zoom * MM_PER_CSS_PX))

/** Zooms to a drawing scale such as 1:100, keeping the centre of the view in place. */
export function zoomToScale(v: Viewport, denominator: number, size: Size): Viewport {
  const target = 1 / (denominator * MM_PER_CSS_PX)
  return zoomAt(v, target / v.zoom, { x: size.width / 2, y: size.height / 2 })
}
