import { describe, expect, it } from 'vitest'
import { canRedo, canUndo, commit, createHistory, redo, undo } from './history'

describe('history', () => {
  it('commits, undoes, and redoes', () => {
    let h = createHistory(1)
    h = commit(h, 2, 10)
    h = commit(h, 3, 10)
    expect(h.present).toBe(3)
    h = undo(h)
    expect(h.present).toBe(2)
    expect(canRedo(h)).toBe(true)
    h = redo(h)
    expect(h.present).toBe(3)
    expect(canRedo(h)).toBe(false)
  })

  it('drops the redo stack on a new commit', () => {
    const h = commit(undo(commit(createHistory(1), 2, 10)), 5, 10)
    expect(h).toEqual({ past: [1], present: 5, future: [] })
  })

  it('keeps at most `limit` past entries', () => {
    let h = createHistory(0)
    for (let i = 1; i <= 5; i++) h = commit(h, i, 3)
    expect(h.past).toEqual([2, 3, 4])
  })

  it('does nothing when there is nothing to undo or redo', () => {
    const h = createHistory(1)
    expect(undo(h)).toBe(h)
    expect(redo(h)).toBe(h)
    expect(canUndo(h)).toBe(false)
  })
})
