import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import { setBackdrop } from '../../model/backdrop'
import { sequentialIds } from '../../model/ids'
import {
  makeOpening,
  makeProject,
  makeRoom,
  makeWall,
  PLAN_ID,
  unwrap,
  withPlan,
} from '../../model/testing'
import type { Project } from '../../model/types'
import { addVariant } from '../../model/variants'
import {
  layoutSheet,
  legendRows,
  pageSize,
  scaleBarLength,
  type SheetRequest,
  type SheetResult,
  type Translate,
} from './sheet'
import { findAll, renderSvg, textOf, type SvgNode } from './svg'

const tEn = i18n.getFixedT('en')
const t: Translate = (key, params) => tEn(key, params ?? {})

/**
 * A 9000 × 5000 box of 300 mm exterior walls: with the wall thickness the drawing covers
 * x -150…9150 and y -150…5150, 9300 × 5300 mm. One room of 8700 × 4700 mm (40.9 m²) in
 * apartment A.
 */
function project(): Project {
  const exterior = { kind: 'exterior' as const, thickness: 300 }
  const walls = [
    makeWall('w1', [0, 0], [9000, 0], exterior),
    makeWall('w2', [9000, 0], [9000, 5000], exterior),
    makeWall('w3', [9000, 5000], [0, 5000], exterior),
    makeWall('w4', [0, 5000], [0, 0], exterior),
  ]
  return withPlan(makeProject({ walls }), {
    rooms: [
      makeRoom(
        'r1',
        [
          [150, 150],
          [8850, 150],
          [8850, 4850],
          [150, 4850],
        ],
        { name: 'Hall', unitId: 'u1' },
      ),
    ],
    units: [{ id: 'u1', name: 'Apartment A', color: '#2563eb' }],
  })
}

const withCopy = (p: Project) =>
  unwrap(addVariant(p, { id: 'plan-a', name: 'Plan A', copyFrom: PLAN_ID }, sequentialIds('c')))

const request = (overrides: Partial<SheetRequest> = {}): SheetRequest => ({
  variantIds: [PLAN_ID],
  target: { kind: 'pdf', paper: 'a4', orientation: 'landscape', scale: 'fit' },
  includeScan: false,
  includeDemolished: true,
  scanHref: null,
  language: 'en',
  t,
  date: '2026-12-06T12:00:00.000Z',
  ...overrides,
})

function sheetOf(result: SheetResult): {
  svg: SvgNode
  width: number
  height: number
  denominator: number
} {
  if (!result.ok) throw new Error(`Expected a sheet, got "${result.reason}"`)
  return result
}

const ofKind = (root: SvgNode, kind: string) => findAll(root, (n) => n.attrs['data-kind'] === kind)

describe('sheet helpers', () => {
  it('knows the paper sizes', () => {
    expect(pageSize('a4', 'portrait')).toEqual({ width: 210, height: 297 })
    expect(pageSize('a4', 'landscape')).toEqual({ width: 297, height: 210 })
    expect(pageSize('a3', 'landscape')).toEqual({ width: 420, height: 297 })
  })

  it('picks a round scale bar length of at most 40 mm on paper', () => {
    expect(scaleBarLength(50)).toBe(2000)
    expect(scaleBarLength(100)).toBe(2000)
    expect(scaleBarLength(200)).toBe(5000)
    expect(scaleBarLength(1000)).toBe(20_000)
  })

  it('counts legend rows: apartments, the total, and rooms in none if there are any', () => {
    expect(legendRows(project(), PLAN_ID)).toBe(2)
    const extra = withPlan(project(), {
      rooms: [
        ...project().variants[0].rooms,
        makeRoom('r2', [
          [200, 200],
          [1200, 200],
          [1200, 1200],
          [200, 1200],
        ]),
      ],
    })
    expect(legendRows(extra, PLAN_ID)).toBe(3)
  })
})

