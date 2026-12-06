import { afterEach, describe, expect, it, vi } from 'vitest'
import { safeFileName, saveFile, type FileHandleLike } from './fileAccess'

afterEach(() => {
  vi.restoreAllMocks()
  delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker
})

const build = () => vi.fn(async () => new Blob(['x']))

function recordingHandle(calls: string[]): FileHandleLike {
  return {
    name: 'Picked.floorplan',
    createWritable: async () => ({
      write: async () => {
        calls.push('write')
      },
      close: async () => {
        calls.push('close')
      },
    }),
  }
}

describe('safeFileName', () => {
  it('replaces characters that file systems reject', () => {
    expect(safeFileName('My plan')).toBe('My plan')
    expect(safeFileName('a/b:c?')).toBe('a-b-c-')
    expect(safeFileName('   ')).toBe('plan')
  })
})

describe('saveFile', () => {
  it('writes back to a known file handle, under the name the file already has', async () => {
    const write = vi.fn(async () => {})
    const close = vi.fn(async () => {})
    const handle = { name: 'Old name.floorplan', createWritable: async () => ({ write, close }) }
    expect(await saveFile(build(), 'Plan.floorplan', handle)).toEqual({
      name: 'Old name.floorplan',
      handle,
    })
    expect(write).toHaveBeenCalledTimes(1)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('asks where to save before building the file, while the click still counts', async () => {
    const calls: string[] = []
    const handle = recordingHandle(calls)
    const picker = vi.fn(async () => {
      calls.push('pick')
      return handle
    })
    Object.assign(window, { showSaveFilePicker: picker })
    const blob = vi.fn(async () => {
      calls.push('build')
      return new Blob(['x'])
    })
    expect(await saveFile(blob, 'Plan.floorplan', null)).toEqual({
      name: 'Picked.floorplan',
      handle,
    })
    expect(calls).toEqual(['pick', 'build', 'write', 'close'])
  })

  it('builds nothing when the user cancels the save dialog', async () => {
    Object.assign(window, {
      showSaveFilePicker: vi.fn(async () => {
        throw new DOMException('Cancelled', 'AbortError')
      }),
    })
    const blob = build()
    expect(await saveFile(blob, 'Plan.floorplan', null)).toBe(null)
    expect(blob).not.toHaveBeenCalled()
  })

  it('downloads when the File System Access API is missing', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    expect(await saveFile(build(), 'Plan.floorplan', null)).toEqual({
      name: 'Plan.floorplan',
      handle: null,
    })
    expect(click).toHaveBeenCalledTimes(1)
  })
})
