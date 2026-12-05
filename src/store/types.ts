import type { Point } from '../model/types'

export type ToolId =
  'select' | 'wall' | 'rectangle' | 'door' | 'window' | 'calibrate' | 'straighten'

/** zoom is screen pixels per millimetre; panX/panY is where the plan origin sits on screen. */
export interface Viewport {
  zoom: number
  panX: number
  panY: number
}

/** A translatable text: an i18n key plus interpolation values. */
export interface TextRef {
  key: string
  params?: Record<string, string | number>
}

export interface Message extends TextRef {
  tone: 'info' | 'error'
}

export type Dialog = { kind: 'upload' } | { kind: 'calibrate'; p1: Point; p2: Point }

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
