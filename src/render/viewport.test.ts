import { describe, expect, it } from 'vitest'
import { setBackdrop } from '../model/backdrop'
import { makeProject, makeWall } from '../model/testing'
import {
  fitBounds,
  modelToScreen,
  MM_PER_CSS_PX,
  projectBounds,
  scaleDenominator,
  screenToModel,
  zoomAt,
  zoomToScale,
} from './viewport'

const v = { zoom: 0.5, panX: 100, panY: 50 }

describe('viewport', () => {
  it('converts between screen and plan coordinates', () => {
    expect(screenToModel(v, { x: 200, y: 150 })).toEqual({ x: 200, y: 200 })
    expect(modelToScreen(v, { x: 200, y: 200 })).toEqual({ x: 200, y: 150 })
  })

  it('zooms around the cursor', () => {
    const z = zoomAt({ zoom: 1, panX: 0, panY: 0 }, 2, { x: 100, y: 100 })
    expect(z).toEqual({ zoom: 2, panX: -100, panY: -100 })
    expect(modelToScreen(z, { x: 100, y: 100 })).toEqual({ x: 100, y: 100 })
  })

  it('clamps the zoom', () => {
    expect(zoomAt({ zoom: 1.5, panX: 0, panY: 0 }, 10, { x: 0, y: 0 }).zoom).toBe(2)
  })

  it('fits bounds into the view with padding', () => {
    const fit = fitBounds(
      { minX: 0, minY: 0, maxX: 10000, maxY: 5000 },
      { width: 1096, height: 596 },
    )
    expect(fit.zoom).toBeCloseTo(0.1)
    expect(fit.panX).toBeCloseTo(48)
    expect(fit.panY).toBeCloseTo(48)
  })

  it('uses a default view when there is nothing to fit', () => {
    expect(fitBounds(null, { width: 800, height: 600 })).toEqual({
      zoom: 0.05,
      panX: 400,
      panY: 300,
    })
  })

  it('computes bounds from walls and the scan', () => {
    const project = setBackdrop(
      makeProject({ walls: [makeWall('w1', [-500, 0], [1000, 30000])] }),
      {
        imageId: 'i',
        widthPx: 2000,
        heightPx: 1000,
        source: { kind: 'image' },
      },
    )
    expect(projectBounds(project)).toEqual({ minX: -500, minY: 0, maxX: 20000, maxY: 30000 })
    expect(projectBounds(makeProject())).toBe(null)
  })

  it('expresses zoom as a drawing scale', () => {
    expect(scaleDenominator(1 / (100 * MM_PER_CSS_PX))).toBe(100)
    const z = zoomToScale({ zoom: 1, panX: 0, panY: 0 }, 50, { width: 800, height: 600 })
    expect(scaleDenominator(z.zoom)).toBe(50)
  })
})