describe('layoutSheet for a PDF', () => {
  // A4 landscape: 277 mm wide inside the margins. Height left for the drawing:
  // 210 - 2 × 10 (margins) - 8 (heading) - (4 + 2 × 5) (legend) - 10 (gap) - 18 (title) = 140 mm.
  it('fits a plan at the smallest whole scale denominator that fits', () => {
    // max(9300 / 277, 5300 / 140) = 37.9, so 1:38.
    expect(layoutSheet(project(), request())).toMatchObject({
      ok: true,
      width: 297,
      height: 210,
      denominator: 38,
    })
  })

  it('draws at a chosen scale, centred in its column', () => {
    const sheet = sheetOf(
      layoutSheet(
        project(),
        request({ target: { kind: 'pdf', paper: 'a4', orientation: 'landscape', scale: 100 } }),
      ),
    )
    expect(sheet.denominator).toBe(100)
    // 93 × 53 mm centred in 277 × 140 mm from (10, 18), shifted by the -150 mm bounds.
    const placed = findAll(sheet.svg, (n) => String(n.attrs.transform ?? '').includes('scale('))
    expect(placed.map((n) => n.attrs.transform)).toEqual(['translate(103.5 63) scale(0.01)'])
    expect(findAll(placed[0], (n) => n.attrs['data-plan'] === PLAN_ID)).toHaveLength(1)
  })

  it('keeps the leaf of a door swinging out of the building inside the drawing area at "fit"', () => {
    const plain = project()
    const doored: Project = {
      ...plain,
      base: { ...plain.base, openings: [makeOpening('d1', 'w1', { offset: 1000 })] },
    }
    const sheet = sheetOf(layoutSheet(doored, request()))
    const [placed] = findAll(sheet.svg, (n) => String(n.attrs.transform ?? '').includes('scale('))
    const match = /^translate\((\S+) (\S+)\) scale\((\S+)\)$/.exec(String(placed.attrs.transform))
    if (!match) throw new Error('Expected a placed drawing')
    const [tx, ty, k] = match.slice(1).map(Number)
    const [door] = ofKind(placed, 'opening')
    const [leaf] = findAll(door, (n) => n.tag === 'line')
    const ends = [
      [leaf.attrs.x1, leaf.attrs.y1],
      [leaf.attrs.x2, leaf.attrs.y2],
    ].map(([x, y]) => ({ x: tx + Number(x) * k, y: ty + Number(y) * k }))
    // The leaf ends 900 mm above the top wall. The drawing area is x 10–287 and y 18–158.
    expect(Math.min(...ends.map((p) => p.y))).toBeLessThan(ty)
    for (const end of ends) {
      expect(end.x).toBeGreaterThanOrEqual(10)
      expect(end.x).toBeLessThanOrEqual(287)
      expect(end.y).toBeGreaterThanOrEqual(18)
      expect(end.y).toBeLessThanOrEqual(158)
    }
  })

  it('says when the plan does not fit at the chosen scale', () => {
    const two = withCopy(project())
    const compare = (paper: 'a4' | 'a3') =>
      layoutSheet(
        two,
        request({
          variantIds: [PLAN_ID, 'plan-a'],
          target: { kind: 'pdf', paper, orientation: 'portrait', scale: 100 },
        }),
      )
    // Two 90 mm columns on A4 portrait need 1:104; two 133.5 mm columns on A3 need 1:70.
    expect(compare('a4')).toEqual({ ok: false, reason: 'doesNotFit' })
    expect(compare('a3')).toMatchObject({ ok: true, denominator: 100 })
  })

  it('prints the title block: project, plan, date, scale, scale bar, and north arrow', () => {
    const turned: Project = { ...project(), northAngle: 90 }
    const sheet = sheetOf(
      layoutSheet(
        turned,
        request({ target: { kind: 'pdf', paper: 'a4', orientation: 'landscape', scale: 100 } }),
      ),
    )
    const [title] = ofKind(sheet.svg, 'title-block')
    const words = textOf(title)
    expect(words).toContain('Test plan')
    expect(words).toContain('Current · December 6, 2026')
    expect(words).toContain('Scale 1:100')
    expect(words).toContain('2 m')
    const [bar] = ofKind(title, 'scale-bar')
    expect(bar.attrs['data-length']).toBe(2000)
    const [arrow] = ofKind(title, 'north-arrow')
    expect(String(arrow.attrs.transform)).toMatch(/rotate\(90\)$/)
    expect(textOf(arrow)).toBe('N')
  })

  it('keeps the scale bar within 40 mm for a drawing about a metre across', () => {
    const tiny = makeProject({ walls: [makeWall('w1', [0, 0], [1000, 0])] })
    // 1000 × 100 mm fits at 1:4, where even a 500 mm bar would be 125 mm long.
    const sheet = sheetOf(layoutSheet(tiny, request()))
    expect(sheet.denominator).toBe(4)
    const [bar] = ofKind(sheet.svg, 'scale-bar')
    expect(bar.attrs['data-length']).toBe(100)
    expect(Number(bar.attrs['data-length']) / sheet.denominator).toBeLessThanOrEqual(40)
  })

  it('lists each apartment with its area, then the total, in the legend', () => {
    const sheet = sheetOf(layoutSheet(project(), request()))
    const [legend] = ofKind(sheet.svg, 'legend')
    expect(textOf(legend)).toBe('Apartment A40.9 m²Total40.9 m²')
    const [swatch] = findAll(legend, (n) => n.tag === 'rect')
    expect(swatch.attrs.fill).toBe('#2563eb')
  })

  it('adds the rooms in no apartment to the legend when there are any', () => {
    const extra = withPlan(project(), {
      rooms: [
        ...project().variants[0].rooms,
        makeRoom('r2', [
          [200, 200],
          [1200, 200],
          [1200, 1200],
          [200, 1200],
        ]),
      ],
    })
    const [legend] = ofKind(sheetOf(layoutSheet(extra, request())).svg, 'legend')
    expect(textOf(legend)).toContain('Not in an apartment1.0 m²')
  })

  it('puts two plans side by side at the same scale', () => {
    const sheet = sheetOf(
      layoutSheet(
        withCopy(project()),
        request({
          variantIds: [PLAN_ID, 'plan-a'],
          target: { kind: 'pdf', paper: 'a3', orientation: 'landscape', scale: 'fit' },
        }),
      ),
    )
    const columns = ofKind(sheet.svg, 'column')
    expect(columns).toHaveLength(2)
    expect(columns.map((c) => textOf(c.children[0] as SvgNode))).toEqual(['Current', 'Plan A'])
    const scales = findAll(sheet.svg, (n) =>
      String(n.attrs.transform ?? '').includes('scale('),
    ).map((n) => String(n.attrs.transform).replace(/^translate\([^)]*\) /, ''))
    expect(scales).toEqual([`scale(${1 / sheet.denominator})`, `scale(${1 / sheet.denominator})`])
  })

  it('includes the scan only when asked to and given', () => {
    const scanned = setBackdrop(project(), {
      imageId: 'img1',
      widthPx: 1200,
      heightPx: 800,
      source: { kind: 'image' },
    })
    const scans = (includeScan: boolean) =>
      ofKind(
        sheetOf(
          layoutSheet(scanned, request({ includeScan, scanHref: 'data:image/png;base64,AAAA' })),
        ).svg,
        'scan',
      )
    expect(scans(false)).toEqual([])
    expect(scans(true)).toHaveLength(1)
  })

  it('uses presentation attributes only', () => {
    const markup = renderSvg(sheetOf(layoutSheet(project(), request())).svg)
    expect(markup).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 297 210"/)
    expect(markup).not.toMatch(/ (style|class)=/)
  })

  it('says there is nothing to export for an empty plan', () => {
    expect(layoutSheet(makeProject(), request())).toEqual({ ok: false, reason: 'empty' })
  })
})

