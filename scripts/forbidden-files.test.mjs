import { describe, expect, it } from 'vitest'
import { findForbiddenFiles } from './forbidden-files.mjs'

describe('findForbiddenFiles', () => {
  it('allows source files, fixtures, and public assets', () => {
    expect(
      findForbiddenFiles([
        'src/app/App.tsx',
        'tests/fixtures/synthetic-plan.png',
        'tests/fixtures/sample.floorplan',
        'public/favicon.svg',
        'docs/superpowers/specs/design.md',
      ]),
    ).toEqual([])
  })

  it('flags documents, scans, CAD files, and project files elsewhere', () => {
    const bad = [
      'Brief.docx',
      'notes/old.doc',
      'docs/plan.PDF',
      'src/assets/hero.png',
      'scans/photo.jpeg',
      'cad/plan.dwg',
      'cad/plan.dxf',
      'my-house.floorplan',
      'img/scan.webp',
      'img/scan.heic',
    ]
    expect(findForbiddenFiles(bad)).toEqual(bad)
  })
})
