import { describe, expect, it } from 'vitest'
import { detectFileKind } from './fileKind'

describe('detectFileKind', () => {
  it('recognises images, PDFs, and project files', () => {
    expect(detectFileKind({ name: 'scan.PNG', type: '' })).toBe('image')
    expect(detectFileKind({ name: 'photo', type: 'image/jpeg' })).toBe('image')
    expect(detectFileKind({ name: 'plan.pdf', type: '' })).toBe('pdf')
    expect(detectFileKind({ name: 'x', type: 'application/pdf' })).toBe('pdf')
    expect(detectFileKind({ name: 'Home.floorplan', type: 'application/zip' })).toBe('project')
  })

  it('rejects everything else', () => {
    expect(detectFileKind({ name: 'brief.docx', type: '' })).toBe('unsupported')
    expect(detectFileKind({ name: 'plan.dwg', type: '' })).toBe('unsupported')
    expect(detectFileKind({ name: 'scan.gif', type: 'image/gif' })).toBe('unsupported')
  })
})
