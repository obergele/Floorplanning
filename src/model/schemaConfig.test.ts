import { z } from 'zod'
import { expect, test } from 'vitest'
import './schema'

test('zod runs without code generation, which the page security policy forbids', () => {
  expect(z.core.globalConfig.jitless).toBe(true)
})
