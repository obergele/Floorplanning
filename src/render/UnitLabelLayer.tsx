import { formatArea } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import { summarizeVariant, unitLabelPoint } from '../model/areas'
import type { Variant } from '../model/types'

/**
 * Each apartment's name and total area, above the middle of its rooms. The text is dark for
 * contrast; the apartment's colour is shown by a marker in front of it.
 */
export function UnitLabelLayer({ variant, zoom }: { variant: Variant | undefined; zoom: number }) {
  const language = useLanguage()
  if (!variant) return null
  const px = 1 / zoom
  return (
    <g className="unit-labels">
      {summarizeVariant(variant).units.map(({ unit, area }) => {
        const at = unitLabelPoint(variant, unit.id)
        if (!at) return null
        return (
          <text
            key={unit.id}
            data-testid="unit-label"
            data-id={unit.id}
            className="unit-label"
            x={at.x}
            y={at.y - 20 * px}
            fontSize={14 * px}
            textAnchor="middle"
          >
            <tspan
              data-testid="unit-label-marker"
              className="unit-label-marker"
              fill={unit.color}
              aria-hidden="true"
            >
              ■{' '}
            </tspan>
            {`${unit.name} · ${formatArea(area, language)}`}
          </text>
        )
      })}
    </g>
  )
}
