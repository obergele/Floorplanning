import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber, formatScale } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import { exportPlans, type ExportFormat } from '../io/export/exportPlans'
import { PNG_BASE_EDGE_PX, PNG_FACTORS, type PngFactor } from '../io/export/png'
import {
  layoutSheet,
  type Orientation,
  type Paper,
  type ScaleChoice,
  type SheetTarget,
  type Translate,
} from '../io/export/sheet'
import { downloadBlob } from '../io/fileAccess'
import { findVariant } from '../model/layers'
import { useEditor } from '../store/editorStore'

const PAPERS: readonly Paper[] = ['a4', 'a3']
const ORIENTATIONS: readonly Orientation[] = ['landscape', 'portrait']
const SCALES: readonly ScaleChoice[] = ['fit', 50, 100]

const parseScale = (value: string): ScaleChoice =>
  value === '50' ? 50 : value === '100' ? 100 : 'fit'

export interface ExportDialogProps {
  /** Makes the file. Replaced in tests, because jsdom can render neither PNG nor PDF. */
  exporter?: typeof exportPlans
  download?: (blob: Blob, fileName: string) => void
}

/** "Export plan": the open plan or the compared pair, as a PDF or a PNG (decision 10). */
export function ExportDialog({
  exporter = exportPlans,
  download = downloadBlob,
}: ExportDialogProps) {
  const { t } = useTranslation()
  const language = useLanguage()
  const project = useEditor((s) => s.history?.present)
  const images = useEditor((s) => s.images)
  const layer = useEditor((s) => s.layer)
  const compare = useEditor((s) => s.compare)
  const [variantId, setVariantId] = useState(() =>
    layer.kind === 'variant' ? layer.variantId : (project?.variants[0]?.id ?? ''),
  )
  const [format, setFormat] = useState<'pdf' | 'png'>('pdf')
  const [factor, setFactor] = useState<PngFactor>(2)
  const [paper, setPaper] = useState<Paper>('a4')
  const [orientation, setOrientation] = useState<Orientation>('landscape')
  const [scale, setScale] = useState<ScaleChoice>('fit')
  const [includeScan, setIncludeScan] = useState(false)
  // Starts as the screen shows it (decision 19); changing it here changes only this export.
  const [includeDemolished, setIncludeDemolished] = useState(
    () => useEditor.getState().demolishedVisible,
  )
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // Read once: only the layout check uses it, and it must not change between renders.
  const [openedAt] = useState(() => new Date().toISOString())
  if (!project) return null

  const translate: Translate = (key, params) => t(key, params ?? {})
  const variantIds = compare ? [compare.left, compare.right] : [variantId]
  const exportFormat: ExportFormat =
    format === 'png' ? { kind: 'png', factor } : { kind: 'pdf', paper, orientation, scale }
  const target: SheetTarget = exportFormat.kind === 'png' ? { kind: 'png' } : exportFormat
  const scanIncluded = includeScan && project.backdrop !== undefined
  // Laid out on every change, so a plan that does not fit is reported before anything is made.
  const check = layoutSheet(project, {
    variantIds,
    target,
    includeScan: scanIncluded,
    includeDemolished,
    scanHref: null,
    language,
    t: translate,
    date: openedAt,
  })
  const nameOf = (id: string) => findVariant(project, id)?.name ?? ''
  const close = () => useEditor.getState().setDialog(null)

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!check.ok || busy) return
    setBusy(true)
    setFailed(false)
    try {
      const result = await exporter({
        project,
        images,
        variantIds,
        format: exportFormat,
        includeScan: scanIncluded,
        includeDemolished,
        language,
        t: translate,
        now: new Date().toISOString(),
      })
      if (result.ok) {
        download(result.blob, result.fileName)
        close()
        return
      }
    } catch {
      // Reported below; the dialog stays open so the user can try again.
    }
    setBusy(false)
    setFailed(true)
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
        onSubmit={(e) => void submit(e)}
      >
        <h2 id="export-title">{t('export.title')}</h2>
        {compare ? (
          <p>
            {t('export.comparing', { left: nameOf(compare.left), right: nameOf(compare.right) })}
          </p>
        ) : (
          <label className="field">
            {t('export.plan')}
            <select value={variantId} onChange={(e) => setVariantId(e.target.value)}>
              {project.variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <fieldset className="choice">
          <legend>{t('export.format')}</legend>
          <label className="field--inline">
            <input
              type="radio"
              name="export-format"
              checked={format === 'pdf'}
              onChange={() => setFormat('pdf')}
            />
            {t('export.pdf')}
          </label>
          <label className="field--inline">
            <input
              type="radio"
              name="export-format"
              checked={format === 'png'}
              onChange={() => setFormat('png')}
            />
            {t('export.png')}
          </label>
        </fieldset>
        {format === 'png' ? (
          <label className="field">
            {t('export.resolution')}
            <select
              value={String(factor)}
              onChange={(e) =>
                setFactor(PNG_FACTORS.find((f) => String(f) === e.target.value) ?? 2)
              }
            >
              {PNG_FACTORS.map((f) => (
                <option key={f} value={String(f)}>
                  {t('export.resolutionOption', {
                    factor: f,
                    px: formatNumber(PNG_BASE_EDGE_PX * f, language),
                  })}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <label className="field">
              {t('export.paper')}
              <select
                value={paper}
                onChange={(e) => setPaper(e.target.value === 'a3' ? 'a3' : 'a4')}
              >
                {PAPERS.map((p) => (
                  <option key={p} value={p}>
                    {t(`export.${p}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('export.orientation')}
              <select
                value={orientation}
                onChange={(e) =>
                  setOrientation(e.target.value === 'portrait' ? 'portrait' : 'landscape')
                }
              >
                {ORIENTATIONS.map((o) => (
                  <option key={o} value={o}>
                    {t(`export.${o}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('export.scale')}
              <select value={String(scale)} onChange={(e) => setScale(parseScale(e.target.value))}>
                {SCALES.map((s) => (
                  <option key={s} value={String(s)}>
                    {s === 'fit' ? t('export.fit') : formatScale(s, language)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className="field--inline">
          <input
            type="checkbox"
            checked={scanIncluded}
            disabled={!project.backdrop}
            onChange={(e) => setIncludeScan(e.target.checked)}
          />
          {t('export.includeScan')}
        </label>
        <label className="field--inline">
          <input
            type="checkbox"
            checked={includeDemolished}
            onChange={(e) => setIncludeDemolished(e.target.checked)}
          />
          {t('export.includeDemolished')}
        </label>
        {!check.ok && (
          <p className="error-text" role="alert">
            {t(check.reason === 'empty' ? 'export.empty' : 'export.doesNotFit')}
          </p>
        )}
        {failed && (
          <p className="error-text" role="alert">
            {t('errors.exportFailed')}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={close}>
            {t('export.cancel')}
          </button>
          <button type="submit" className="primary" disabled={!check.ok || busy}>
            {busy ? t('export.preparing') : t('export.download')}
          </button>
        </div>
      </form>
    </div>
  )
}
