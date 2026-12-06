import { describe, expect, it } from 'vitest'
import { sequentialIds } from '../model/ids'
import { variantLayer } from '../model/layers'
import { loadProjectData } from '../model/migrate'
import { addOpening } from '../model/openings'
import { addRoom, updateRooms } from '../model/rooms'
import { makeOpening, makeProject, makeWall, PLAN_ID, unwrap } from '../model/testing'
import type { Point, Project } from '../model/types'
import { addUnit, toggleEntrance, updateUnit } from '../model/units'
import { addVariant, toggleDemolition } from '../model/variants'
import { addWall } from '../model/walls'
import { readProjectFile, writeProjectFile } from './projectFile'
import { createProjectRepo } from './projectRepo'

const rect = (x1: number, y1: number, x2: number, y2: number): Point[] => [
  { x: x1, y: y1 },
  { x: x2, y: y1 },
  { x: x2, y: y2 },
  { x: x1, y: y2 },
]

/**
 * A project with every kind of plan content, made with the real model operations. The structure
 * is an 8000 × 5000 box with a load-bearing wall w5 at x = 4000, door d1, and window win1. The
 * first plan demolishes w5 and win1, adds wall n1 across the box with door n2, rooms n3 and n4,
 * and apartments n5 (entrance n2, its own door) and n6 (entrance d1, a door of the structure).
 * "Plan A" copies it; "Plan B" starts from the structure only.
 */
function planned(): Project {
  const ids = sequentialIds('n')
  const plan = variantLayer(PLAN_ID)
  const partition = { kind: 'partition' as const, thickness: 100, height: 2600 }
  let p = makeProject({
    walls: [
      makeWall('w1', [0, 0], [8000, 0], { kind: 'exterior', thickness: 300 }),
      makeWall('w2', [8000, 0], [8000, 5000], { kind: 'exterior', thickness: 300 }),
      makeWall('w3', [8000, 5000], [0, 5000], { kind: 'exterior', thickness: 300 }),
      makeWall('w4', [0, 5000], [0, 0], { kind: 'exterior', thickness: 300 }),
      makeWall('w5', [4000, 0], [4000, 5000], { kind: 'loadBearing' }),
    ],
    openings: [
      makeOpening('d1', 'w1', { offset: 1000 }),
      makeOpening('win1', 'w2', { kind: 'window', offset: 2000, width: 1200, sill: 900 }),
    ],
  })
  p = unwrap(toggleDemolition(p, PLAN_ID, 'w5'))
  p = unwrap(toggleDemolition(p, PLAN_ID, 'win1'))
  p = unwrap(addWall(p, { x: 0, y: 2500 }, { x: 8000, y: 2500 }, partition, ids, plan))
  p = unwrap(addOpening(p, 'n1', 'door', 2000, ids, plan))
  p = unwrap(addRoom(p, PLAN_ID, rect(150, 150, 7850, 2450), 'Living room', ids))
  p = unwrap(addRoom(p, PLAN_ID, rect(150, 2550, 7850, 4850), 'Bedroom', ids))
  p = unwrap(addUnit(p, PLAN_ID, 'Apartment A', ids))
  p = unwrap(addUnit(p, PLAN_ID, 'Apartment B', ids))
  p = unwrap(updateRooms(p, PLAN_ID, ['n3'], { unitId: 'n5' }))
  p = unwrap(updateRooms(p, PLAN_ID, ['n4'], { unitId: 'n6' }))
  p = unwrap(updateUnit(p, PLAN_ID, 'n5', { color: '#7c3aed' }))
  p = unwrap(toggleEntrance(p, PLAN_ID, 'n5', 'n2'))
  p = unwrap(toggleEntrance(p, PLAN_ID, 'n6', 'd1'))
  p = unwrap(addVariant(p, { id: 'v2', name: 'Plan A', copyFrom: PLAN_ID }, ids))
  return unwrap(addVariant(p, { id: 'v3', name: 'Plan B' }, ids))
}

describe('saving and loading plans', () => {
  it('starts from a project with every kind of plan content', () => {
    const [current, copy, blank] = planned().variants
    expect(current.demolishedBaseWallIds).toEqual(['w5'])
    expect(current.demolishedBaseOpeningIds).toEqual(['win1'])
    expect(current.walls.map((w) => w.id)).toEqual(['n1'])
    expect(current.openings.map((o) => [o.id, o.wallId])).toEqual([['n2', 'n1']])
    expect(current.rooms.map((r) => [r.id, r.unitId])).toEqual([
      ['n3', 'n5'],
      ['n4', 'n6'],
    ])
    expect(current.units.map((u) => [u.id, u.color, u.entranceOpeningIds])).toEqual([
      ['n5', '#7c3aed', ['n2']],
      ['n6', '#db2777', ['d1']],
    ])
    // The copy has fresh ids whose references follow each other.
    expect(copy.openings.map((o) => o.wallId)).toEqual(copy.walls.map((w) => w.id))
    expect(copy.rooms.map((r) => r.unitId)).toEqual(copy.units.map((u) => u.id))
    expect(copy.units.map((u) => u.entranceOpeningIds)).toEqual([[copy.openings[0].id], ['d1']])
    expect(blank.name).toBe('Plan B')
  })

  it('keeps every plan through the project schema', () => {
    const project = planned()
    const parsed = loadProjectData(JSON.parse(JSON.stringify(project)))
    expect(parsed).toStrictEqual({ ok: true, project })
  })

  it('keeps every plan in a project file', async () => {
    const project = planned()
    const result = await readProjectFile(await writeProjectFile(project, {}))
    expect(result).toStrictEqual({ ok: true, project, images: {} })
  })

  it('keeps every plan in browser storage', async () => {
    const project = planned()
    const repo = createProjectRepo('plan-round-trip')
    await repo.save(project, {})
    const stored = await repo.load(project.id)
    // Opening a stored project runs the same checks as opening a file (StartScreen).
    expect(stored && loadProjectData(stored.project)).toStrictEqual({ ok: true, project })
  })
})
