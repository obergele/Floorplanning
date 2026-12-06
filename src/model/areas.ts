import { polygonArea, polygonCentroid } from '../geometry/polygon'
import type { Point } from '../geometry/vec'
import type { Room, Unit, Variant } from './types'

// The only place that defines floor area (spec §6, §15): change the definition here.

/** Room area in mm², measured to the inner wall faces. */
export const roomArea = (room: Room): number => polygonArea(room.polygon)

export interface UnitSummary {
  unit: Unit
  /** mm² */
  area: number
  roomCount: number
}

export interface VariantSummary {
  units: UnitSummary[]
  /** mm² of rooms that belong to no apartment. */
  unassignedArea: number
  /** mm² of all rooms. */
  totalArea: number
}

export function summarizeVariant(variant: Variant): VariantSummary {
  const units = variant.units.map((unit): UnitSummary => ({ unit, area: 0, roomCount: 0 }))
  const byId = new Map(units.map((s) => [s.unit.id, s]))
  let unassignedArea = 0
  let totalArea = 0
  for (const room of variant.rooms) {
    const area = roomArea(room)
    totalArea += area
    const summary = room.unitId === undefined ? undefined : byId.get(room.unitId)
    if (summary) {
      summary.area += area
      summary.roomCount += 1
    } else {
      unassignedArea += area
    }
  }
  return { units, unassignedArea, totalArea }
}

/** Where to label an apartment: its rooms' centroids, weighted by area. Null without rooms. */
export function unitLabelPoint(variant: Variant, unitId: string): Point | null {
  let weight = 0
  let x = 0
  let y = 0
  for (const room of variant.rooms) {
    if (room.unitId !== unitId) continue
    const area = roomArea(room)
    const c = polygonCentroid(room.polygon)
    weight += area
    x += c.x * area
    y += c.y * area
  }
  return weight > 0 ? { x: x / weight, y: y / weight } : null
}
