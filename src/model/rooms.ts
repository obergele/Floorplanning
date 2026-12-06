import { isSimplePolygon, pointInPolygon, simplifyPolygon } from '../geometry/polygon'
import { roundPoint, type Point } from '../geometry/vec'
import type { IdGen } from './ids'
import { findVariant, replaceVariant } from './layers'
import { fail, ok, type ModelResult } from './result'
import type { Project, Room } from './types'

/** Rounds to whole millimetres and drops repeated and straight-through corners. */
function cleanOutline(polygon: readonly Point[]): Point[] | null {
  const points = simplifyPolygon(polygon.map(roundPoint))
  return isSimplePolygon(points) ? points : null
}

export const withoutUnit = (room: Room): Room => ({
  id: room.id,
  name: room.name,
  polygon: room.polygon,
})

export function addRoom(
  project: Project,
  variantId: string,
  polygon: readonly Point[],
  name: string,
  newId: IdGen,
): ModelResult {
  const variant = findVariant(project, variantId)
  if (!variant) return fail('unknownElement')
  const trimmed = name.trim()
  if (trimmed === '') return fail('invalidValue')
  const outline = cleanOutline(polygon)
  if (!outline) return fail('invalidRoom')
  const room: Room = { id: newId(), name: trimmed, polygon: outline }
  return ok(replaceVariant(project, { ...variant, rooms: [...variant.rooms, room] }))
}

export interface RoomPatch {
  name?: string
  /** null removes the room from its apartment. */
  unitId?: string | null
}

export function updateRooms(
  project: Project,
  variantId: string,
  roomIds: readonly string[],
  patch: RoomPatch,
): ModelResult {
  const variant = findVariant(project, variantId)
  if (!variant) return fail('unknownElement')
  const name = patch.name?.trim()
  if (name === '') return fail('invalidValue')
  const { unitId } = patch
  if (typeof unitId === 'string' && !variant.units.some((u) => u.id === unitId)) {
    return fail('unknownElement')
  }
  const selected = new Set(roomIds)
  const rooms = variant.rooms.map((room) => {
    if (!selected.has(room.id)) return room
    const renamed = name === undefined ? room : { ...room, name }
    if (unitId === null) return withoutUnit(renamed)
    return unitId === undefined ? renamed : { ...renamed, unitId }
  })
  return ok(replaceVariant(project, { ...variant, rooms }))
}

export function setRoomPolygon(
  project: Project,
  variantId: string,
  roomId: string,
  polygon: readonly Point[],
): ModelResult {
  const variant = findVariant(project, variantId)
  const room = variant?.rooms.find((r) => r.id === roomId)
  if (!variant || !room) return fail('unknownElement')
  const outline = cleanOutline(polygon)
  if (!outline) return fail('invalidRoom')
  return ok(
    replaceVariant(project, {
      ...variant,
      rooms: variant.rooms.map((r) => (r.id === roomId ? { ...r, polygon: outline } : r)),
    }),
  )
}

/** Moves corner `index` of the room's outline to `to`. A corner dropped onto a neighbour merges. */
export function moveRoomCorner(
  project: Project,
  variantId: string,
  roomId: string,
  index: number,
  to: Point,
): ModelResult {
  const room = findVariant(project, variantId)?.rooms.find((r) => r.id === roomId)
  if (!room || !Number.isInteger(index) || index < 0 || index >= room.polygon.length) {
    return fail('unknownElement')
  }
  const polygon = room.polygon.map((p, i) => (i === index ? to : p))
  return setRoomPolygon(project, variantId, roomId, polygon)
}

/** The topmost room (last in the list) whose outline contains p. */
export function findRoomAt(rooms: readonly Room[], p: Point): Room | null {
  for (let i = rooms.length - 1; i >= 0; i -= 1) {
    if (pointInPolygon(p, rooms[i].polygon)) return rooms[i]
  }
  return null
}
