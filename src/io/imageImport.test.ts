import { describe, expect, it } from 'vitest'
import { fitWithin } from './imageImport'

describe('fitWithin', () => {
  it('keeps images that already fit', () => {
    expect(fitWithin(4000, 3000, 6000)).toEqual({ width: 4000, height: 3000, scaled: false })
  })

  it('scales the long edge down to the maximum', () => {
    expect(fitWithin(12000, 8000, 6000)).toEqual({ width: 6000, height: 4000, scaled: true })
    expect(fitWithin(3000, 9000, 6000)).toEqual({ width: 2000, height: 6000, scaled: true })
  })
})
