import { describe, expect, it } from 'vitest'
import {
  backdropCorners,
  backdropToModel,
  calibrateBackdrop,
  setBackdrop,
  straightenBackdrop,
  updateBackdropDisplay,
} from './backdrop'
import { makeProject, unwrap } from './testing'
import type { Backdrop, Project } from './types'

const image = { imageId: 'img1', widthPx: 2000, heightPx: 1000, source: { kind: 'image' as const } }

const withBackdrop = (overrides: Partial<Backdrop> = {}): Project => {
  const p = setBackdrop(makeProject(), image)
  if (!p.backdrop) throw new Error('missing backdrop')
  return { ...p, backdrop: { ...p.backdrop, ...overrides } }
}

const backdropOf = (p: Project): Backdrop => {
  if (!p.backdrop) throw new Error('missing backdrop')
  return p.backdrop
}

describe('setBackdrop', () => {
  it('shows a new scan 20 m wide, uncalibrated', () => {
    expect(withBackdrop().backdrop).toEqual({
      ...image,
      mmPerPx: 10,
      rotationDeg: 0,
      offset: { x: 0, y: 0 },
      opacity: 0.6,
      visible: true,
      calibrated: false,
    })
  })
})

describe('backdropToModel and backdropCorners', () => {
  it('maps pixels through scale, rotation, and offset', () => {
    const b = backdropOf(withBackdrop({ mmPerPx: 2, rotationDeg: 90, offset: { x: 100, y: 0 } }))
    const p = backdropToModel(b, { x: 10, y: 0 })
    expect(p.x).toBeCloseTo(100)
    expect(p.y).toBeCloseTo(20)
    expect(backdropCorners(backdropOf(withBackdrop()))).toEqual([
      { x: 0, y: 0 },
      { x: 20000, y: 0 },
      { x: 20000, y: 10000 },
      { x: 0, y: 10000 },
    ])
  })
})

describe('calibrateBackdrop', () => {
  it('scales the image so the picked distance has the real length', () => {
    const p = unwrap(calibrateBackdrop(withBackdrop(), { x: 0, y: 0 }, { x: 1000, y: 0 }, 2000))
    const b = backdropOf(p)
    expect(b.mmPerPx).toBe(20)
    expect(b.calibrated).toBe(true)
    expect(backdropToModel(b, { x: 100, y: 0 })).toEqual({ x: 2000, y: 0 })
  })

  it('keeps the first picked point in place', () => {
    const before = backdropOf(withBackdrop({ offset: { x: 500, y: 300 } }))
    const p1 = backdropToModel(before, { x: 50, y: 50 })
    const p2 = backdropToModel(before, { x: 150, y: 50 })
    const after = backdropOf(
      unwrap(calibrateBackdrop(withBackdrop({ offset: { x: 500, y: 300 } }), p1, p2, 3000)),
    )
    const moved = backdropToModel(after, { x: 50, y: 50 })
    expect(Math.abs(moved.x - p1.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(moved.y - p1.y)).toBeLessThanOrEqual(1)
    expect(after.offset.x).toBe(Math.round(after.offset.x))
  })

  it('rejects bad input', () => {
    const p = withBackdrop()
    expect(calibrateBackdrop(makeProject(), { x: 0, y: 0 }, { x: 10, y: 0 }, 10)).toEqual({
      ok: false,
      error: 'unknownElement',
    })
    expect(calibrateBackdrop(p, { x: 0, y: 0 }, { x: 0.5, y: 0 }, 10)).toEqual({
      ok: false,
      error: 'calibrationTooShort',
    })
    expect(calibrateBackdrop(p, { x: 0, y: 0 }, { x: 10, y: 0 }, 0)).toEqual({
      ok: false,
      error: 'invalidValue',
    })
  })
})

describe('straightenBackdrop', () => {
  it('rotates a slightly tilted line to level', () => {
    const p = withBackdrop({ mmPerPx: 1 })
    const after = backdropOf(unwrap(straightenBackdrop(p, { x: 0, y: 0 }, { x: 1000, y: 50 })))
    const left = backdropToModel(after, { x: 0, y: 0 })
    const right = backdropToModel(after, { x: 1000, y: 50 })
    expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1)
    expect(after.rotationDeg).toBeGreaterThan(356)
  })

  it('rotates a nearly vertical line to upright', () => {
    const p = withBackdrop({ mmPerPx: 1 })
    const after = backdropOf(unwrap(straightenBackdrop(p, { x: 0, y: 0 }, { x: 30, y: 1000 })))
    const top = backdropToModel(after, { x: 0, y: 0 })
    const bottom = backdropToModel(after, { x: 30, y: 1000 })
    expect(Math.abs(top.x - bottom.x)).toBeLessThanOrEqual(1)
  })
})

describe('updateBackdropDisplay', () => {
  it('changes opacity and visibility, and validates opacity', () => {
    const p = unwrap(updateBackdropDisplay(withBackdrop(), { opacity: 0.3, visible: false }))
    expect(p.backdrop).toMatchObject({ opacity: 0.3, visible: false })
    expect(updateBackdropDisplay(withBackdrop(), { opacity: 2 })).toEqual({
      ok: false,
      error: 'invalidValue',
    })
  })
})
