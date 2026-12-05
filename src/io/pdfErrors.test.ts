import { describe, expect, it } from 'vitest'
import { mapPdfError } from './pdfErrors'

const named = (name: string): Error => Object.assign(new Error('x'), { name })

describe('mapPdfError', () => {
  it('maps password errors', () => {
    expect(mapPdfError(named('PasswordException')).code).toBe('passwordProtected')
  })

  it('treats everything else as an unreadable file', () => {
    expect(mapPdfError(named('InvalidPDFException')).code).toBe('corruptFile')
    expect(mapPdfError('boom').code).toBe('corruptFile')
  })
})
