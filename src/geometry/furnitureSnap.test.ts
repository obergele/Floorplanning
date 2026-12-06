import { describe, expect, it } from 'vitest'
import { backAgainst, snapToWallFace } from './furnitureSnap'
import { wallFaces, type WallLike } from './wallShape'

const wall = (id: string, a: [number, number], b: [number, number], thickness = 100): WallLike => ({
  id,
  a: { x: a[0], y: a[1] },
  b: { x: b[0], y: b[1] },
  thickness,
})

/** One wall along y = 0, 100 mm thick: its lower face is at y = 50, its upper face at y = -50. */
const faces = wallFaces([wall('w1', [0, 0], [4000, 0])])

describe('backAgainst', () => {
  it('turns the back edge toward the wall', () => {
    expect(backAgainst({ x: 0, y: 1 })).toBe(0)
    expect(backAgainst({ x: -1, y: 0 })).toBe(90)
    expect(backAgainst({ x: 0, y: -1 })).toBe(180)
    expect(backAgainst({ x: 1, y: 0 })).toBe(270)
  })
})

describe('snapToWallFace', () => {
  it('puts a box flush against the face in front of it, back to the wall', () => {
    // A 2000 mm deep bed whose centre is 1050 mm below the face: within 1000 + 120.
    expect(snapToWallFace({ x: 2000, y: 1100 }, 2000, faces, 120)).toEqual({
      center: { x: 2000, y: 1050 },
      rotationDeg: 0,
    })
  })

  it('pulls out a box that overlaps the wall', () => {
    expect(snapToWallFace({ x: 2000, y: 600 }, 2000, faces, 120)).toEqual({
      center: { x: 2000, y: 1050 },
      rotationDeg: 0,
    })
  })

  it('faces the other way on the other side of the wall', () => {
    expect(snapToWallFace({ x: 2000, y: -1000 }, 2000, faces, 120)).toEqual({
      center: { x: 2000, y: -1050 },
      rotationDeg: 180,
    })
  })

  it('leaves a box alone that is too far from a face or beyond its ends', () => {
    expect(snapToWallFace({ x: 2000, y: 1200 }, 2000, faces, 120)).toBe(null)
    expect(snapToWallFace({ x: 5000, y: 1000 }, 2000, faces, 120)).toBe(null)
  })

  it('prefers the face its back edge is closest to', () => {
    // Two walls 1000 mm apart; their facing faces are at y = 50 and y = 950.
    const corridor = wallFaces([wall('w1', [0, 0], [4000, 0]), wall('w2', [0, 1000], [4000, 1000])])
    expect(snapToWallFace({ x: 2000, y: 400 }, 600, corridor, 400)).toEqual({
      center: { x: 2000, y: 350 },
      rotationDeg: 0,
    })
    expect(snapToWallFace({ x: 2000, y: 600 }, 600, corridor, 400)).toEqual({
      center: { x: 2000, y: 650 },
      rotationDeg: 180,
    })
  })

  it('turns its back to an upright wall', () => {
    const upright = wallFaces([wall('w3', [0, 0], [0, 3000])])
    expect(snapToWallFace({ x: 500, y: 1500 }, 800, upright, 100)).toEqual({
      center: { x: 450, y: 1500 },
      rotationDeg: 270,
    })
  })
})
