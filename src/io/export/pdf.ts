import { EXPORT_FONT } from './style'

/**
 * Liberation Sans (SIL Open Font License) from pdf.js, which scripts/copy-pdfjs-assets.mjs serves
 * from the app's own origin. It covers ä, ö, å, ², and the other characters the app writes.
 */
const FONT_FILES = {
  normal: 'LiberationSans-Regular.ttf',
  bold: 'LiberationSans-Bold.ttf',
} as const

const FONT_URL = `${import.meta.env.BASE_URL}pdfjs/standard_fonts/`

interface FontBytes {
  normal: Uint8Array<ArrayBuffer>
  bold: Uint8Array<ArrayBuffer>
}

let fonts: Promise<FontBytes> | null = null

async function fetchFont(file: string): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(`${FONT_URL}${file}`)
  if (!response.ok) throw new Error(`Could not load ${file}: ${response.status}`)
  return new Uint8Array(await response.arrayBuffer())
}

/**
 * Loads the export font once per session: its bytes for embedding, and into the page under the
 * same family name, because svg2pdf.js measures text in the page to centre it.
 */
async function readFonts(): Promise<FontBytes> {
  const [normal, bold] = await Promise.all([
    fetchFont(FONT_FILES.normal),
    fetchFont(FONT_FILES.bold),
  ])
  for (const [bytes, weight] of [
    [normal, '400'],
    [bold, '700'],
  ] as const) {
    const face = new FontFace(EXPORT_FONT, bytes, { weight })
    await face.load()
    document.fonts.add(face)
  }
  return { normal, bold }
}

function loadFonts(): Promise<FontBytes> {
  if (!fonts) {
    fonts = readFonts()
    // Try again next time if this attempt fails.
    fonts.catch(() => {
      fonts = null
    })
  }
  return fonts
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

/**
 * Converts sheet markup into a one-page vector PDF, `width` × `height` millimetres. Browser only.
 * jsPDF and svg2pdf.js are loaded on first use, so they stay out of the main bundle.
 */
export async function svgToPdf(
  svg: string,
  width: number,
  height: number,
  title: string,
): Promise<Blob> {
  const [{ jsPDF }, { svg2pdf }, font] = await Promise.all([
    import('jspdf'),
    import('svg2pdf.js'),
    loadFonts(),
  ])
  const doc = new jsPDF({
    orientation: width > height ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [width, height],
    putOnlyUsedFonts: true,
    compress: true,
  })
  doc.addFileToVFS(FONT_FILES.normal, toBase64(font.normal))
  doc.addFont(FONT_FILES.normal, EXPORT_FONT, 'normal')
  doc.addFileToVFS(FONT_FILES.bold, toBase64(font.bold))
  doc.addFont(FONT_FILES.bold, EXPORT_FONT, 'bold')
  doc.setProperties({ title })
  const element = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
  await svg2pdf(element, doc, { x: 0, y: 0, width, height })
  return doc.output('blob')
}
