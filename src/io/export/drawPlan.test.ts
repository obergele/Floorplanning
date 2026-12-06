import { describe, expect, it } from 'vitest'
import { setBackdrop } from '../../model/backdrop'
import {
  makeFurniture,
  makeOpening,
  makeProject,
  makeRoom,
  makeWall,
  PLAN_ID,
  withPlan,
} from '../../model/testing'
import { drawPlan, type DrawPlanOptions } from './drawPlan'
import { FONT_FAMILY } from './style'
import { findAll, renderSvg, textOf, type SvgNode } from './svg'

/**
 * A 4000 × 3000 box: exterior w1 with door d1 (the apartment's entrance), load-bearing w2 with
 * opening o2 (both demolished in the plan), partition w3 with window win1, and the plan's own
 * wall n1 closing the box. One room in apartment A, and a sofa turned a quarter.
 */
function planned() {
  const structure = makeProject({
    walls: [
      makeWall('w1', [0, 0], [4000, 0], { kind: 'exterior', thickness: 300 }),
      makeWall('w2', [4000, 0], [4000, 3000], { kind: 'loadBearing', thickness: 200 }),
      makeWall('w3', [4000, 3000], [0, 3000]),
    ],
    openings: [
      makeOpening('d1', 'w1', { offset: 1000 }),
      makeOpening('o2', 'w2', { offset: 500 }),
      makeOpening('win1', 'w3', { kind: 'window', offset: 1000, width: 1200, sill: 900 }),
    ],
  })
  return withPlan(structure, {
    demolishedBaseWallIds: ['w2'],
    walls: [makeWall('n1', [0, 3000], [0, 0])],
    rooms: [
      makeRoom(
        'r1',
        [
          [0, 0],
          [4000, 0],
          [4000, 3000],
          [0, 3000],
        ],
        { name: 'Living room', unitId: 'u1' },
      ),
    ],
    units: [{ id: 'u1', name: 'Apartment A', color: '#db2777', entranceOpeningIds: ['d1'] }],
    furniture: [
      makeFurniture('f1', [2000, 1500], {
        catalogId: 'sofa',
        width: 2000,
        depth: 900,
        rotationDeg: 90,
        label: 'Couch',
      }),
    ],
  })
}

const draw = (options: Partial<DrawPlanOptions> = {}, project = planned()) =>
  drawPlan(project, PLAN_ID, {
    unitsPerMm: 100,
    language: 'en',
    scanHref: null,
    includeDemolished: true,
    ...options,
  })

const ofKind = (root: SvgNode, kind: string) => findAll(root, (n) => n.attrs['data-kind'] === kind)
const idsOf = (nodes: SvgNode[]) => nodes.map((n) => n.attrs['data-id'])

