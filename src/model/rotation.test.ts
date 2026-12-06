import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { distance, roundPoint, type Point } from '../geometry/vec'
import { summarizeVariant } from './areas'
import { backdropToModel, setBackdrop } from './backdrop'
import { loadProjectData } from './migrate'
import { rotateProjectClockwise, rotationCentre } from './rotation'
import { makeOpening, makeProject, makeRoom, makeWall, unwrap, withPlan } from './testing'
import type { Backdrop, FurnitureItem, Project, Wall } from './types'

const turn = (project: Project): Project => unwrap(rotateProjectClockwise(project))

const item = (id: string, x: number, y: number, rotationDeg = 0): FurnitureItem => ({
  id,
  catalogId: 'sofa',
  position: { x, y },
  rotationDeg,
  width: 2000,
  depth: 900,
})

/** Adds a 2000 × 1000 pixel scan, by default 10 mm per pixel with pixel (0, 0) at the origin. */
function withScan(project: Project, patch: Partial<Backdrop> = {}): Project {
  const p = setBackdrop(project, {
    imageId: 'img1',
    widthPx: 2000,
    heightPx: 1000,
    source: { kind: 'image' },
  })
  if (!p.backdrop) throw new Error('missing backdrop')
  return { ...p, backdrop: { ...p.backdrop, ...patch } }
}

function backdropOf(project: Project): Backdrop {
  if (!project.backdrop) throw new Error('missing backdrop')
  return project.backdrop
}

const ends = (walls: readonly Wall[]) => walls.map((w) => [w.a, w.b])

const square: [number, number][] = [
  [0, 0],
  [4000, 0],
  [4000, 3000],
  [0, 3000],
]

