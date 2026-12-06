import type { Language } from '../../i18n/language'
import { findVariant } from '../../model/layers'
import type { Project } from '../../model/types'
import { safeFileName } from '../fileAccess'
import { svgToPdf } from './pdf'
import { pngSize, svgToPng, type PngFactor } from './png'
import {
  layoutSheet,
  type Orientation,
  type Paper,
  type ScaleChoice,
  type SheetTarget,
  type Translate,
} from './sheet'
import { renderSvg } from './svg'

export type ExportFormat =
  | { kind: 'png'; factor: PngFactor }
  | { kind: 'pdf'; paper: Paper; orientation: Orientation; scale: ScaleChoice }

export interface ExportRequest {
  project: Project
  /** Image blobs by id, as in the editor store; the scan comes from here. */
  images: Record<string, Blob>
  /** One plan, or two compared plans. */
  variantIds: readonly string[]
  format: ExportFormat
  includeScan: boolean
  /** False leaves demolished walls and openings out (decision 19). */
  includeDemolished: boolean
  language: Language
  t: Translate
  /** ISO time of the export, printed as the date. */
  now: string
}

/** Turn markup into files. Swapped for fakes in tests: jsdom can render neither. */
export interface ExportRenderers {
  png(svg: string, width: number, height: number): Promise<Blob>
  pdf(svg: string, width: number, height: number, title: string): Promise<Blob>
}

export const browserRenderers: ExportRenderers = { png: svgToPng, pdf: svgToPdf }

export type ExportResult =
  { ok: true; blob: Blob; fileName: string } | { ok: false; reason: 'empty' | 'doesNotFit' }

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** "<project> - <plan>", or "<project> - <plan> - <plan>" when comparing. */
function exportTitle(project: Project, variantIds: readonly string[]): string {
  const names = variantIds
    .map((id) => findVariant(project, id)?.name)
    .filter((name): name is string => name !== undefined)
  return [project.name, ...names].join(' - ')
}

export const exportFileName = (
  project: Project,
  variantIds: readonly string[],
  extension: 'png' | 'pdf',
): string => `${safeFileName(exportTitle(project, variantIds))}.${extension}`

/** Lays out the sheet and renders it as a PNG or a PDF. */
export async function exportPlans(
  request: ExportRequest,
  renderers: ExportRenderers = browserRenderers,
): Promise<ExportResult> {
  const { project, format, variantIds } = request
  const backdrop = project.backdrop
  const scan = request.includeScan && backdrop ? request.images[backdrop.imageId] : undefined
  const scanHref = scan ? await blobToDataUrl(scan) : null
  const target: SheetTarget =
    format.kind === 'png'
      ? { kind: 'png' }
      : { kind: 'pdf', paper: format.paper, orientation: format.orientation, scale: format.scale }
  const sheet = layoutSheet(project, {
    variantIds,
    target,
    includeScan: request.includeScan,
    includeDemolished: request.includeDemolished,
    scanHref,
    language: request.language,
    t: request.t,
    date: request.now,
  })
  if (!sheet.ok) return sheet

  if (format.kind === 'png') {
    const size = pngSize(sheet.width, sheet.height, format.factor)
    const markup = renderSvg({
      ...sheet.svg,
      attrs: { ...sheet.svg.attrs, width: size.width, height: size.height },
    })
    const blob = await renderers.png(markup, size.width, size.height)
    return { ok: true, blob, fileName: exportFileName(project, variantIds, 'png') }
  }
  const blob = await renderers.pdf(
    renderSvg(sheet.svg),
    sheet.width,
    sheet.height,
    exportTitle(project, variantIds),
  )
  return { ok: true, blob, fileName: exportFileName(project, variantIds, 'pdf') }
}
