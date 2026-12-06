import { rotate, scale, type Point } from '../geometry/vec'
import { ok, type ModelResult } from './result'
import type { Backdrop, FurnitureItem, Project, Room, Variant, Wall } from './types'

interface Box {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** An angle in degrees brought into [0, 360). Angles already in range are returned as they are. */
const normalizeDegrees = (degrees: number): number =>
  degrees >= 0 && degrees < 360 ? degrees : ((degrees % 360) + 360) % 360

/**
 * An angle turned a quarter turn clockwise, in [0, 360). Subtracting 270 is exact in floating
 * point, and so is adding 90 to a whole number of degrees, so four turns give back such an angle
 * exactly.
 */
function quarterTurnDegrees(degrees: number): number {
  const d = normalizeDegrees(degrees)
  return d < 270 ? d + 90 : d - 270
}

/** A quarter turn clockwise on screen (y points down) around the origin: exact for any number. */
const quarterTurn = (v: Point): Point => ({ x: -v.y, y: v.x })

/**
 * The scan's angle on a grid of 2⁻³⁰°, in [0, 360). A quarter turn adds exactly 90 to it, even
 * where adding 90 to the stored angle rounds (for example a straightened angle of 1e-15°).
 */
function gridDegrees(degrees: number): number {
  const d = Math.round(normalizeDegrees(degrees) * 2 ** 30) / 2 ** 30
  return d === 360 ? 0 : d
}

/**
 * The scan's extent, rounded outward to whole millimetres. Its angle is split into whole quarter
 * turns, which only swap and negate coordinates, and a remainder below 90°. Turning the drawing
 * adds one quarter turn and keeps the remainder, so it turns this box exactly.
 */
function backdropBox(backdrop: Backdrop): Box {
  const degrees = gridDegrees(backdrop.rotationDeg)
  const quarters = degrees < 90 ? 0 : degrees < 180 ? 1 : degrees < 270 ? 2 : 3
  const rest = degrees - 90 * quarters
  const { widthPx: w, heightPx: h } = backdrop
  const corners = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ].map((px) => {
    let v = rotate(scale(px, backdrop.mmPerPx), rest)
    for (let i = 0; i < quarters; i += 1) v = quarterTurn(v)
    return v
  })
  const xs = corners.map((v) => v.x)
  const ys = corners.map((v) => v.y)
  return {
    minX: backdrop.offset.x + Math.floor(Math.min(...xs)),
    minY: backdrop.offset.y + Math.floor(Math.min(...ys)),
    maxX: backdrop.offset.x + Math.ceil(Math.max(...xs)),
    maxY: backdrop.offset.y + Math.ceil(Math.max(...ys)),
  }
}

/** Bounds of everything that turns: walls, rooms, furniture positions, and the scan. */
function drawingBounds(project: Project): Box | null {
  const points: Point[] = []
  for (const wall of project.base.walls) points.push(wall.a, wall.b)
  for (const variant of project.variants) {
    for (const wall of variant.walls) points.push(wall.a, wall.b)
    for (const room of variant.rooms) points.push(...room.polygon)
    for (const item of variant.furniture) points.push(item.position)
  }
  if (project.backdrop) {
    const box = backdropBox(project.backdrop)
    points.push({ x: box.minX, y: box.minY }, { x: box.maxX, y: box.maxY })
  }
  if (points.length === 0) return null
  const box: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const p of points) {
    box.minX = Math.min(box.minX, p.x)
    box.minY = Math.min(box.minY, p.y)
    box.maxX = Math.max(box.maxX, p.x)
    box.maxY = Math.max(box.maxY, p.y)
  }
  return box
}

const isEven = (n: number): boolean => n % 2 === 0

/**
 * The point the drawing turns around, or null when there is nothing to turn.
 *
 * A quarter turn around c maps (x, y) to (cx + cy − y, cy − cx + x), so whole millimetres stay
 * whole only if cx + cy and cy − cx are whole. The centre of the drawing's bounds is used when it
 * qualifies: its doubled coordinates are whole, and both even or both odd. Otherwise it lies half
 * a millimetre from four whole-millimetre points; exactly one of them has an even coordinate sum
 * and is used instead. A quarter turn around the chosen point leaves this rule's answer unchanged,
 * so the drawing turns around the same point every time and four turns bring it back exactly.
 */
export function rotationCentre(project: Project): Point | null {
  const bounds = drawingBounds(project)
  if (!bounds) return null
  const sx = bounds.minX + bounds.maxX
  const sy = bounds.minY + bounds.maxY
  if (isEven(sx - sy)) return { x: sx / 2, y: sy / 2 }
  if (isEven(sy)) {
    const y = sy / 2
    const x = (sx - 1) / 2
    return { x: isEven(x + y) ? x : x + 1, y }
  }
  const x = sx / 2
  const y = (sy - 1) / 2
  return { x, y: isEven(x + y) ? y : y + 1 }
}

/**
 * Turns the whole drawing a quarter turn clockwise on screen around `rotationCentre`: the walls of
 * the structure and of every plan, the rooms, the furniture, and the scan, with north. Openings
 * are stored along their walls and move with them; ids, apartments, and demolition lists do not
 * change. A project without a drawing is returned as it is.
 */
export function rotateProjectClockwise(project: Project): ModelResult {
  const centre = rotationCentre(project)
  if (!centre) return ok(project)
  const sum = centre.x + centre.y
  const difference = centre.y - centre.x
  const turn = (p: Point): Point => ({ x: sum - p.y, y: difference + p.x })
  const turnWall = (wall: Wall): Wall => ({ ...wall, a: turn(wall.a), b: turn(wall.b) })
  const turnRoom = (room: Room): Room => ({ ...room, polygon: room.polygon.map(turn) })
  const turnItem = (item: FurnitureItem): FurnitureItem => ({
    ...item,
    position: turn(item.position),
    rotationDeg: quarterTurnDegrees(item.rotationDeg),
  })
  const turnVariant = (variant: Variant): Variant => ({
    ...variant,
    walls: variant.walls.map(turnWall),
    rooms: variant.rooms.map(turnRoom),
    furniture: variant.furniture.map(turnItem),
  })
  const turned: Project = {
    ...project,
    northAngle: quarterTurnDegrees(project.northAngle),
    base: { ...project.base, walls: project.base.walls.map(turnWall) },
    variants: project.variants.map(turnVariant),
  }
  const backdrop = project.backdrop
  if (!backdrop) return ok(turned)
  // The scan shows pixel px at offset + rotate(px · mmPerPx, rotationDeg). Turning that around
  // the centre gives turn(offset) + rotate(px · mmPerPx, rotationDeg + 90).
  return ok({
    ...turned,
    backdrop: {
      ...backdrop,
      offset: turn(backdrop.offset),
      rotationDeg: quarterTurnDegrees(backdrop.rotationDeg),
    },
  })
}
