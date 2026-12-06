import { formatArea, formatDay, formatMetres } from '../../i18n/format'
import type { Language } from '../../i18n/language'
import { summarizeVariant } from '../../model/areas'
import { findVariant } from '../../model/layers'
import type { Project, Variant } from '../../model/types'
import { exportBounds } from './bounds'
import { drawPlan } from './drawPlan'
import { FONT_FAMILY, INK, LINE, TEXT } from './style'
import { el, num, type SvgNode } from './svg'

export type Paper = 'a4' | 'a3'
export type Orientation = 'portrait' | 'landscape'
export type ScaleChoice = 50 | 100 | 'fit'
export type SheetTarget =
  { kind: 'png' } | { kind: 'pdf'; paper: Paper; orientation: Orientation; scale: ScaleChoice }

/** Translates an i18n key; the caller passes i18next's t, so this module stays pure. */
export type Translate = (key: string, params?: Record<string, string | number>) => string

export interface SheetRequest {
  /** One plan, or two shown side by side. */
  variantIds: readonly string[]
  target: SheetTarget
  includeScan: boolean
  includeDemolished: boolean
  /** The scan as a data: URL. Null when only checking the layout; the scan still takes room. */
  scanHref: string | null
  language: Language
  t: Translate
  /** ISO time; its date is printed in the title block. */
  date: string
}

export type SheetResult =
  | { ok: true; svg: SvgNode; width: number; height: number; denominator: number }
  | { ok: false; reason: 'empty' | 'doesNotFit' }

/** Portrait paper sizes, millimetres. */
const PAPER: Record<Paper, { width: number; height: number }> = {
  a4: { width: 210, height: 297 },
  a3: { width: 297, height: 420 },
}

export function pageSize(
  paper: Paper,
  orientation: Orientation,
): { width: number; height: number } {
  const { width, height } = PAPER[paper]
  return orientation === 'portrait' ? { width, height } : { width: height, height: width }
}

/** The layout, millimetres on paper (decision 11). */
export const SHEET = {
  margin: 10,
  gap: 10,
  heading: 8,
  legendTop: 4,
  legendRow: 5,
  title: 18,
  pngDrawing: 180,
  pngMinColumn: 70,
} as const

const SCALE_BAR_LENGTHS = [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000]

/** The scale bar's length in plan millimetres: the longest round length at most 40 mm on paper. */
export function scaleBarLength(denominator: number): number {
  const fitting = SCALE_BAR_LENGTHS.filter((length) => length / denominator <= 40)
  return fitting.at(-1) ?? SCALE_BAR_LENGTHS[0]
}

/** Rows in a plan's legend: one per apartment, the total, and rooms in none if there are any. */
export function legendRows(project: Project, variantId: string): number {
  const variant = findVariant(project, variantId)
  if (!variant) return 1
  const summary = summarizeVariant(variant)
  return summary.units.length + 1 + (summary.unassignedArea > 0 ? 1 : 0)
}

type Attrs = SvgNode['attrs']

const label = (content: string, x: number, y: number, size: number, extra: Attrs = {}): SvgNode =>
  el('text', { x, y, 'font-size': size, 'font-family': FONT_FAMILY, fill: INK, ...extra }, content)

function legend(variant: Variant, x: number, top: number, width: number, request: SheetRequest) {
  const { language, t } = request
  const summary = summarizeVariant(variant)
  const right = x + width
  const end: Attrs = { 'text-anchor': 'end' }
  const bold: Attrs = { 'font-weight': 'bold' }
  const rows: SvgNode[] = []
  let y = top + SHEET.legendRow - 1.2 // baseline of the first row
  for (const { unit, area } of summary.units) {
    rows.push(
      el('rect', { x, y: y - 3, width: 3.4, height: 3.4, fill: unit.color }),
      label(unit.name, x + 5, y, TEXT.legend),
      label(formatArea(area, language), right, y, TEXT.legend, end),
    )
    y += SHEET.legendRow
  }
  rows.push(
    label(t('props.total'), x, y, TEXT.legend, bold),
    label(formatArea(summary.totalArea, language), right, y, TEXT.legend, { ...end, ...bold }),
  )
  if (summary.unassignedArea > 0) {
    y += SHEET.legendRow
    rows.push(
      label(t('props.unassigned'), x, y, TEXT.legend),
      label(formatArea(summary.unassignedArea, language), right, y, TEXT.legend, end),
    )
  }
  return el('g', { 'data-kind': 'legend' }, ...rows)
}

/** Half black, half white, with 0 and its length in metres below it; `right` is its right end. */
function scaleBar(right: number, y: number, denominator: number, language: Language): SvgNode {
  const length = scaleBarLength(denominator)
  const paper = length / denominator
  const left = right - paper
  const middle: Attrs = { 'text-anchor': 'middle' }
  return el(
    'g',
    { 'data-kind': 'scale-bar', 'data-length': length },
    el('rect', { x: left, y, width: paper / 2, height: 1.5, fill: INK }),
    el('rect', {
      x: left + paper / 2,
      y,
      width: paper / 2,
      height: 1.5,
      fill: '#ffffff',
      stroke: INK,
      'stroke-width': 0.2,
    }),
    label('0', left, y + 4.6, TEXT.small, middle),
    label(formatMetres(length, language), right, y + 4.6, TEXT.small, middle),
  )
}

