import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readProjectFile } from '../src/io/projectFile.ts'

describe('performance fixture', () => {
  it('is a valid project with 500 walls', async () => {
    const bytes = readFileSync('tests/fixtures/many-walls.floorplan')
    const result = await readProjectFile(new Blob([bytes]))
    expect(result.ok && result.project.base.walls.length).toBe(500)
  })
})
