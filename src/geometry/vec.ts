/** Plan lengths are millimetres. */
export type Mm = number

export interface Point {
  x: number
  y: number
}

const RAD = Math.PI / 180

/** Math.round without producing -0, so that rounded points compare and serialise cleanly. */
const round = (v: number): number => Math.round(v) || 0

export const add = (p: Point, q: Point): Point => ({ x: p.x + q.x, y: p.y + q.y })
export const sub = (p: Point, q: Point): Point => ({ x: p.x - q.x, y: p.y - q.y })
export const scale = (p: Point, k: number): Point => ({ x: p.x * k, y: p.y * k })
export const dot = (p: Point, q: Point): number => p.x * q.x + p.y * q.y
export const cross = (p: Point, q: Point): number => p.x * q.y - p.y * q.x
export const length = (p: Point): number => Math.hypot(p.x, p.y)
export const distance = (p: Point, q: Point): number => Math.hypot(p.x - q.x, p.y - q.y)
export const pointsEqual = (p: Point, q: Point): boolean => p.x === q.x && p.y === q.y
export const roundPoint = (p: Point): Point => ({ x: round(p.x), y: round(p.y) })
export const lerp = (p: Point, q: Point, t: number): Point => ({
  x: p.x + (q.x - p.x) * t,
  y: p.y + (q.y - p.y) * t,
})

export function normalize(p: Point): Point {
  const len = length(p)
  return len === 0 ? { x: 0, y: 0 } : { x: p.x / len, y: p.y / len }
}

/** Rotates around the origin. Positive angles turn clockwise on screen (y points down). */
export function rotate(p: Point, degrees: number): Point {
  const r = degrees * RAD
  const c = Math.cos(r)
  const s = Math.sin(r)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

export const rotateAround = (p: Point, center: Point, degrees: number): Point =>
  add(center, rotate(sub(p, center), degrees))

/** Direction of a vector in degrees, in the range (-180, 180]. */
export const angleOf = (p: Point): number => Math.atan2(p.y, p.x) / RAD

/** Normal pointing to the left of a direction, as seen on screen. */
export const leftNormal = (dir: Point): Point => ({ x: dir.y, y: -dir.x })

/** An angle in degrees brought into [0, 360). Angles already in range are returned as they are. */
export const normalizeDegrees = (degrees: number): number =>
  degrees >= 0 && degrees < 360 ? degrees : ((degrees % 360) + 360) % 360

/**
 * An angle for storing: rounded to a millionth of a degree, so that angles computed with
 * trigonometry land exactly on 0°, 90°, …, then brought into [0, 360). Never -0 or 360.
 */
export const roundDegrees = (degrees: number): number =>
  normalizeDegrees(Math.round(degrees * 1e6) / 1e6) || 0
