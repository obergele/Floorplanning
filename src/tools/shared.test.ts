import { describe, expect, it } from 'vitest'
import { variantLayer } from '../model/layers'
import { makeProject, makeRoom, makeWall, PLAN_ID, withPlan } from '../model/testing'
import { snapFor, snapRoomPoint, variantIdOf } from './shared'
import { createTestContext } from './testing'

const planLayer = variantLayer(PLAN_ID)

/** A 4000 × 3000 box of 100 mm walls; its inner faces are at x = 50, x = 3950, y = 50, y = 2950. */
const box = () => [
  makeWall('w1', [0, 0], [4000, 0]),
  makeWall('w2', [4000, 0], [4000, 3000]),
  makeWall('w3', [4000, 3000], [0, 3000]),
  makeWall('w4', [0, 3000], [0, 0]),
]

describe('snapFor', () => {
  it("snaps to a plan's own walls in that plan's tab only", () => {
    const project = withPlan(makeProject(), { walls: [makeWall('n1', [0, 0], [1000, 0])] })
    const inPlan = createTestContext(project, { layer: planLayer }).ctx
    const inBase = createTestContext(project).ctx
    expect(snapFor(inPlan, { x: 997, y: 4 }, { altKey: false }).point).toEqual({ x: 1000, y: 0 })
    expect(snapFor(inBase, { x: 997, y: 4 }, { altKey: false }).point).toEqual({ x: 997, y: 4 })
  })

  it('does not snap to walls demolished in the plan', () => {
    const project = withPlan(makeProject({ walls: [makeWall('w1', [0, 0], [1000, 0])] }), {
      demolishedBaseWallIds: ['w1'],
    })
    const inPlan = createTestContext(project, { layer: planLayer }).ctx
    const inBase = createTestContext(project).ctx
    expect(snapFor(inPlan, { x: 997, y: 4 }, { altKey: false }).point).toEqual({ x: 997, y: 4 })
    expect(snapFor(inBase, { x: 997, y: 4 }, { altKey: false }).point).toEqual({ x: 1000, y: 0 })
  })
})

describe('snapRoomPoint', () => {
  it('snaps room corners to the inner faces of walls, not to their centre lines', () => {
    const { ctx } = createTestContext(makeProject({ walls: box() }), { layer: planLayer })
    expect(snapRoomPoint(ctx, { x: 45, y: 53 }, { altKey: false }).point).toEqual({ x: 50, y: 50 })
    expect(snapRoomPoint(ctx, { x: 45, y: 53 }, { altKey: true }).point).toEqual({ x: 45, y: 53 })
  })

  it('snaps to the edges of other rooms but not of the excluded one', () => {
    const project = withPlan(makeProject(), {
      rooms: [
        makeRoom('r1', [
          [0, 0],
          [1000, 0],
          [1000, 1000],
          [0, 1000],
        ]),
      ],
    })
    const { ctx } = createTestContext(project, { layer: planLayer })
    expect(snapRoomPoint(ctx, { x: 1004, y: 503 }, { altKey: false }).point).toEqual({
      x: 1000,
      y: 503,
    })
    expect(
      snapRoomPoint(ctx, { x: 1004, y: 503 }, { altKey: false, excludeRoomId: 'r1' }).point,
    ).toEqual({ x: 1004, y: 503 })
  })

  it('snaps to extra segments, such as the outline being drawn', () => {
    const { ctx } = createTestContext(makeProject(), { layer: planLayer })
    const extra = [{ a: { x: 0, y: 0 }, b: { x: 1000, y: 0 } }]
    expect(snapRoomPoint(ctx, { x: 3, y: -4 }, { altKey: false, extra }).point).toEqual({
      x: 0,
      y: 0,
    })
  })
})

describe('variantIdOf', () => {
  it('names the plan being edited, or null in the Structure tab', () => {
    expect(variantIdOf(createTestContext(makeProject(), { layer: planLayer }).ctx)).toBe(PLAN_ID)
    expect(variantIdOf(createTestContext(makeProject()).ctx)).toBe(null)
  })
})
