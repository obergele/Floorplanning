import type { Mm, OpeningKind, WallKind } from './types'

export const WALL_THICKNESS: Record<WallKind, Mm> = {
  exterior: 300,
  loadBearing: 200,
  partition: 100,
}

export const DEFAULT_WALL_HEIGHT: Mm = 2600

export const OPENING_DEFAULTS: Record<OpeningKind, { width: Mm; height: Mm; sill: Mm }> = {
  door: { width: 900, height: 2100, sill: 0 },
  window: { width: 1200, height: 1200, sill: 900 },
  passage: { width: 900, height: 2100, sill: 0 },
}

/** Common door widths offered as suggestions in the properties panel. */
export const DOOR_WIDTH_PRESETS: readonly Mm[] = [800, 900, 1000]

/** Uploaded images are scaled down so their long edge is at most this many pixels. */
export const MAX_IMAGE_EDGE_PX = 6000

/** Before calibration, a new scan is shown 20 m wide. */
export const INITIAL_BACKDROP_WIDTH_MM: Mm = 20_000

export const DEFAULT_BACKDROP_OPACITY = 0.6

export const HISTORY_LIMIT = 200

/** Resizing furniture with its handles stops at this width or depth. */
export const MIN_FURNITURE_SIZE: Mm = 100
