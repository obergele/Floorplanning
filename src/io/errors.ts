export type ImportErrorCode = 'unsupportedFile' | 'corruptFile' | 'passwordProtected'

/** An upload problem the user can act on. `code` is also the i18n key under `errors.`. */
export class ImportError extends Error {
  readonly code: ImportErrorCode

  constructor(code: ImportErrorCode) {
    super(code)
    this.name = 'ImportError'
    this.code = code
  }
}
