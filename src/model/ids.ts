import { nanoid } from 'nanoid'

export type IdGen = () => string

export const newId: IdGen = () => nanoid(12)

/** Deterministic IDs for tests: "id1", "id2", … */
export function sequentialIds(prefix = 'id'): IdGen {
  let n = 0
  return () => {
    n += 1
    return `${prefix}${n}`
  }
}
