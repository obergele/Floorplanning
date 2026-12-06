import { useTranslation } from 'react-i18next'
import { formatArea } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import { summarizeVariant } from '../model/areas'
import type { Variant } from '../model/types'
import { Swatch } from './fields'

/**
 * A plan's apartments with colour, name, and area, then the total and, if there is any, the area
 * in none (as in the exported legend).
 */
export function PlanLegend({ variant }: { variant: Variant }) {
  const { t } = useTranslation()
  const language = useLanguage()
  const summary = summarizeVariant(variant)
  return (
    <div className="plan-legend">
      {summary.units.length === 0 ? (
        <p className="muted">{t('props.noApartments')}</p>
      ) : (
        <ul className="legend-list" aria-label={t('compare.legend', { name: variant.name })}>
          {summary.units.map(({ unit, area }) => (
            <li key={unit.id}>
              <Swatch color={unit.color} />
              <span className="legend-name">{unit.name}</span>
              <span className="legend-area">{formatArea(area, language)}</span>
            </li>
          ))}
        </ul>
      )}
      <dl className="area-summary">
        <div>
          <dt>{t('props.total')}</dt>
          <dd>{formatArea(summary.totalArea, language)}</dd>
        </div>
        {summary.unassignedArea > 0 && (
          <div>
            <dt>{t('props.unassigned')}</dt>
            <dd>{formatArea(summary.unassignedArea, language)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}
