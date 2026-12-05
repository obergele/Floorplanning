import { strToU8, unzipSync, zipSync, type UnzipFileInfo } from 'fflate'
import { describe, expect, it } from 'vitest'
import { setBackdrop } from '../model/backdrop'
import { makeProject, makeWall } from '../model/testing'
import { readBlobBytes } from './bytes'
import { readProjectFile, writeProjectFile } from './projectFile'

const project = () =>
  setBackdrop(makeProject({ walls: [makeWall('w1', [0, 0], [1000, 0])] }), {
    imageId: 'img1',
    widthPx: 2,
    heightPx: 1,
    source: { kind: 'image' },
  })

const zipBlob = (files: Record<string, Uint8Array>) => new Blob([new Uint8Array(zipSync(files))])

describe('project files', () => {
  it('round-trips a project and its scan', async () => {
    const image = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })
    const file = await writeProjectFile(project(), { img1: image })
    const result = await readProjectFile(file)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.project).toEqual(project())
    expect(result.images.img1.type).toBe('image/png')
    expect([...(await readBlobBytes(result.images.img1))]).toEqual([1, 2, 3])
  })

  it('stores the scan as it is and compresses only project.json', async () => {
    const image = new Blob([new Uint8Array(1000).fill(7)], { type: 'image/png' })
    const file = await writeProjectFile(project(), { img1: image })
    const entries: UnzipFileInfo[] = []
    unzipSync(await readBlobBytes(file), {
      filter: (entry) => {
        entries.push(entry)
        return false
      },
    })
    const method = Object.fromEntries(entries.map((e) => [e.name, e.compression]))
    expect(method).toEqual({ 'project.json': 8, 'backdrop.png': 0 })
  })

  it('keeps JPEG scans as JPEG', async () => {
    const image = new Blob([new Uint8Array([9])], { type: 'image/jpeg' })
    const result = await readProjectFile(await writeProjectFile(project(), { img1: image }))
    expect(result.ok && result.images.img1.type).toBe('image/jpeg')
  })

  it('drops a backdrop whose image is missing', async () => {
    const result = await readProjectFile(await writeProjectFile(project(), {}))
    expect(result.ok && result.project.backdrop).toBeUndefined()
  })

  it('rejects files that are not project files', async () => {
    expect(await readProjectFile(new Blob(['hello']))).toEqual({
      ok: false,
      error: 'notAProjectFile',
    })
    expect(await readProjectFile(zipBlob({ 'other.txt': strToU8('x') }))).toEqual({
      ok: false,
      error: 'notAProjectFile',
    })
    expect(await readProjectFile(zipBlob({ 'project.json': strToU8('{oops') }))).toEqual({
      ok: false,
      error: 'invalidProject',
    })
  })

  it('refuses project files from a newer version', async () => {
    const newer = { ...project(), schemaVersion: 99 }
    const file = zipBlob({ 'project.json': strToU8(JSON.stringify(newer)) })
    expect(await readProjectFile(file)).toEqual({ ok: false, error: 'newerVersion' })
  })
})
