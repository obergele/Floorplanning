import { describe, expect, it } from 'vitest'
import {
  BASE_LAYER,
  findStandingWall,
  findVariant,
  layerExists,
  layerStructure,
  resolvePlan,
  variantLayer,
  withLayerStructure,
} from './layers'
import { emptyVariant } from './project'
import {
  makeFurniture,
  makeOpening,
  makeProject,
  makeRoom,
  makeWall,
  PLAN_ID,
  withPlan,
} from './testing'
import type { Project } from './types'

const baseWalls = [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])]
const baseOpenings = [
  makeOpening('o1', 'w1', { offset: 0 }), // 0–900
  makeOpening('o2', 'w2', { offset: 500 }), // on w2, which the plan demolishes
  makeOpening('o3', 'w1', { offset: 2500, kind: 'window', width: 1200 }), // demolished itself
]
const planWall = makeWall('pw1', [0, 3000], [4000, 3000])
const planOpenings = [
  makeOpening('po1', 'w1', { offset: 1200 }), // on a standing base wall
  makeOpening('po2', 'pw1', { offset: 1000 }), // on the plan's own wall
  makeOpening('po3', 'w2', { offset: 1500 }), // on a demolished base wall: not shown
]
const room = makeRoom(
  'r1',
  [
    [0, 0],
    [4000, 0],
    [4000, 3000],
    [0, 3000],
  ],
  { unitId: 'u1' },
)
const unit = { id: 'u1', name: 'A', color: '#2563eb' }

const project = (): Project =>
  withPlan(makeProject({ walls: baseWalls, openings: baseOpenings }), {
    demolishedBaseWallIds: ['w2'],
    demolishedBaseOpeningIds: ['o3'],
    walls: [planWall],
    openings: planOpenings,
    rooms: [room],
    units: [unit],
  })

const plan = variantLayer(PLAN_ID)
const ids = (items: Iterable<{ id: string }>): string[] => [...items].map((i) => i.id)

describe('layer references', () => {
  it('describes the base and plans', () => {
    expect(BASE_LAYER).toEqual({ kind: 'base' })
    expect(variantLayer('v1')).toEqual({ kind: 'variant', variantId: 'v1' })
  })

  it('PLAN_ID names the first plan of makeProject()', () => {
    expect(makeProject().variants[0].id).toBe(PLAN_ID)
  })

  it('finds plans by id', () => {
    expect(findVariant(project(), PLAN_ID)?.name).toBe('Current')
    expect(findVariant(project(), 'nope')).toBeUndefined()
  })

  it('knows which layers exist', () => {
    expect(layerExists(project(), BASE_LAYER)).toBe(true)
    expect(layerExists(project(), plan)).toBe(true)
    expect(layerExists(project(), variantLayer('nope'))).toBe(false)
  })
})

describe('layerStructure', () => {
  it("returns the layer's own walls and openings", () => {
    const p = project()
    expect(layerStructure(p, BASE_LAYER)).toBe(p.base)
    expect(layerStructure(p, plan)).toEqual({ walls: [planWall], openings: planOpenings })
  })

  it('returns nothing for an unknown plan', () => {
    expect(layerStructure(project(), variantLayer('nope'))).toEqual({ walls: [], openings: [] })
  })
})

describe('withLayerStructure', () => {
  it("replaces a plan's walls and openings and keeps the rest", () => {
    const p = project()
    const next = withLayerStructure(p, plan, { walls: [], openings: [] })
    expect(next.base).toBe(p.base)
    expect(next.variants[0]).toEqual({ ...p.variants[0], walls: [], openings: [] })
  })

  it('replaces the base', () => {
    const p = project()
    const next = withLayerStructure(p, BASE_LAYER, { walls: [planWall], openings: [] })
    expect(next.base).toEqual({ walls: [planWall], openings: [] })
    expect(next.variants[0]).toBe(p.variants[0])
  })

  it('leaves the project unchanged for an unknown plan', () => {
    const p = project()
    expect(withLayerStructure(p, variantLayer('nope'), { walls: [], openings: [] })).toBe(p)
  })
})

