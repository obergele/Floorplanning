import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProject } from '../model/testing'
import { createAutosaver } from './autosave'
import type { ProjectRepo } from './projectRepo'

const fakeRepo = (save: ProjectRepo['save']): ProjectRepo => ({
  save,
  load: async () => null,
  list: async () => [],
  remove: async () => {},
})

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('autosaver', () => {
  it('saves once, a second after the last change', async () => {
    const save = vi.fn<ProjectRepo['save']>(async () => {})
    const statuses: string[] = []
    const saver = createAutosaver({ repo: fakeRepo(save), onStatus: (s) => statuses.push(s) })
    saver.schedule({ ...makeProject(), name: 'First' }, {})
    await vi.advanceTimersByTimeAsync(500)
    saver.schedule({ ...makeProject(), name: 'Second' }, {})
    await vi.advanceTimersByTimeAsync(999)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0].name).toBe('Second')
    expect(statuses).toEqual(['saving', 'saved'])
  })

  it('reports failures', async () => {
    const statuses: string[] = []
    const saver = createAutosaver({
      repo: fakeRepo(async () => {
        throw new Error('QuotaExceededError')
      }),
      onStatus: (s) => statuses.push(s),
    })
    saver.schedule(makeProject(), {})
    await vi.advanceTimersByTimeAsync(1000)
    expect(statuses).toEqual(['saving', 'error'])
  })

  it('saves immediately on flush and not again afterwards', async () => {
    const save = vi.fn<ProjectRepo['save']>(async () => {})
    const saver = createAutosaver({ repo: fakeRepo(save), onStatus: () => {} })
    saver.schedule(makeProject(), {})
    await saver.flush()
    await vi.advanceTimersByTimeAsync(2000)
    expect(save).toHaveBeenCalledTimes(1)
  })
})
