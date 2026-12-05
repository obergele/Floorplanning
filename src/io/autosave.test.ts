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

  it('never overlaps saves and writes them in order', async () => {
    const resolvers: Array<() => void> = []
    const save = vi.fn<ProjectRepo['save']>(
      () => new Promise<void>((resolve) => resolvers.push(resolve)),
    )
    const saver = createAutosaver({ repo: fakeRepo(save), onStatus: () => {} })
    saver.schedule({ ...makeProject(), name: 'A' }, {})
    await vi.advanceTimersByTimeAsync(1000)
    saver.schedule({ ...makeProject(), name: 'B' }, {})
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    resolvers[0]()
    await vi.advanceTimersByTimeAsync(0)
    expect(save).toHaveBeenCalledTimes(2)
    expect(save.mock.calls.map((call) => call[0].name)).toEqual(['A', 'B'])
  })

  it('flush captures the pending job immediately', async () => {
    const resolvers: Array<() => void> = []
    const save = vi.fn<ProjectRepo['save']>(
      () => new Promise<void>((resolve) => resolvers.push(resolve)),
    )
    const saver = createAutosaver({ repo: fakeRepo(save), onStatus: () => {} })
    saver.schedule({ ...makeProject(), name: 'X' }, {})
    await vi.advanceTimersByTimeAsync(1000)
    saver.schedule({ ...makeProject(), name: 'A' }, {})
    const flushing = saver.flush()
    saver.schedule({ ...makeProject(), name: 'B' }, {})
    resolvers[0]()
    await vi.advanceTimersByTimeAsync(0)
    resolvers[1]()
    await flushing
    await vi.advanceTimersByTimeAsync(1000)
    resolvers[2]?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(save.mock.calls.map((call) => call[0].name)).toEqual(['X', 'A', 'B'])
  })

  it('flush waits for an in-flight save', async () => {
    const resolvers: Array<() => void> = []
    const save = vi.fn<ProjectRepo['save']>(
      () => new Promise<void>((resolve) => resolvers.push(resolve)),
    )
    const saver = createAutosaver({ repo: fakeRepo(save), onStatus: () => {} })
    saver.schedule(makeProject(), {})
    await vi.advanceTimersByTimeAsync(1000)
    let flushed = false
    const flushing = saver.flush().then(() => {
      flushed = true
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(flushed).toBe(false)
    resolvers[0]()
    await flushing
    expect(flushed).toBe(true)
  })
})
