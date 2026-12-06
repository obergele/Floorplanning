import { describe, expect, it } from 'vitest'
import {
  FURNITURE,
  FURNITURE_CATEGORIES,
  GENERIC_BOX_ID,
  findFurnitureDef,
  furnitureDefFor,
  type SymbolShape,
} from './furniture'
import { furnitureLabelSize, symbolShapes } from './symbols'

/** Rounds every number to a millionth, so fractions times sizes compare exactly. */
const rounded = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value, (_key, v: unknown) =>
      typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v,
    ),
  )

const coordinates = (s: SymbolShape): number[] => {
  switch (s.kind) {
    case 'rect':
      return [s.x, s.y, s.x + s.w, s.y + s.h]
    case 'ellipse':
      return [s.cx - s.rx, s.cy - s.ry, s.cx + s.rx, s.cy + s.ry]
    case 'line':
      return [s.x1, s.y1, s.x2, s.y2]
  }
}

describe('furniture catalog', () => {
  it('holds the 25 items of the spec and a generic box, each with its own id', () => {
    expect(FURNITURE).toHaveLength(26)
    expect(new Set(FURNITURE.map((d) => d.id)).size).toBe(26)
    expect(findFurnitureDef(GENERIC_BOX_ID)?.category).toBe('generic')
  })

  it('fills every category, in the order of the categories', () => {
    const used = [...new Set(FURNITURE.map((d) => d.category))]
    expect(used).toEqual(FURNITURE_CATEGORIES)
  })

  it('gives every item a real-world size in whole millimetres', () => {
    expect(findFurnitureDef('doubleBed')).toMatchObject({ width: 1600, depth: 2000 })
    expect(findFurnitureDef('saunaBench')).toMatchObject({ width: 1800, depth: 600 })
    for (const def of FURNITURE) {
      expect(Number.isInteger(def.width) && def.width > 0, def.id).toBe(true)
      expect(Number.isInteger(def.depth) && def.depth > 0, def.id).toBe(true)
    }
  })

  it('keeps every symbol detail inside the item', () => {
    for (const def of FURNITURE) {
      for (const shape of def.details) {
        for (const c of coordinates(shape)) {
          expect(c, def.id).toBeGreaterThanOrEqual(0)
          expect(c, def.id).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  it('draws unknown items, e.g. from a newer version of the app, as the plain box', () => {
    expect(findFurnitureDef('fromTheFuture')).toBeUndefined()
    expect(furnitureDefFor('fromTheFuture').id).toBe(GENERIC_BOX_ID)
    expect(furnitureDefFor('sofa').id).toBe('sofa')
  })
})

describe('symbolShapes', () => {
  it('puts the outline first and scales the details to the item', () => {
    expect(rounded(symbolShapes(furnitureDefFor('singleBed'), 900, 2000))).toEqual([
      { kind: 'rect', x: 0, y: 0, width: 900, height: 2000, r: 30 },
      { kind: 'rect', x: 90, y: 80, width: 720, height: 240, r: 40 },
      { kind: 'line', x1: 0, y1: 600, x2: 900, y2: 600 },
    ])
  })

  it('stretches ellipses with the item', () => {
    const [, burner] = symbolShapes(furnitureDefFor('stove'), 600, 1200)
    expect(rounded(burner)).toEqual({ kind: 'ellipse', cx: 180, cy: 360, rx: 84, ry: 168 })
  })

  it('keeps corner radii within half the shorter side', () => {
    const [outline] = symbolShapes(furnitureDefFor('sofa'), 100, 80)
    expect(outline).toMatchObject({ kind: 'rect', r: 40 })
  })
})

describe('furnitureLabelSize', () => {
  it('is a fifth of the shorter side, between 80 and 200 mm', () => {
    expect(furnitureLabelSize(900, 2000)).toBe(180)
    expect(furnitureLabelSize(300, 800)).toBe(80)
    expect(furnitureLabelSize(2000, 1600)).toBe(200)
  })
})
