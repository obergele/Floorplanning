import { describe, expect, it } from 'vitest'
import type { ToolId } from '../store/types'
import { createTool } from './createTool'

const ids: ToolId[] = ['select', 'wall', 'rectangle', 'door', 'window', 'calibrate', 'straighten']

describe('createTool', () => {
  it('creates every tool with a matching id', () => {
    for (const id of ids) expect(createTool(id).id).toBe(id)
  })
})
