/** Long edge of a PNG at 1×, pixels. */
export const PNG_BASE_EDGE_PX = 1200

export const PNG_FACTORS = [1, 2, 4] as const
export type PngFactor = (typeof PNG_FACTORS)[number]

/** Pixel size of a sheet exported at `factor`: its long edge is 1200 px times the factor. */
export function pngSize(
  sheetWidth: number,
  sheetHeight: number,
  factor: PngFactor,
): { width: number; height: number } {
  const pxPerMm = (PNG_BASE_EDGE_PX * factor) / Math.max(sheetWidth, sheetHeight)
  return { width: Math.round(sheetWidth * pxPerMm), height: Math.round(sheetHeight * pxPerMm) }
}

/**
 * Draws SVG markup onto a canvas of the given size and encodes it as a PNG. Browser only. The SVG
 * is loaded as an image from a blob: URL, which the CSP allows; images inside it must be data:
 * URLs, because an SVG image cannot load anything else.
 */
export async function svgToPng(svg: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No 2D canvas')
    context.drawImage(image, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))),
        'image/png',
      ),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