describe('rotateProjectClockwise', () => {
  it('turns walls, rooms, and furniture clockwise around the centre of the drawing', () => {
    const project = withPlan(
      makeProject({
        walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])],
      }),
      {
        walls: [makeWall('n1', [0, 3000], [4000, 3000])],
        rooms: [makeRoom('r1', square)],
        furniture: [item('f1', 1000, 1000)],
      },
    )
    expect(rotationCentre(project)).toEqual({ x: 2000, y: 1500 })

    // Around (2000, 1500): (x, y) → (2000 − (y − 1500), 1500 + (x − 2000)) = (3500 − y, x − 500).
    const turned = turn(project)
    expect(ends(turned.base.walls)).toEqual([
      [
        { x: 3500, y: -500 },
        { x: 3500, y: 3500 },
      ],
      [
        { x: 3500, y: 3500 },
        { x: 500, y: 3500 },
      ],
    ])
    const plan = turned.variants[0]
    expect(ends(plan.walls)).toEqual([
      [
        { x: 500, y: -500 },
        { x: 500, y: 3500 },
      ],
    ])
    expect(plan.rooms[0].polygon).toEqual([
      { x: 3500, y: -500 },
      { x: 3500, y: 3500 },
      { x: 500, y: 3500 },
      { x: 500, y: -500 },
    ])
    expect(plan.furniture).toEqual([item('f1', 2500, 500, 90)])
    expect(rotationCentre(turned)).toEqual({ x: 2000, y: 1500 })
  })

  it('keeps everything that is stored relative to the walls or by id', () => {
    const project = withPlan(
      makeProject({
        walls: [makeWall('w1', [0, 0], [4000, 0]), makeWall('w2', [4000, 0], [4000, 3000])],
        openings: [makeOpening('o1', 'w1', { offset: 1000, hinge: 'b', swing: 'right' })],
      }),
      {
        demolishedBaseWallIds: ['w2'],
        demolishedBaseOpeningIds: ['o1'],
        walls: [makeWall('n1', [0, 3000], [4000, 3000], { kind: 'loadBearing', thickness: 200 })],
        openings: [makeOpening('o2', 'n1', { kind: 'window', offset: 500, sill: 900 })],
        rooms: [makeRoom('r1', square, { name: 'Living room', unitId: 'u1' })],
        units: [{ id: 'u1', name: 'Apartment A', color: '#2563eb', entranceOpeningIds: ['o1'] }],
      },
    )
    const turned = turn(project)
    const [before, after] = [project.variants[0], turned.variants[0]]
    expect(turned.base.openings).toEqual(project.base.openings)
    expect(after.openings).toEqual(before.openings)
    expect(after.units).toEqual(before.units)
    expect(after.demolishedBaseWallIds).toEqual(['w2'])
    expect(after.demolishedBaseOpeningIds).toEqual(['o1'])
    expect(after.rooms.map(({ id, name, unitId }) => ({ id, name, unitId }))).toEqual([
      { id: 'r1', name: 'Living room', unitId: 'u1' },
    ])
    const properties = (w: Wall) => ({ id: w.id, thickness: w.thickness, kind: w.kind })
    expect(after.walls.map(properties)).toEqual(before.walls.map(properties))
    expect(turned.base.walls.map(properties)).toEqual(project.base.walls.map(properties))
    expect(turned.variants[0].id).toBe(project.variants[0].id)
  })

  it('turns north and the furniture with the building', () => {
    const project = withPlan(
      { ...makeProject({ walls: [makeWall('w1', [0, 0], [4000, 0])] }), northAngle: 300 },
      { furniture: [item('f1', 0, 0, -90), item('f2', 0, 0, 450), item('f3', 0, 0, 269.5)] },
    )
    const turned = turn(project)
    expect(turned.northAngle).toBe(30)
    expect(turned.variants[0].furniture.map((f) => f.rotationDeg)).toEqual([0, 180, 359.5])
    expect(turn({ ...project, northAngle: 0 }).northAngle).toBe(90)
  })

  it('keeps the scan under the walls traced on it', () => {
    const pixel = { x: 100, y: 50 }
    const project = withScan(makeProject({ walls: [makeWall('w1', [1500, 800], [5500, 800])] }), {
      offset: { x: 500, y: 300 },
    })
    expect(backdropToModel(backdropOf(project), pixel)).toEqual({ x: 1500, y: 800 })
    // The scan covers x 500–20 500 and y 300–10 300 and holds the wall, so it sets the centre.
    expect(rotationCentre(project)).toEqual({ x: 10500, y: 5300 })

    const turned = turn(project)
    expect(backdropOf(turned)).toEqual({
      ...backdropOf(project),
      rotationDeg: 90,
      offset: { x: 15500, y: -4700 },
    })
    expect(turned.base.walls[0].a).toEqual({ x: 15000, y: -3700 })
    const under = backdropToModel(backdropOf(turned), pixel)
    expect(under.x).toBeCloseTo(15000, 9)
    expect(under.y).toBeCloseTo(-3700, 9)
  })

  it('keeps a straightened scan under the walls traced on it', () => {
    const pixel = { x: 300, y: 200 }
    const scanned = withScan(makeProject(), {
      mmPerPx: 7.5,
      rotationDeg: 357.25,
      offset: { x: -1200, y: 800 },
    })
    const traced = roundPoint(backdropToModel(backdropOf(scanned), pixel))
    const project: Project = {
      ...scanned,
      base: {
        walls: [makeWall('w1', [traced.x, traced.y], [traced.x + 3000, traced.y])],
        openings: [],
      },
    }
    const gap = distance(backdropToModel(backdropOf(project), pixel), traced)

    const turned = turn(project)
    expect(backdropOf(turned).rotationDeg).toBe(87.25)
    const under = backdropToModel(backdropOf(turned), pixel)
    expect(distance(under, turned.base.walls[0].a)).toBeCloseTo(gap, 9)
  })

  it('turns a scan on its own, and leaves a project without a drawing as it is', () => {
    expect(rotationCentre(withScan(makeProject()))).toEqual({ x: 10000, y: 5000 })
    expect(backdropOf(turn(withScan(makeProject()))).offset).toEqual({ x: 15000, y: -5000 })

    const empty = makeProject()
    expect(rotationCentre(empty)).toBe(null)
    expect(turn(empty)).toBe(empty)
  })
})

