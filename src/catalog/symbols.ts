import type { FurnitureDef } from './furniture'

/** A symbol shape in box-local millimetres (origin at the back-left corner, y toward the front). */
export type ResolvedShape =
  | { kind: 'rect'; x: number; y: number; width: number; height: number; r: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }

/** A corner radius that fits the rectangle. */
const fitRadius = (r: number, width: number, height: number): number =>
  Math.max(0, Math.min(r, width / 2, height / 2))

/** The item's outline (always first) and its details, for an item of the given size. */
export function symbolShapes(def: FurnitureDef, width: number, depth: number): ResolvedShape[] {
  const outline: ResolvedShape = {
    kind: 'rect',
    x: 0,
    y: 0,
    width,
    height: depth,
    r: fitRadius(def.radius ?? 0, width, depth),
  }
  const details = def.details.map((s): ResolvedShape => {
    switch (s.kind) {
      case 'rect': {
        const w = s.w * width
        const h = s.h * depth
        return {
          kind: 'rect',
          x: s.x * width,
          y: s.y * depth,
          width: w,
          height: h,
          r: fitRadius(s.r ?? 0, w, h),
        }
      }
      case 'ellipse':
        return {
          kind: 'ellipse',
          cx: s.cx * width,
          cy: s.cy * depth,
          rx: s.rx * width,
          ry: s.ry * depth,
        }
      case 'line':
        return {
          kind: 'line',
          x1: s.x1 * width,
          y1: s.y1 * depth,
          x2: s.x2 * width,
          y2: s.y2 * depth,
        }
    }
  })
  return [outline, ...details]
}

/** Text height of an item's label, mm: a fifth of its shorter side, between 80 and 200 mm. */
export const furnitureLabelSize = (width: number, depth: number): number =>
  Math.min(200, Math.max(80, Math.min(width, depth) / 5))