describe('layoutSheet for a PNG', () => {
  it('sizes the sheet around a drawing 180 mm on its long edge', () => {
    // 9300 / 180 = 51.7, so 1:52: the drawing is 178.8 × 101.9 mm.
    const sheet = sheetOf(layoutSheet(project(), request({ target: { kind: 'png' } })))
    expect(sheet.denominator).toBe(52)
    expect(sheet.width).toBeCloseTo(20 + 9300 / 52, 6)
    expect(sheet.height).toBeCloseTo(70 + 5300 / 52, 6)
  })

  it('leaves out the printed scale but keeps the scale bar', () => {
    const sheet = sheetOf(layoutSheet(project(), request({ target: { kind: 'png' } })))
    const [title] = ofKind(sheet.svg, 'title-block')
    expect(textOf(title)).not.toContain('Scale')
    expect(ofKind(title, 'scale-bar')).toHaveLength(1)
  })

  it('draws demolition only when asked to', () => {
    const project = withPlan(
      makeProject({
        walls: [
          makeWall('w1', [0, 0], [4000, 0], { thickness: 200 }),
          makeWall('w2', [4000, 0], [4000, 3000], { thickness: 200 }),
        ],
      }),
      { demolishedBaseWallIds: ['w2'] },
    )
    const kinds = (includeDemolished: boolean) => {
      const sheet = layoutSheet(project, request({ includeDemolished }))
      if (!sheet.ok) throw new Error(sheet.reason)
      return findAll(sheet.svg, (n) => n.attrs['data-kind'] === 'demolished-wall').length
    }
    expect(kinds(true)).toBe(1)
    expect(kinds(false)).toBe(0)
  })
})
