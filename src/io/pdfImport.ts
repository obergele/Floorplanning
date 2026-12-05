import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { MAX_IMAGE_EDGE_PX } from '../model/defaults'
import { ImportError } from './errors'
import { canvasToBlob, type ImportedImage } from './imageImport'
import { mapPdfError } from './pdfErrors'

GlobalWorkerOptions.workerSrc = workerUrl

/** pdf.js decoders, character maps, and fonts, copied here by scripts/copy-pdfjs-assets.mjs. */
const ASSETS = `${import.meta.env.BASE_URL}pdfjs/`

export interface PdfDocument {
  pageCount: number
  renderPage(page: number): Promise<ImportedImage>
  close(): Promise<void>
}

export async function openPdf(file: Blob): Promise<PdfDocument> {
  const data = new Uint8Array(await file.arrayBuffer())
  const task = getDocument({
    data,
    wasmUrl: `${ASSETS}wasm/`,
    cMapUrl: `${ASSETS}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${ASSETS}standard_fonts/`,
    iccUrl: `${ASSETS}iccs/`,
  })
  let pdf: Awaited<typeof task.promise>
  try {
    pdf = await task.promise
  } catch (error) {
    throw mapPdfError(error)
  }

  return {
    pageCount: pdf.numPages,
    async renderPage(pageNumber) {
      try {
        const page = await pdf.getPage(pageNumber)
        const unscaled = page.getViewport({ scale: 1 })
        const scale = MAX_IMAGE_EDGE_PX / Math.max(unscaled.width, unscaled.height)
        const viewport = page.getViewport({ scale })
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(viewport.width)
        canvas.height = Math.round(viewport.height)
        await page.render({ canvas, viewport }).promise
        const blob = await canvasToBlob(canvas, 'image/png')
        page.cleanup()
        return { blob, widthPx: canvas.width, heightPx: canvas.height, downscaled: false }
      } catch (error) {
        throw error instanceof ImportError ? error : mapPdfError(error)
      }
    },
    close: () => task.destroy(),
  }
}
