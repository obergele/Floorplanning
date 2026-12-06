import type { LayerRef } from '../model/layers'
import type { Point } from '../model/types'

export type ToolId =
  | 'select'
  | 'pan'
  | 'wall'
  | 'rectangle'
  | 'door'
  | 'window'
  | 'calibrate'
  | 'straighten'
  | 'demolish'
  | 'room'
  | 'apartment'
  | 'furniture'

/** Tools offered in the Structure tab, in toolbar order. */
export const BASE_TOOLS: readonly ToolId[] = [
  'select',
  'pan',
  'wall',
  'rectangle',
  'door',
  'window',
  'calibrate',
  'straighten',
]

/** Tools offered in a plan tab, in toolbar order. */
export const VARIANT_TOOLS: readonly ToolId[] = [
  'select',
  'pan',
  'wall',
  'rectangle',
  'door',
  'window',
  'demolish',
  'room',
  'apartment',
  'furniture',
]

export function toolsForLayer(layer: LayerRef): readonly ToolId[] {
  return layer.kind === 'base' ? BASE_TOOLS : VARIANT_TOOLS
}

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
  tone: 'info' | 'warning' | 'error'
}

export type Dialog =
  | { kind: 'upload' }
  | { kind: 'calibrate'; p1: Point; p2: Point }
  | { kind: 'newVariant' }
  | { kind: 'export' }
  /** Confirms a save to a file; `downloaded` when the browser downloaded it instead. */
  | { kind: 'saved'; name: string; downloaded: boolean }

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
