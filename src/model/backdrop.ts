import {
  add,
  angleOf,
  distance,
  rotate,
  rotateAround,
  roundPoint,
  scale,
  sub,
  type Point,
} from '../geometry/vec'
import { DEFAULT_BACKDROP_OPACITY, INITIAL_BACKDROP_WIDTH_MM } from './defaults'
import { fail, ok, type ModelResult } from './result'
import type { Backdrop, BackdropSource, Project } from './types'

export interface BackdropImage {
  imageId: string
  widthPx: number
  heightPx: number
  source: BackdropSource
}

/** Adds or replaces the scan. A replaced scan must be calibrated again; walls stay where they are. */
export function setBackdrop(project: Project, image: BackdropImage): Project {
  return {
    ...project,
    backdrop: {
      ...image,
      mmPerPx: INITIAL_BACKDROP_WIDTH_MM / image.widthPx,
      rotationDeg: 0,
      offset: { x: 0, y: 0 },
      opacity: DEFAULT_BACKDROP_OPACITY,
      visible: true,
      calibrated: false,
    },
  }
}

export function backdropToModel(backdrop: Backdrop, px: Point): Point {
  return add(backdrop.offset, rotate(scale(px, backdrop.mmPerPx), backdrop.rotationDeg))
}

export function backdropCorners(backdrop: Backdrop): Point[] {
  const { widthPx: w, heightPx: h } = backdrop
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ].map((px) => backdropToModel(backdrop, px))
}

const withBackdrop = (project: Project, backdrop: Backdrop): Project => ({ ...project, backdrop })

/** Scales the scan around p1 so that the distance p1–p2 becomes `realLengthMm`. */
export function calibrateBackdrop(
  project: Project,
  p1: Point,
  p2: Point,
  realLengthMm: number,
): ModelResult {
  const backdrop = project.backdrop
  if (!backdrop) return fail('unknownElement')
  if (!Number.isFinite(realLengthMm) || realLengthMm <= 0) return fail('invalidValue')
  const measured = distance(p1, p2)
  if (measured < 1) return fail('calibrationTooShort')
  const k = realLengthMm / measured
  return ok(
    withBackdrop(project, {
      ...backdrop,
      mmPerPx: backdrop.mmPerPx * k,
      offset: roundPoint(add(p1, scale(sub(backdrop.offset, p1), k))),
      calibrated: true,
    }),
  )
}

/** Rotates the scan around p1 so the line p1–p2 becomes level or upright, whichever is nearer. */
export function straightenBackdrop(project: Project, p1: Point, p2: Point): ModelResult {
  const backdrop = project.backdrop
  if (!backdrop) return fail('unknownElement')
  if (distance(p1, p2) < 1) return fail('calibrationTooShort')
  const angle = angleOf(sub(p2, p1))
  const delta = Math.round(angle / 90) * 90 - angle
  return ok(
    withBackdrop(project, {
      ...backdrop,
      rotationDeg: (((backdrop.rotationDeg + delta) % 360) + 360) % 360,
      offset: roundPoint(rotateAround(backdrop.offset, p1, delta)),
    }),
  )
}

export function updateBackdropDisplay(
  project: Project,
  patch: { opacity?: number; visible?: boolean },
): ModelResult {
  const backdrop = project.backdrop
  if (!backdrop) return fail('unknownElement')
  const { opacity } = patch
  if (opacity !== undefined && (!Number.isFinite(opacity) || opacity < 0 || opacity > 1)) {
    return fail('invalidValue')
  }
  return ok(
    withBackdrop(project, {
      ...backdrop,
      opacity: opacity ?? backdrop.opacity,
      visible: patch.visible ?? backdrop.visible,
    }),
  )
}
