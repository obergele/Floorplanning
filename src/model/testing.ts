import { sequentialIds } from './ids'
import { createProject } from './project'
import type { ModelResult } from './result'
import type { FurnitureItem, Opening, Project, Room, Variant, Wall } from './types'

export const TEST_NOW = '2026-01-01T00:00:00.000Z'

/** Id of the first plan ("Current") in every makeProject() project. */
export const PLAN_ID = 'p2'

export function makeWall(
  id: string,
  a: [number, number],
  b: [number, number],
  overrides: Partial<Wall> = {},
): Wall {
  return {
    id,
    a: { x: a[0], y: a[1] },
    b: { x: b[0], y: b[1] },
    thickness: 100,
    height: 2600,
    kind: 'partition',
    ...overrides,
  }
}

export function makeOpening(id: string, wallId: string, overrides: Partial<Opening> = {}): Opening {
  return {
    id,
    wallId,
    kind: 'door',
    offset: 0,
    width: 900,
    height: 2100,
    sill: 0,
    hinge: 'a',
    swing: 'left',
    ...overrides,
  }
}

export function makeRoom(
  id: string,
  corners: [number, number][],
  overrides: Partial<Room> = {},
): Room {
  return { id, name: 'Room', polygon: corners.map(([x, y]) => ({ x, y })), ...overrides }
}

/** A single bed (900 × 2000 mm) centred at `center`, unturned. */
export function makeFurniture(
  id: string,
  center: [number, number],
  overrides: Partial<FurnitureItem> = {},
): FurnitureItem {
  return {
    id,
    catalogId: 'singleBed',
    position: { x: center[0], y: center[1] },
    rotationDeg: 0,
    width: 900,
    depth: 2000,
    ...overrides,
  }
}

export function makeProject(content: { walls?: Wall[]; openings?: Opening[] } = {}): Project {
  const project = createProject({
    name: 'Test plan',
    currentVariantName: 'Current',
    now: TEST_NOW,
    newId: sequentialIds('p'),
  })
  return { ...project, base: { walls: content.walls ?? [], openings: content.openings ?? [] } }
}

/** Replaces fields of the first plan (id PLAN_ID). */
export function withPlan(project: Project, patch: Partial<Variant>): Project {
  const [first, ...rest] = project.variants
  return { ...project, variants: [{ ...first, ...patch }, ...rest] }
}

export function unwrap(result: ModelResult): Project {
  if (!result.ok) throw new Error(`Expected success, got "${result.error}"`)
  return result.project
}
