import { intersectLines, projectOnLine } from './segment'
import { add, distance, pointsEqual, rotate, roundPoint, type Point } from './vec'

export interface SnapSegment {
  a: Point
  b: Point
}

export interface SnapOptions {
  segments: readonly SnapSegment[]
  anchor?: Point
  tolerance: number
  enabled: boolean
}

export type SnapGuide = { kind: 'point'; at: Point } | { kind: 'line'; from: Point; to: Point }

export interface SnapResult {
  point: Point
  guides: SnapGuide[]
}

interface Constraint {
  a: Point
  b: Point
  guideFrom: Point
  distance: number
}

/** Lines through the anchor. Each line covers both directions, so 4 lines give 8 directions. */
const ANGLES = [0, 45, 90, 135]

export function snapPoint(raw: Point, options: SnapOptions): SnapResult {
  if (!options.enabled) return { point: roundPoint(raw), guides: [] }
  const { segments, anchor, tolerance } = options

  const endpoint = nearestEndpoint(raw, segments, tolerance)
  if (endpoint) return { point: endpoint, guides: [{ kind: 'point', at: endpoint }] }

  const constraints: Constraint[] = []
  if (anchor) {
    for (const degrees of ANGLES) {
      const b = add(anchor, rotate({ x: 1000, y: 0 }, degrees))
      const d = distance(raw, projectOnLine(raw, anchor, b).point)
      if (d <= tolerance) constraints.push({ a: anchor, b, guideFrom: anchor, distance: d })
    }
  }
  for (const seg of segments) {
    if (pointsEqual(seg.a, seg.b)) continue
    const foot = projectOnLine(raw, seg.a, seg.b).point
    const d = distance(raw, foot)
    if (d > tolerance) continue
    const guideFrom = distance(foot, seg.a) <= distance(foot, seg.b) ? seg.a : seg.b
    constraints.push({ a: seg.a, b: seg.b, guideFrom, distance: d })
  }
  constraints.sort((p, q) => p.distance - q.distance)

  const crossing = bestCrossing(raw, constraints.slice(0, 6), tolerance)
  if (crossing) return crossing

  const best = constraints[0]
  if (!best) return { point: roundPoint(raw), guides: [] }
  const point = roundPoint(projectOnLine(raw, best.a, best.b).point)
  return { point, guides: [{ kind: 'line', from: best.guideFrom, to: point }] }
}

function nearestEndpoint(
  raw: Point,
  segments: readonly SnapSegment[],
  tolerance: number,
): Point | null {
  let best: Point | null = null
  let bestDistance = tolerance
  for (const seg of segments) {
    for (const p of [seg.a, seg.b]) {
      const d = distance(raw, p)
      if (d <= bestDistance) {
        best = p
        bestDistance = d
      }
    }
  }
  return best
}

function bestCrossing(
  raw: Point,
  constraints: readonly Constraint[],
  tolerance: number,
): SnapResult | null {
  let best: SnapResult | null = null
  let bestDistance = Infinity
  for (let i = 0; i < constraints.length; i++) {
    for (let j = i + 1; j < constraints.length; j++) {
      const c1 = constraints[i]
      const c2 = constraints[j]
      const x = intersectLines(c1.a, c1.b, c2.a, c2.b)
      if (!x) continue
      const d = distance(raw, x)
      if (d > tolerance || d >= bestDistance) continue
      const point = roundPoint(x)
      bestDistance = d
      best = {
        point,
        guides: [
          { kind: 'line', from: c1.guideFrom, to: point },
          { kind: 'line', from: c2.guideFrom, to: point },
        ],
      }
    }
  }
  return best
}
