import { describe, expect, it } from 'vitest'
import { BASE_TOOLS, VARIANT_TOOLS } from '../store/types'
import { createTool } from './createTool'

const ids = [...new Set([...BASE_TOOLS, ...VARIANT_TOOLS])]

describe('createTool', () => {
  it('creates every tool with a matching id', () => {
    expect(ids).toHaveLength(10)
    for (const id of ids) expect(createTool(id).id).toBe(id)
  })
})