describe('rotationCentre', () => {
  const wall = (b: [number, number]) => makeProject({ walls: [makeWall('w1', [0, 0], b)] })

  it('moves half a millimetre where the exact centre would make coordinates fractional', () => {
    expect(rotationCentre(wall([4000, 3000]))).toEqual({ x: 2000, y: 1500 })
    expect(rotationCentre(wall([1001, 3]))).toEqual({ x: 500.5, y: 1.5 })
    expect(rotationCentre(wall([1000, 1]))).toEqual({ x: 500, y: 0 })
    expect(rotationCentre(wall([1000, 3]))).toEqual({ x: 500, y: 2 })
    expect(rotationCentre(wall([1003, 0]))).toEqual({ x: 502, y: 0 })
  })

  it('stays put while the drawing turns', () => {
    let project = wall([1000, 1])
    const turns: Point[][] = []
    for (let i = 0; i < 4; i += 1) {
      project = turn(project)
      expect(rotationCentre(project)).toEqual({ x: 500, y: 0 })
      turns.push([project.base.walls[0].a, project.base.walls[0].b])
    }
    expect(turns).toEqual([
      [
        { x: 500, y: -500 },
        { x: 499, y: 500 },
      ],
      [
        { x: 1000, y: 0 },
        { x: 0, y: -1 },
      ],
      [
        { x: 500, y: 500 },
        { x: 501, y: -500 },
      ],
      [
        { x: 0, y: 0 },
        { x: 1000, y: 1 },
      ],
    ])
  })
})

describe('four quarter turns', () => {
  const coord = fc.integer({ min: -1_000_000, max: 1_000_000 })
  const point = fc.record({ x: coord, y: coord })
  const angle = fc.integer({ min: 0, max: 359 })
  const segments = fc.array(fc.tuple(point, point), { maxLength: 4 })
  const projects = fc
    .record({
      base: segments,
      own: segments,
      rooms: fc.array(fc.array(point, { minLength: 3, maxLength: 6 }), { maxLength: 3 }),
      furniture: fc.array(fc.record({ position: point, rotationDeg: angle }), { maxLength: 3 }),
      scan: fc.option(
        fc.record({
          offset: point,
          rotationDeg: angle,
          mmPerPx: fc.double({ min: 0.1, max: 50, noNaN: true }),
        }),
        { nil: undefined },
      ),
      northAngle: angle,
    })
    .map((d): Project => {
      const walls = (prefix: string, list: [Point, Point][]) =>
        list.map(([a, b], i) => makeWall(`${prefix}${i}`, [a.x, a.y], [b.x, b.y]))
      const project = withPlan(
        { ...makeProject({ walls: walls('w', d.base) }), northAngle: d.northAngle },
        {
          walls: walls('n', d.own),
          rooms: d.rooms.map((polygon, i) => ({ id: `r${i}`, name: 'Room', polygon })),
          furniture: d.furniture.map((f, i) =>
            item(`f${i}`, f.position.x, f.position.y, f.rotationDeg),
          ),
        },
      )
      return d.scan ? withScan(project, d.scan) : project
    })

  it('bring the drawing back exactly, with whole millimetres and the same areas on the way', () => {
    fc.assert(
      fc.property(projects, (project) => {
        const once = turn(project)
        expect(loadProjectData(JSON.parse(JSON.stringify(once)))).toEqual({
          ok: true,
          project: once,
        })
        expect(once.variants.map(summarizeVariant)).toEqual(project.variants.map(summarizeVariant))
        expect(turn(turn(turn(once)))).toEqual(project)
      }),
    )
  })
})
