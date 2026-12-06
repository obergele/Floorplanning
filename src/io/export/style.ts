import type { WallKind } from '../../model/types'

// How exported plans look. Colours match the editor (src/render/canvas.css); keep them in step.
// LINE and TEXT are millimetres on paper; drawPlan multiplies them by the scale's denominator.

/** The family name the PDF embeds Liberation Sans under (see pdf.ts). */
export const EXPORT_FONT = 'FloorplanningSans'
/** A PNG cannot use the embedded font, so the browser falls back to a sans-serif. */
export const FONT_FAMILY = `${EXPORT_FONT}, Arial, Helvetica, sans-serif`

export const INK = '#0f172a'
export const WALL_FILL: Record<WallKind, string> = {
  exterior: '#1f2933',
  loadBearing: '#3e4c59',
  partition: '#7b8794',
}
export const NEW_WALL_FILL = '#0f766e'
export const DEMOLISHED = '#dc2626'
export const OPENING_LINE = '#1f2933'
export const ROOM_LINE = '#64748b'
export const UNASSIGNED_FILL = '#94a3b8'
export const ROOM_FILL_OPACITY = 0.25
export const FURNITURE_LINE = '#334155'
export const FURNITURE_DETAIL = '#64748b'

export const LINE = {
  room: 0.15,
  opening: 0.25,
  entrance: 0.4,
  demolished: 0.3,
  furniture: 0.18,
  detail: 0.13,
  frame: 0.3,
} as const

export const TEXT = {
  room: 2.4,
  unit: 3,
  legend: 3.2,
  heading: 4.2,
  title: 5,
  small: 2.8,
} as const

/** Dash patterns on paper: demolished outlines, and door swings. */
export const DASH = [1.5, 1] as const
export const ARC_DASH = [0.8, 0.6] as const
