import { z } from 'zod'
import type { Project } from './types'

// The page's security policy forbids eval. Without this, zod probes `Function('')` on first
// use, which is caught but still reports a script-src violation.
z.config({ jitless: true })

const id = z.string().min(1)
const mm = z.number().int()
const positiveMm = z.number().int().positive()
const point = z.object({ x: mm, y: mm })

const wall = z.object({
  id,
  a: point,
  b: point,
  thickness: positiveMm,
  height: positiveMm,
  kind: z.enum(['exterior', 'loadBearing', 'partition']),
})

const opening = z.object({
  id,
  wallId: id,
  kind: z.enum(['door', 'window', 'passage']),
  offset: mm.nonnegative(),
  width: positiveMm,
  height: positiveMm,
  sill: mm.nonnegative(),
  hinge: z.enum(['a', 'b']),
  swing: z.enum(['left', 'right']),
})

const unit = z.object({
  id,
  name: z.string(),
  color: z.string(),
  entranceOpeningIds: z.array(id).min(1).optional(),
})

const room = z.object({
  id,
  name: z.string(),
  polygon: z.array(point).min(3),
  unitId: id.optional(),
})

const furniture = z.object({
  id,
  catalogId: id,
  position: point,
  rotationDeg: z.number(),
  width: positiveMm,
  depth: positiveMm,
  label: z.string().optional(),
})

const variant = z.object({
  id,
  name: z.string(),
  demolishedBaseWallIds: z.array(id),
  demolishedBaseOpeningIds: z.array(id),
  walls: z.array(wall),
  openings: z.array(opening),
  units: z.array(unit),
  rooms: z.array(room),
  furniture: z.array(furniture),
})

const backdrop = z.object({
  imageId: id,
  widthPx: z.number().int().positive(),
  heightPx: z.number().int().positive(),
  source: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('image') }),
    z.object({ kind: z.literal('pdf'), page: z.number().int().positive() }),
  ]),
  mmPerPx: z.number().positive(),
  rotationDeg: z.number(),
  offset: point,
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
  calibrated: z.boolean(),
})

export const projectSchema = z.object({
  schemaVersion: z.literal(2),
  id,
  name: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  northAngle: z.number(),
  defaultWallHeight: positiveMm,
  defaultDoorWidth: positiveMm,
  defaultWindowWidth: positiveMm,
  backdrop: backdrop.optional(),
  base: z.object({ walls: z.array(wall), openings: z.array(opening) }),
  variants: z.array(variant).min(1),
})

/** Compile-time check that the schema produces a valid Project. */
export const toProject = (parsed: z.infer<typeof projectSchema>): Project => parsed
