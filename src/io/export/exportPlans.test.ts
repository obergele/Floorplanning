import { describe, expect, it, vi } from 'vitest'
import i18n from '../../i18n'
import { setBackdrop } from '../../model/backdrop'
import { sequentialIds } from '../../model/ids'
import { makeProject, makeWall, PLAN_ID, unwrap, withPlan } from '../../model/testing'
import type { Project } from '../../model/types'
import { addVariant } from '../../model/variants'
import {
  blobToDataUrl,
  exportFileName,
  exportPlans,
  type ExportRenderers,
  type ExportRequest,
} from './exportPlans'
import { pngSize } from './png'

const tEn = i18n.getFixedT('en')

const house = (length = 9000): Project => ({
  ...makeProject({ walls: [makeWall('w1', [0, 0], [length, 0], { thickness: 300 })] }),
  name: 'House',
})

function renderers() {
  return {
    png: vi.fn<ExportRenderers['png']>(async () => new Blob(['png'], { type: 'image/png' })),
    pdf: vi.fn<ExportRenderers['pdf']>(async () => new Blob(['pdf'], { type: 'application/pdf' })),
  }
}

const request = (overrides: Partial<ExportRequest> = {}): ExportRequest => ({
  project: house(),
  images: {},
  variantIds: [PLAN_ID],
  format: { kind: 'pdf', paper: 'a4', orientation: 'landscape', scale: 'fit' },
  includeScan: false,
  includeDemolished: true,
  language: 'en',
  t: (key, params) => tEn(key, params ?? {}),
  now: '2026-12-06T12:00:00.000Z',
  ...overrides,
})

describe('pngSize', () => {
  it('makes the long edge 1200 px at 1×, 2400 px at 2×, and 4800 px at 4×', () => {
    expect(pngSize(300, 200, 1)).toEqual({ width: 1200, height: 800 })
    expect(pngSize(200, 300, 4)).toEqual({ width: 3200, height: 4800 })
    expect(pngSize(198.846, 171.923, 2)).toEqual({ width: 2400, height: 2075 })
  })
})

describe('exportFileName', () => {
  it('names the file after the project and plans, without characters files cannot have', () => {
    expect(exportFileName({ ...house(), name: 'Talo: A/B' }, [PLAN_ID], 'pdf')).toBe(
      'Talo- A-B - Current.pdf',
    )
  })
})

describe('blobToDataUrl', () => {
  it('reads a blob as a data URL', async () => {
    expect(await blobToDataUrl(new Blob(['scan'], { type: 'image/png' }))).toBe(
      'data:image/png;base64,c2Nhbg==',
    )
  })
})

describe('exportPlans', () => {
  it('renders a PDF on the chosen paper, titled after the project and plan', async () => {
    const r = renderers()
    const result = await exportPlans(request(), r)
    expect(result).toMatchObject({ ok: true, fileName: 'House - Current.pdf' })
    expect(r.pdf).toHaveBeenCalledTimes(1)
    const [svg, width, height, title] = r.pdf.mock.calls[0]
    expect([width, height, title]).toEqual([297, 210, 'House - Current'])
    expect(svg).toMatch(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 297 210" width="297" height="210">/,
    )
    expect(r.png).not.toHaveBeenCalled()
  })

  it('renders a PNG with its pixel size in the markup', async () => {
    const r = renderers()
    const result = await exportPlans(request({ format: { kind: 'png', factor: 1 } }), r)
    expect(result).toMatchObject({ ok: true, fileName: 'House - Current.png' })
    const [svg, width, height] = r.png.mock.calls[0]
    expect(Math.max(width, height)).toBe(1200)
    expect(svg).toContain(` width="${width}" height="${height}"`)
  })

  it('embeds the scan as a data URL only when it is included', async () => {
    const scanned = setBackdrop(house(), {
      imageId: 'img1',
      widthPx: 1200,
      heightPx: 800,
      source: { kind: 'image' },
    })
    const images = { img1: new Blob(['scan'], { type: 'image/png' }) }
    const r = renderers()
    await exportPlans(request({ project: scanned, images, includeScan: true }), r)
    expect(r.pdf.mock.calls[0][0]).toContain('href="data:image/png;base64,c2Nhbg=="')
    await exportPlans(request({ project: scanned, images }), r)
    expect(r.pdf.mock.calls[1][0]).not.toContain('data:image')
  })

  it('exports two compared plans into one file', async () => {
    const two = unwrap(addVariant(house(), { id: 'plan-b', name: 'Plan B' }, sequentialIds('c')))
    const r = renderers()
    const result = await exportPlans(
      request({
        project: two,
        variantIds: [PLAN_ID, 'plan-b'],
        format: { kind: 'pdf', paper: 'a3', orientation: 'landscape', scale: 'fit' },
      }),
      r,
    )
    expect(result).toMatchObject({ ok: true, fileName: 'House - Current - Plan B.pdf' })
    expect(r.pdf.mock.calls[0][3]).toBe('House - Current - Plan B')
  })

  it('passes on why nothing could be exported, without rendering', async () => {
    const r = renderers()
    expect(await exportPlans(request({ project: makeProject() }), r)).toEqual({
      ok: false,
      reason: 'empty',
    })
    // A 20 m wall at 1:50 is 400 mm long; A4 landscape has 277 mm.
    const long = request({
      project: house(20_000),
      format: { kind: 'pdf', paper: 'a4', orientation: 'landscape', scale: 50 },
    })
    expect(await exportPlans(long, r)).toEqual({ ok: false, reason: 'doesNotFit' })
    expect(r.pdf).not.toHaveBeenCalled()
    expect(r.png).not.toHaveBeenCalled()
  })

  it('passes the demolition choice on to the drawing', async () => {
    const r = renderers()
    const project = withPlan(
      {
        ...house(),
        base: {
          ...house().base,
          walls: [...house().base.walls, makeWall('w9', [0, 500], [3000, 500])],
        },
      },
      { demolishedBaseWallIds: ['w9'] },
    )
    await exportPlans(request({ project, includeDemolished: false }), r)
    expect(r.pdf.mock.calls[0][0]).not.toContain('demolished-wall')
    await exportPlans(request({ project, includeDemolished: true }), r)
    expect(r.pdf.mock.calls[1][0]).toContain('demolished-wall')
  })
})
