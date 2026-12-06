import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeProject, makeRoom } from '../model/testing'
import type { Room, Variant } from '../model/types'
import { PlanLegend } from './PlanLegend'

/** A 2 × 2 m room (4.0 m²) with its left edge at x. */
const square = (id: string, x: number, unitId?: string): Room =>
  makeRoom(
    id,
    [
      [x, 0],
      [x + 2000, 0],
      [x + 2000, 2000],
      [x, 2000],
    ],
    { unitId },
  )

const plan = (rooms: Room[]): Variant => ({
  ...makeProject().variants[0],
  rooms,
  units: [{ id: 'u1', name: 'Apartment A', color: '#2563eb' }],
})

describe('PlanLegend', () => {
  it('lists the area in no apartment only when there is some, as the exported legend does', () => {
    const { rerender } = render(<PlanLegend variant={plan([square('r1', 0, 'u1')])} />)
    expect(screen.getByText('Total').parentElement).toHaveTextContent(/^Total\s*4\.0\sm²$/)
    expect(screen.queryByText('Not in an apartment')).toBe(null)
    rerender(<PlanLegend variant={plan([square('r1', 0, 'u1'), square('r2', 3000)])} />)
    expect(screen.getByText('Not in an apartment').parentElement).toHaveTextContent(
      /^Not in an apartment\s*4\.0\sm²$/,
    )
  })
})