describe('drawPlan', () => {
  it('draws standing walls by kind, new walls in teal, and demolished walls dashed', () => {
    const root = draw()
    const walls = ofKind(root, 'wall')
    expect(idsOf(walls)).toEqual(['w1', 'w3', 'n1'])
    expect(walls.map((w) => w.attrs.fill)).toEqual(['#1f2933', '#7b8794', '#0f766e'])
    const [demolished] = ofKind(root, 'demolished-wall')
    expect(demolished.attrs).toMatchObject({
      'data-id': 'w2',
      fill: 'none',
      stroke: '#dc2626',
      'stroke-dasharray': '150 100',
    })
    expect(Number(demolished.attrs['stroke-width'])).toBeCloseTo(30)
  })

  it('draws openings, demolished ones dashed and the entrance in its apartment colour', () => {
    const root = draw()
    expect(idsOf(ofKind(root, 'opening'))).toEqual(['d1', 'win1'])
    expect(idsOf(ofKind(root, 'demolished-opening'))).toEqual(['o2'])
    const [door] = ofKind(root, 'opening')
    const strokes = findAll(door, (n) => n.tag === 'line' || n.tag === 'path').map(
      (n) => n.attrs.stroke,
    )
    expect(strokes).toEqual(['#db2777', '#db2777'])
    const [, win] = ofKind(root, 'opening')
    expect(findAll(win, (n) => n.tag === 'line').map((n) => n.attrs.stroke)).toEqual([
      '#1f2933',
      '#1f2933',
    ])
  })

  it("fills rooms with their apartment's colour and labels rooms and apartments", () => {
    const root = draw()
    const [room] = ofKind(root, 'room')
    expect(room.attrs).toMatchObject({ fill: '#db2777', 'fill-opacity': 0.25 })
    expect(ofKind(root, 'room-label').map(textOf)).toEqual(['Living room12.0 m²'])
    const [unit] = ofKind(root, 'unit-label')
    expect(textOf(unit)).toBe('Apartment A · 12.0 m²')
    expect(unit.attrs['font-weight']).toBe('bold')
  })

  it('draws furniture turned, with its label upright', () => {
    const [sofa] = ofKind(draw(), 'furniture')
    const [turned, label] = sofa.children as SvgNode[]
    expect(turned.attrs.transform).toBe('translate(2000 1500) rotate(90) translate(-1000 -450)')
    expect((turned.children[0] as SvgNode).attrs).toMatchObject({
      fill: '#ffffff',
      stroke: '#334155',
    })
    expect(label.tag).toBe('text')
    expect(textOf(label)).toBe('Couch')
  })

  it('draws in the canvas order', () => {
    const kinds = findAll(draw(), (n) => n.attrs['data-kind'] !== undefined).map(
      (n) => n.attrs['data-kind'],
    )
    const first = (kind: string) => kinds.indexOf(kind)
    expect(first('room')).toBeLessThan(first('furniture'))
    expect(first('furniture')).toBeLessThan(first('wall'))
    expect(first('wall')).toBeLessThan(first('opening'))
    expect(first('opening')).toBeLessThan(first('room-label'))
    expect(first('room-label')).toBeLessThan(first('unit-label'))
  })

  it('sizes lines and text on paper, whatever the scale', () => {
    const [label] = ofKind(draw({ unitsPerMm: 50 }), 'room-label')
    const [name] = label.children as SvgNode[]
    expect(Number(name.attrs['font-size'])).toBeCloseTo(120)
  })

  it('includes the scan only when it is given', () => {
    const scanned = setBackdrop(planned(), {
      imageId: 'img1',
      widthPx: 2000,
      heightPx: 1000,
      source: { kind: 'image' },
    })
    expect(ofKind(draw({}, scanned), 'scan')).toEqual([])
    const [scan] = ofKind(draw({ scanHref: 'data:image/png;base64,AAAA' }, scanned), 'scan')
    expect(scan.attrs).toMatchObject({
      href: 'data:image/png;base64,AAAA',
      width: 2000,
      height: 1000,
      transform: 'translate(0 0) rotate(0) scale(10)',
    })
  })

  it('uses presentation attributes only, and the export font for all text', () => {
    const root = draw()
    expect(findAll(root, (n) => 'class' in n.attrs || 'style' in n.attrs)).toEqual([])
    const texts = findAll(root, (n) => n.tag === 'text')
    expect(texts.length).toBeGreaterThan(0)
    expect(texts.every((n) => n.attrs['font-family'] === FONT_FAMILY)).toBe(true)
    expect(renderSvg(root)).not.toMatch(/ (style|class)=/)
  })

  it('can leave out demolished walls and openings, keeping everything that stands', () => {
    const root = draw({ includeDemolished: false })
    expect(ofKind(root, 'demolished-wall')).toHaveLength(0)
    expect(ofKind(root, 'demolished-opening')).toHaveLength(0)
    expect(idsOf(ofKind(root, 'wall'))).toEqual(['w1', 'w3', 'n1'])
    expect(idsOf(ofKind(root, 'opening'))).toEqual(['d1', 'win1'])
  })
})
