import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { symbolShapes } from '../catalog/symbols'
import { makeFurniture } from '../model/testing'
import type { FurnitureItem } from '../model/types'
import { FurnitureLayer } from './FurnitureLayer'

// Counts how often a symbol is drawn.
vi.mock('../catalog/symbols', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../catalog/symbols')>()
  return { ...actual, symbolShapes: vi.fn(actual.symbolShapes) }
})

const layer = (items: readonly FurnitureItem[]) => (
  <svg>
    <FurnitureLayer items={items} selection={['f1']} />
  </svg>
)

describe('FurnitureLayer', () => {
  it('redraws only the item that changed while one is dragged', () => {
    const items = [makeFurniture('f1', [1000, 1000]), makeFurniture('f2', [3000, 1000])]
    const { rerender } = render(layer(items))
    expect(symbolShapes).toHaveBeenCalledTimes(2)
    vi.mocked(symbolShapes).mockClear()
    rerender(layer([{ ...items[0], position: { x: 1500, y: 1000 } }, items[1]]))
    expect(symbolShapes).toHaveBeenCalledTimes(1)
  })
})
