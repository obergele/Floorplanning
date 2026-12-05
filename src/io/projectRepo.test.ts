import { describe, expect, it } from 'vitest'
import { setBackdrop } from '../model/backdrop'
import { makeProject } from '../model/testing'
import type { Project } from '../model/types'
import { readBlobBytes } from './bytes'
import { createProjectRepo } from './projectRepo'

let dbCounter = 0
const freshRepo = () => createProjectRepo(`test-db-${++dbCounter}`)

const named = (id: string, name: string, updatedAt: string): Project => ({
  ...makeProject(),
  id,
  name,
  updatedAt,
})

describe('project repository', () => {
  it('saves, lists newest first, loads, and removes projects', async () => {
    const repo = freshRepo()
    await repo.save(named('a', 'Older', '2026-01-01T00:00:00.000Z'), {})
    await repo.save(named('b', 'Newer', '2026-02-01T00:00:00.000Z'), {})
    expect((await repo.list()).map((s) => s.name)).toEqual(['Newer', 'Older'])
    expect((await repo.load('a'))?.project.name).toBe('Older')
    await repo.remove('a')
    expect(await repo.load('a')).toBe(null)
    expect((await repo.list()).map((s) => s.id)).toEqual(['b'])
  })

  it('stores the scan image and drops replaced ones', async () => {
    const repo = freshRepo()
    const withImage = (imageId: string) =>
      setBackdrop(named('p', 'Plan', '2026-01-01T00:00:00.000Z'), {
        imageId,
        widthPx: 1,
        heightPx: 1,
        source: { kind: 'image' },
      })
    await repo.save(withImage('img1'), {
      img1: new Blob([new Uint8Array([1])], { type: 'image/png' }),
    })
    await repo.save(withImage('img2'), {
      img2: new Blob([new Uint8Array([2])], { type: 'image/jpeg' }),
    })
    const stored = await repo.load('p')
    expect(Object.keys(stored?.images ?? {})).toEqual(['img2'])
    const blob = stored?.images.img2
    expect(blob?.type).toBe('image/jpeg')
    expect(blob && [...(await readBlobBytes(blob))]).toEqual([2])
  })
})
