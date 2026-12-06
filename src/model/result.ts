import type { Project } from './types'

export type ModelError =
  | 'zeroLengthWall'
  | 'degenerateRectangle'
  | 'openingDoesNotFit'
  | 'openingOverlaps'
  | 'invalidValue'
  | 'calibrationTooShort'
  | 'unknownElement'
  | 'invalidRoom'
  | 'lastVariant'
  | 'notADoor'
  | 'wallBlocked'

export type ModelResult = { ok: true; project: Project } | { ok: false; error: ModelError }

export const ok = (project: Project): ModelResult => ({ ok: true, project })
export const fail = (error: ModelError): ModelResult => ({ ok: false, error })

export const isPositiveInt = (v: number): boolean => Number.isInteger(v) && v > 0
export const isNonNegativeInt = (v: number): boolean => Number.isInteger(v) && v >= 0