/** An arrow pointing to north, which lies `northAngle` degrees clockwise from up on the page. */
const northArrow = (cx: number, cy: number, northAngle: number, letter: string): SvgNode =>
  el(
    'g',
    { 'data-kind': 'north-arrow', transform: `translate(${cx} ${cy}) rotate(${northAngle})` },
    el('polygon', { points: '0,-4 2.6,4 0,2.2 -2.6,4', fill: INK }),
    label(letter, 0, -5.2, TEXT.small, { 'text-anchor': 'middle', 'font-weight': 'bold' }),
  )

function titleBlock(
  project: Project,
  request: SheetRequest,
  pageWidth: number,
  top: number,
  denominator: number,
): SvgNode {
  const { t, language } = request
  const right = pageWidth - SHEET.margin
  const names = request.variantIds.map((id) => findVariant(project, id)?.name ?? '').join(' · ')
  return el(
    'g',
    { 'data-kind': 'title-block' },
    el('line', {
      x1: SHEET.margin,
      y1: top,
      x2: right,
      y2: top,
      stroke: INK,
      'stroke-width': LINE.frame,
    }),
    label(project.name, SHEET.margin, top + 7, TEXT.title, { 'font-weight': 'bold' }),
    label(`${names} · ${formatDay(request.date, language)}`, SHEET.margin, top + 13, TEXT.small),
    request.target.kind === 'pdf'
      ? label(t('sheet.scale', { denominator }), right - 16, top + 5.5, TEXT.small, {
          'text-anchor': 'end',
        })
      : null,
    scaleBar(right - 16, top + 8, denominator, language),
    northArrow(right - 6, top + 9, project.northAngle, t('sheet.north')),
  )
}

/**
 * Lays out the export of one plan or two compared plans. A PDF's scale is the chosen one, or for
 * "fit" the smallest whole denominator that fits, so the printed scale is exact; a PNG's drawing
 * is 180 mm on its long edge, at a whole denominator too.
 */
export function layoutSheet(project: Project, request: SheetRequest): SheetResult {
  const bounds = exportBounds(
    project,
    request.variantIds,
    request.includeScan,
    request.includeDemolished,
  )
  if (!bounds || request.variantIds.length === 0) return { ok: false, reason: 'empty' }
  const width = Math.max(bounds.maxX - bounds.minX, 1)
  const height = Math.max(bounds.maxY - bounds.minY, 1)
  const n = request.variantIds.length
  const rows = Math.max(...request.variantIds.map((id) => legendRows(project, id)))
  const legendHeight = SHEET.legendTop + rows * SHEET.legendRow
  // Everything above and below the drawings.
  const reserved = 2 * SHEET.margin + SHEET.heading + legendHeight + SHEET.gap + SHEET.title

  const target = request.target
  let page: { width: number; height: number }
  let column: number
  let area: number
  let denominator: number
  if (target.kind === 'pdf') {
    page = pageSize(target.paper, target.orientation)
    column = (page.width - 2 * SHEET.margin - (n - 1) * SHEET.gap) / n
    area = page.height - reserved
    if (column <= 0 || area <= 0) return { ok: false, reason: 'doesNotFit' }
    const fit = Math.ceil(Math.max(width / column, height / area))
    denominator = target.scale === 'fit' ? fit : target.scale
    if (denominator < fit) return { ok: false, reason: 'doesNotFit' }
  } else {
    denominator = Math.ceil(Math.max(width, height) / SHEET.pngDrawing)
    column = Math.max(width / denominator, SHEET.pngMinColumn)
    area = height / denominator
    page = {
      width: 2 * SHEET.margin + n * column + (n - 1) * SHEET.gap,
      height: reserved + area,
    }
  }

  const k = 1 / denominator
  const drawingTop = SHEET.margin + SHEET.heading
  const columns = request.variantIds.map((variantId, i) => {
    const x = SHEET.margin + i * (column + SHEET.gap)
    const variant = findVariant(project, variantId)
    const tx = x + (column - width * k) / 2 - bounds.minX * k
    const ty = drawingTop + (area - height * k) / 2 - bounds.minY * k
    return el(
      'g',
      { 'data-kind': 'column' },
      label(variant?.name ?? '', x, SHEET.margin + 5.5, TEXT.heading, { 'font-weight': 'bold' }),
      el(
        'g',
        { transform: `translate(${tx} ${ty}) scale(${k})` },
        drawPlan(project, variantId, {
          unitsPerMm: denominator,
          language: request.language,
          scanHref: request.includeScan ? request.scanHref : null,
          includeDemolished: request.includeDemolished,
        }),
      ),
      variant ? legend(variant, x, drawingTop + area + SHEET.legendTop, column, request) : null,
    )
  })

  const svg = el(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: `0 0 ${num(page.width)} ${num(page.height)}`,
      width: page.width,
      height: page.height,
    },
    el('rect', { x: 0, y: 0, width: page.width, height: page.height, fill: '#ffffff' }),
    ...columns,
    titleBlock(project, request, page.width, page.height - SHEET.margin - SHEET.title, denominator),
  )
  return { ok: true, svg, width: page.width, height: page.height, denominator }
}
