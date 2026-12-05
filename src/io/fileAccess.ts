export interface FileHandleLike {
  createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>
}

interface SavePickerOptions {
  suggestedName: string
  types: { description: string; accept: Record<string, string[]> }[]
}

type SavePicker = (options: SavePickerOptions) => Promise<FileHandleLike>

export function safeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]+/g, '-').trim()
  return cleaned === '' ? 'plan' : cleaned
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function writeTo(handle: FileHandleLike, blob: Blob): Promise<void> {
  const writable = await handle.createWritable()
  await writable.write(blob)
  await writable.close()
}

/**
 * Saves with the File System Access API where available (Chrome, Edge), writing back to the same
 * file on later saves. Elsewhere it downloads a copy. Returns the handle to reuse, or null.
 */
export async function saveFile(
  blob: Blob,
  suggestedName: string,
  handle: FileHandleLike | null,
): Promise<FileHandleLike | null> {
  if (handle) {
    await writeTo(handle, blob)
    return handle
  }
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker
  if (typeof picker === 'function') {
    try {
      const picked = await picker.call(window, {
        suggestedName,
        types: [{ description: 'Floorplanning', accept: { 'application/zip': ['.floorplan'] } }],
      })
      await writeTo(picked, blob)
      return picked
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null
      throw error
    }
  }
  downloadBlob(blob, suggestedName)
  return null
}