describe('resolvePlan', () => {
  it('shows the whole base in the base layer', () => {
    const r = resolvePlan(project(), BASE_LAYER)
    expect(ids(r.walls)).toEqual(['w1', 'w2'])
    expect(ids(r.openings)).toEqual(['o1', 'o2', 'o3'])
    expect(r.demolishedWalls).toEqual([])
    expect(r.demolishedOpenings).toEqual([])
    expect([...r.ownWallIds]).toEqual(['w1', 'w2'])
    expect([...r.ownOpeningIds]).toEqual(['o1', 'o2', 'o3'])
    expect(r.rooms).toEqual([])
    expect(r.units).toEqual([])
  })

  it("shows standing base walls and the plan's own walls", () => {
    const r = resolvePlan(project(), plan)
    expect(ids(r.walls)).toEqual(['w1', 'pw1'])
    expect(ids(r.demolishedWalls)).toEqual(['w2'])
    expect([...r.ownWallIds]).toEqual(['pw1'])
  })

  it('shows openings whose wall stands, and lists demolished base openings', () => {
    const r = resolvePlan(project(), plan)
    // o1 stands; po1 sits on a standing base wall; po2 on the plan's own wall.
    expect(ids(r.openings)).toEqual(['o1', 'po1', 'po2'])
    // o2's wall is demolished; o3 is demolished itself.
    expect(ids(r.demolishedOpenings)).toEqual(['o2', 'o3'])
    // po3 sat on the demolished wall w2: it is neither shown nor drawn as demolished.
    expect(ids([...r.openings, ...r.demolishedOpenings])).not.toContain('po3')
    expect([...r.ownOpeningIds]).toEqual(['po1', 'po2', 'po3'])
  })

  it("includes the plan's rooms and apartments", () => {
    const r = resolvePlan(project(), plan)
    expect(r.rooms).toEqual([room])
    expect(r.units).toEqual([unit])
  })

  it("does not show another plan's content", () => {
    const p = project()
    const two: Project = {
      ...p,
      variants: [
        ...p.variants,
        { ...emptyVariant('v2', 'Plan A'), walls: [makeWall('x1', [0, 5000], [1000, 5000])] },
      ],
    }
    expect(ids(resolvePlan(two, plan).walls)).toEqual(['w1', 'pw1'])
    expect(ids(resolvePlan(two, variantLayer('v2')).walls)).toEqual(['w1', 'w2', 'x1'])
  })

  it("lists the plan's furniture, and none in the Structure tab", () => {
    const furnished = withPlan(project(), { furniture: [makeFurniture('f1', [500, 500])] })
    expect(resolvePlan(furnished, plan).furniture.map((f) => f.id)).toEqual(['f1'])
    expect(resolvePlan(furnished, BASE_LAYER).furniture).toEqual([])
    expect(resolvePlan(furnished, variantLayer('nope')).furniture).toEqual([])
  })

  it('resolves an unknown plan like an empty one', () => {
    const r = resolvePlan(project(), variantLayer('nope'))
    expect(ids(r.walls)).toEqual(['w1', 'w2'])
    expect(ids(r.openings)).toEqual(['o1', 'o2', 'o3'])
    expect(r.demolishedWalls).toEqual([])
    expect(r.demolishedOpenings).toEqual([])
    expect(r.ownWallIds.size).toBe(0)
    expect(r.ownOpeningIds.size).toBe(0)
    expect(r.rooms).toEqual([])
    expect(r.units).toEqual([])
  })
})

describe('findStandingWall', () => {
  it('finds walls that stand in the layer', () => {
    const p = project()
    expect(findStandingWall(p, BASE_LAYER, 'w2')?.id).toBe('w2')
    expect(findStandingWall(p, BASE_LAYER, 'pw1')).toBeUndefined()
    expect(findStandingWall(p, plan, 'w1')?.id).toBe('w1')
    expect(findStandingWall(p, plan, 'pw1')?.id).toBe('pw1')
    expect(findStandingWall(p, plan, 'w2')).toBeUndefined()
  })
})
