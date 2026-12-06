import type { Mm, Point } from '../geometry/vec'

export type { Mm, Point }

export const SCHEMA_VERSION = 2

export type WallKind = 'exterior' | 'loadBearing' | 'partition'
export const WALL_KINDS: readonly WallKind[] = ['exterior', 'loadBearing', 'partition']

export type OpeningKind = 'door' | 'window' | 'passage'
export const OPENING_KINDS: readonly OpeningKind[] = ['door', 'window', 'passage']

export interface Wall {
  id: string
  a: Point
  b: Point
  thickness: Mm
  height: Mm
  kind: WallKind
}

export interface Opening {
  id: string
  wallId: string
  kind: OpeningKind
  /** From wall point a to the opening's near edge. */
  offset: Mm
  width: Mm
  height: Mm
  /** 0 for doors and passages. */
  sill: Mm
  /** Doors only: which wall end the hinge is nearer to. */
  hinge: 'a' | 'b'
  /** Doors only: the side the door opens toward, looking from a to b. */
  swing: 'left' | 'right'
}

export interface Structure {
  walls: Wall[]
  openings: Opening[]
}

export interface Unit {
  id: string
  name: string
  color: string
  /** Doors leading into the apartment; left out rather than empty. */
  entranceOpeningIds?: string[]
}

export interface Room {
  id: string
  name: string
  polygon: Point[]
  unitId?: string
}

export interface FurnitureItem {
  id: string
  catalogId: string
  position: Point
  rotationDeg: number
  width: Mm
  depth: Mm
  label?: string
}

export interface Variant {
  id: string
  name: string
  demolishedBaseWallIds: string[]
  demolishedBaseOpeningIds: string[]
  walls: Wall[]
  openings: Opening[]
  units: Unit[]
  rooms: Room[]
  furniture: FurnitureItem[]
}

export type BackdropSource = { kind: 'image' } | { kind: 'pdf'; page: number }

export interface Backdrop {
  imageId: string
  widthPx: number
  heightPx: number
  source: BackdropSource
  mmPerPx: number
  rotationDeg: number
  /** Where image pixel (0, 0) lies in the plan. */
  offset: Point
  opacity: number
  visible: boolean
  calibrated: boolean
}

export interface Project {
  schemaVersion: number
  id: string
  name: string
  createdAt: string
  updatedAt: string
  northAngle: number
  defaultWallHeight: Mm
  /** Width of new doors. */
  defaultDoorWidth: Mm
  /** Width of new windows. */
  defaultWindowWidth: Mm
  backdrop?: Backdrop
  base: Structure
  variants: Variant[]
}
