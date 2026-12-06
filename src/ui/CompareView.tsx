import { useTranslation } from 'react-i18next'
import { findVariant, variantLayer } from '../model/layers'
import { PlanCanvas } from '../render/PlanCanvas'
import type { OverlayShape } from '../render/overlay'
import type { Size } from '../render/viewport'
import { useEditor } from '../store/editorStore'
import { PlanLegend } from './PlanLegend'

const NO_SELECTION: readonly string[] = []
const NO_OVERLAY: readonly OverlayShape[] = []
const ignore = () => {}

/**
 * Two plans side by side (decision 9). Both canvases show the same viewport, so panning or zooming
 * one moves both; a left-drag pans. Nothing can be edited here.
 */
export function CompareView({
  imageUrl,
  onResize,
}: {
  imageUrl: string | null
  onResize(size: Size): void
}) {
  const { t } = useTranslation()
  const project = useEditor((s) => s.history?.present)
  const compare = useEditor((s) => s.compare)
  const viewport = useEditor((s) => s.viewport)
  const demolishedVisible = useEditor((s) => s.demolishedVisible)
  if (!project || !compare) return null

  const columns = [
    { side: 'left' as const, label: t('compare.left'), variantId: compare.left },
    { side: 'right' as const, label: t('compare.right'), variantId: compare.right },
  ]

  return (
    <div className="compare">
      {columns.map(({ side, label, variantId }) => {
        const variant = findVariant(project, variantId)
        if (!variant) return null
        return (
          <section key={side} className="compare-column" data-testid="compare-column">
            <label className="field compare-picker">
              {label}
              <select
                value={variantId}
                onChange={(e) =>
                  useEditor.getState().setCompare({ ...compare, [side]: e.target.value })
                }
              >
                {project.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="compare-canvas">
              <PlanCanvas
                project={project}
                layer={variantLayer(variantId)}
                imageUrl={imageUrl}
                viewport={viewport}
                demolishedVisible={demolishedVisible}
                selection={NO_SELECTION}
                overlay={NO_OVERLAY}
                handTool
                onViewportChange={(v) => useEditor.getState().setViewport(v)}
                onPointerDown={ignore}
                onPointerMove={ignore}
                onPointerUp={ignore}
                onResize={onResize}
              />
            </div>
            <PlanLegend variant={variant} />
          </section>
        )
      })}
    </div>
  )
}
