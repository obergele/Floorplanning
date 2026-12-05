/** Reads a Blob's bytes. Falls back to FileReader where Blob.arrayBuffer is missing (older jsdom). */
export function readBlobBytes(blob: Blob): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer().then((buffer) => new Uint8Array(buffer))
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

/** Copies the bytes so the Blob gets a plain ArrayBuffer-backed view. */
export const bytesToBlob = (bytes: Uint8Array, type: string): Blob =>
  new Blob([new Uint8Array(bytes)], { type })
