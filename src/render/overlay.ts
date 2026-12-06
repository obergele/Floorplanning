import type { SnapGuide } from '../geometry/snap'
import type { Point } from '../geometry/vec'

/** Temporary drawing aids supplied by the active tool, in plan coordinates. */
export type OverlayShape =
  | { kind: 'previewWall'; a: Point; b: Point; thickness: number }
  | { kind: 'guide'; from: Point; to: Point }
  | { kind: 'snap'; at: Point }
  | { kind: 'dimension'; from: Point; to: Point }
  | {
      kind: 'previewFurniture'
      catalogId: string
      position: Point
      rotationDeg: number
      width: number
      depth: number
    }
  | { kind: 'rotateHandle'; from: Point; at: Point }
  | { kind: 'measure'; from: Point; to: Point }
  | { kind: 'box'; from: Point; to: Point }
  | { kind: 'handle'; at: Point }
  | { kind: 'previewRoom'; points: Point[] }

export const guidesToOverlay = (guides: readonly SnapGuide[]): OverlayShape[] =>
  guides.map((g) =>
    g.kind === 'point' ? { kind: 'snap', at: g.at } : { kind: 'guide', from: g.from, to: g.to },
  )
