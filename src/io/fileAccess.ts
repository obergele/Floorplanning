export interface FileHandleLike {
  /** The file's name, as the user chose it in the save dialog. */
  readonly name: string
  createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>
}

/** A finished save: the file's name, and the handle to write to next time (null after a download). */
export interface SavedFile {
  name: string
  handle: FileHandleLike | null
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
 * file on later saves. Elsewhere it downloads a copy. Returns null when the user cancels the save
 * dialog. A later save to the same file shows no dialog, so the caller confirms each save.
 *
 * `build` makes the file. It runs only after the save dialog: Chromium shows that dialog only
 * while it still counts the user's click, and building a file with a large scan takes time.
 */
export async function saveFile(
  build: () => Promise<Blob>,
  suggestedName: string,
  handle: FileHandleLike | null,
): Promise<SavedFile | null> {
  if (handle) {
    await writeTo(handle, await build())
    return { name: handle.name, handle }
  }
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker
  if (typeof picker === 'function') {
    let picked: FileHandleLike
    try {
      picked = await picker.call(window, {
        suggestedName,
        types: [{ description: 'Floorplanning', accept: { 'application/zip': ['.floorplan'] } }],
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null
      throw error
    }
    await writeTo(picked, await build())
    return { name: picked.name, handle: picked }
  }
  downloadBlob(await build(), suggestedName)
  return { name: suggestedName, handle: null }
}
