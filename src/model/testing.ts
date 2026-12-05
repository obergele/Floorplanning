import { sequentialIds } from './ids'
import { createProject } from './project'
import type { ModelResult } from './result'
import type { Opening, Project, Wall } from './types'

export const TEST_NOW = '2026-01-01T00:00:00.000Z'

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

export function makeProject(content: { walls?: Wall[]; openings?: Opening[] } = {}): Project {
  const project = createProject({
    name: 'Test plan',
    currentVariantName: 'Current',
    now: TEST_NOW,
    newId: sequentialIds('p'),
  })
  return { ...project, base: { walls: content.walls ?? [], openings: content.openings ?? [] } }
}

export function unwrap(result: ModelResult): Project {
  if (!result.ok) throw new Error(`Expected success, got "${result.error}"`)
  return result.project
}
