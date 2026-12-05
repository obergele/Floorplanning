import { MAX_IMAGE_EDGE_PX } from '../model/defaults'
import { ImportError } from './errors'

export interface ImportedImage {
  blob: Blob
  widthPx: number
  heightPx: number
  downscaled: boolean
}

export function fitWithin(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number; scaled: boolean } {
  const longest = Math.max(width, height)
  if (longest <= maxEdge) return { width, height, scaled: false }
  const k = maxEdge / longest
  return { width: Math.round(width * k), height: Math.round(height * k), scaled: true }
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new ImportError('corruptFile'))),
      type,
      0.92,
    )
  })
}

export async function importImageFile(file: Blob): Promise<ImportedImage> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ImportError('corruptFile')
  }
  const size = fitWithin(bitmap.width, bitmap.height, MAX_IMAGE_EDGE_PX)
  if (!size.scaled) {
    bitmap.close()
    return { blob: file, widthPx: size.width, heightPx: size.height, downscaled: false }
  }
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) throw new ImportError('corruptFile')
  context.drawImage(bitmap, 0, 0, size.width, size.height)
  bitmap.close()
  const blob = await canvasToBlob(canvas, file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png')
  return { blob, widthPx: size.width, heightPx: size.height, downscaled: true }
}
