import { ImportError } from './errors'

/** pdf.js signals problems with exceptions identified by their `name`. */
export function mapPdfError(error: unknown): ImportError {
  const name =
    typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : ''
  return new ImportError(name === 'PasswordException' ? 'passwordProtected' : 'corruptFile')
}
