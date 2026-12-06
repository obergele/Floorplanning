import { describe, expect, it } from 'vitest'
import { roomArea, summarizeVariant, unitLabelPoint } from './areas'
import { emptyVariant } from './project'
import { makeRoom } from './testing'
import type { Variant } from './types'

// 4000 × 3000 = 12 000 000 mm², centroid (2000, 1500)
const living = makeRoom(
  'r1',
  [
    [0, 0],
    [4000, 0],
    [4000, 3000],
    [0, 3000],
  ],
  { unitId: 'u1' },
)
// 2500 × 2000 = 5 000 000 mm², centroid (5250, 1000)
const bedroom = makeRoom(
  'r2',
  [
    [4000, 0],
    [6500, 0],
    [6500, 2000],
    [4000, 2000],
  ],
  { unitId: 'u1' },
)
// Triangle 3000 × 2000 / 2 = 3 000 000 mm², in no apartment
const hall = makeRoom('r3', [
  [0, 3000],
  [3000, 3000],
  [0, 5000],
])
// L shape: 2000 × 2000 − 1000 × 1000 = 3 000 000 mm²; its apartment no longer exists
const storage = makeRoom(
  'r4',
  [
    [10000, 0],
    [12000, 0],
    [12000, 1000],
    [11000, 1000],
    [11000, 2000],
    [10000, 2000],
  ],
  { unitId: 'gone' },
)

const u1 = { id: 'u1', name: 'A', color: '#2563eb' }
const u2 = { id: 'u2', name: 'B', color: '#db2777' }

const variant = (): Variant => ({
  ...emptyVariant('v1', 'Plan A'),
  units: [u1, u2],
  rooms: [living, bedroom, hall, storage],
})

describe('roomArea', () => {
  it('is the polygon area in mm²', () => {
    expect(roomArea(living)).toBe(12_000_000)
    expect(roomArea(hall)).toBe(3_000_000)
    expect(roomArea(storage)).toBe(3_000_000)
  })
})

describe('summarizeVariant', () => {
  it('sums rooms per apartment, outside apartments, and in total', () => {
    expect(summarizeVariant(variant())).toEqual({
      units: [
        { unit: u1, area: 17_000_000, roomCount: 2 },
        { unit: u2, area: 0, roomCount: 0 },
      ],
      unassignedArea: 6_000_000, // hall + storage, whose apartment is gone
      totalArea: 23_000_000,
    })
  })

  it('is all zero for an empty plan', () => {
    expect(summarizeVariant(emptyVariant('v1', 'Plan A'))).toEqual({
      units: [],
      unassignedArea: 0,
      totalArea: 0,
    })
  })
})

describe('unitLabelPoint', () => {
  it("weights the rooms' centroids by area", () => {
    // x = (2000 × 12 + 5250 × 5) / 17 = 50 250 / 17; y = (1500 × 12 + 1000 × 5) / 17 = 23 000 / 17
    const p = unitLabelPoint(variant(), 'u1')
    expect(p?.x).toBeCloseTo(2955.882, 2)
    expect(p?.y).toBeCloseTo(1352.941, 2)
  })

  it('is null for apartments without rooms', () => {
    expect(unitLabelPoint(variant(), 'u2')).toBe(null)
    expect(unitLabelPoint(variant(), 'nope')).toBe(null)
  })
})
