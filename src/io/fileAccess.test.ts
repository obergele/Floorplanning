import { afterEach, describe, expect, it, vi } from 'vitest'
import { safeFileName, saveFile } from './fileAccess'

afterEach(() => vi.restoreAllMocks())

describe('safeFileName', () => {
  it('replaces characters that file systems reject', () => {
    expect(safeFileName('My plan')).toBe('My plan')
    expect(safeFileName('a/b:c?')).toBe('a-b-c-')
    expect(safeFileName('   ')).toBe('plan')
  })
})

describe('saveFile', () => {
  it('writes back to a known file handle', async () => {
    const write = vi.fn(async () => {})
    const close = vi.fn(async () => {})
    const handle = { createWritable: async () => ({ write, close }) }
    expect(await saveFile(new Blob(['x']), 'Plan.floorplan', handle)).toBe(handle)
    expect(write).toHaveBeenCalledTimes(1)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('downloads when the File System Access API is missing', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    expect(await saveFile(new Blob(['x']), 'Plan.floorplan', null)).toBe(null)
    expect(click).toHaveBeenCalledTimes(1)
  })
})
