import { describe, expect, it } from 'vitest'
import { sequentialIds } from './ids'
import {
  addOpening,
  clampOpeningOffsets,
  hitTestOpening,
  moveOpening,
  updateOpenings,
} from './openings'
import { makeOpening, makeProject, makeWall, unwrap } from './testing'

const wall = makeWall('w1', [0, 0], [4000, 0])
const withWall = () => makeProject({ walls: [wall] })
const withDoor = (offset: number) =>
  makeProject({ walls: [wall], openings: [makeOpening('o1', 'w1', { offset })] })

describe('addOpening', () => {
  it('centres a door on the clicked position', () => {
    const p = unwrap(addOpening(withWall(), 'w1', 'door', 2000, sequentialIds('o')))
    expect(p.base.openings).toEqual([
      {
        id: 'o1',
        wallId: 'w1',
        kind: 'door',
        offset: 1550,
        width: 900,
        height: 2100,
        sill: 0,
        hinge: 'a',
        swing: 'left',
      },
    ])
  })

  it('uses window defaults for windows', () => {
    const p = unwrap(addOpening(withWall(), 'w1', 'window', 2000, sequentialIds('o')))
    expect(p.base.openings[0]).toMatchObject({ offset: 1400, width: 1200, height: 1200, sill: 900 })
  })

  it('keeps the opening on the wall', () => {
    const near = unwrap(addOpening(withWall(), 'w1', 'door', 100, sequentialIds('o')))
    const far = unwrap(addOpening(withWall(), 'w1', 'door', 3990, sequentialIds('o')))
    expect(near.base.openings[0].offset).toBe(0)
    expect(far.base.openings[0].offset).toBe(3100)
  })

  it('rejects openings wider than the wall', () => {
    const short = makeProject({ walls: [makeWall('s', [0, 0], [800, 0])] })
    expect(addOpening(short, 's', 'door', 400, sequentialIds())).toEqual({
      ok: false,
      error: 'openingDoesNotFit',
    })
  })

  it('rejects overlapping openings but allows touching ones', () => {
    const p = withDoor(1550) // occupies 1550–2450
    expect(addOpening(p, 'w1', 'door', 2300, sequentialIds())).toEqual({
      ok: false,
      error: 'openingOverlaps',
    })
    expect(addOpening(p, 'w1', 'door', 2900, sequentialIds()).ok).toBe(true) // 2450–3350
  })

  it('rejects unknown walls', () => {
    expect(addOpening(withWall(), 'nope', 'door', 0, sequentialIds())).toEqual({
      ok: false,
      error: 'unknownElement',
    })
  })
})

describe('moveOpening', () => {
  it('slides the opening along its wall and clamps it', () => {
    expect(unwrap(moveOpening(withDoor(0), 'o1', 1000)).base.openings[0].offset).toBe(550)
    expect(unwrap(moveOpening(withDoor(0), 'o1', 9999)).base.openings[0].offset).toBe(3100)
  })

  it('rejects moves onto another opening', () => {
    const p = makeProject({
      walls: [wall],
      openings: [makeOpening('o1', 'w1', { offset: 0 }), makeOpening('o2', 'w1', { offset: 3000 })],
    })
    expect(moveOpening(p, 'o1', 3200)).toEqual({ ok: false, error: 'openingOverlaps' })
  })
})

describe('updateOpenings', () => {
  it('leaves fields alone when the patch has them as undefined', () => {
    const before = withDoor(3000).base.openings[0]
    const p = unwrap(updateOpenings(withDoor(3000), ['o1'], { width: undefined, sill: undefined }))
    expect(p.base.openings[0]).toEqual(before)
  })

  it('changes the width and keeps the opening on the wall', () => {
    const p = unwrap(updateOpenings(withDoor(3000), ['o1'], { width: 1200 }))
    expect(p.base.openings[0]).toMatchObject({ width: 1200, offset: 2800 })
  })

  it("applies the new kind's height and sill unless they are given", () => {
    const p = unwrap(updateOpenings(withDoor(0), ['o1'], { kind: 'window' }))
    expect(p.base.openings[0]).toMatchObject({
      kind: 'window',
      width: 900,
      height: 1200,
      sill: 900,
    })
    const q = unwrap(updateOpenings(withDoor(0), ['o1'], { kind: 'window', sill: 800 }))
    expect(q.base.openings[0].sill).toBe(800)
  })

  it('flips hinge and swing', () => {
    const p = unwrap(updateOpenings(withDoor(0), ['o1'], { hinge: 'b', swing: 'right' }))
    expect(p.base.openings[0]).toMatchObject({ hinge: 'b', swing: 'right' })
  })

  it('rejects invalid values', () => {
    expect(updateOpenings(withDoor(0), ['o1'], { width: 0 })).toEqual({
      ok: false,
      error: 'invalidValue',
    })
    expect(updateOpenings(withDoor(0), ['o1'], { sill: -1 })).toEqual({
      ok: false,
      error: 'invalidValue',
    })
    expect(updateOpenings(withDoor(0), ['o1'], { width: 5000 })).toEqual({
      ok: false,
      error: 'openingDoesNotFit',
    })
  })

  it('rejects updates that create overlaps', () => {
    const p = makeProject({
      walls: [wall],
      openings: [makeOpening('o1', 'w1', { offset: 0 }), makeOpening('o2', 'w1', { offset: 1000 })],
    })
    expect(updateOpenings(p, ['o1'], { width: 1500 })).toEqual({
      ok: false,
      error: 'openingOverlaps',
    })
  })
})

describe('clampOpeningOffsets', () => {
  it('pulls openings back onto shortened walls', () => {
    const p = makeProject({
      walls: [makeWall('w1', [0, 0], [2000, 0])],
      openings: [makeOpening('o1', 'w1', { offset: 1500 })],
    })
    expect(clampOpeningOffsets(p).base.openings[0].offset).toBe(1100)
  })

  it('returns the same project when nothing changes', () => {
    const p = withDoor(0)
    expect(clampOpeningOffsets(p)).toBe(p)
  })
})

describe('hitTestOpening', () => {
  it('finds the opening under the point', () => {
    const p = withDoor(1550)
    expect(hitTestOpening(p, { x: 2000, y: 20 }, 10)?.id).toBe('o1')
    expect(hitTestOpening(p, { x: 500, y: 0 }, 10)).toBe(null)
  })
})
