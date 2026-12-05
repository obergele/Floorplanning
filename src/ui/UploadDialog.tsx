import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ImportError } from '../io/errors'
import { detectFileKind } from '../io/fileKind'
import { importImageFile, type ImportedImage } from '../io/imageImport'
import type { PdfDocument } from '../io/pdfImport'
import { setBackdrop } from '../model/backdrop'
import { newId } from '../model/ids'
import type { BackdropSource } from '../model/types'
import { useEditor } from '../store/editorStore'

type Stage =
  | { kind: 'choose' }
  | { kind: 'loading' }
  | { kind: 'pages'; pdf: PdfDocument; count: number; page: number }

const clampPage = (page: number, count: number): number =>
  Math.min(count, Math.max(1, Number.isFinite(page) ? Math.round(page) : 1))

export function UploadDialog() {
  const { t } = useTranslation()
  const [stage, setStage] = useState<Stage>({ kind: 'choose' })
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const openPdfDoc = useRef<PdfDocument | null>(null)

  useEffect(() => () => void openPdfDoc.current?.close(), [])

  const close = () => useEditor.getState().setDialog(null)

  const applyImage = (image: ImportedImage, source: BackdropSource) => {
    const editor = useEditor.getState()
    const imageId = newId()
    editor.addImage(imageId, image.blob)
    editor.update((p) =>
      setBackdrop(p, { imageId, widthPx: image.widthPx, heightPx: image.heightPx, source }),
    )
    editor.setDialog(null)
    editor.setTool('calibrate')
    if (image.downscaled) {
      editor.showMessage({
        key: 'messages.downscaled',
        params: { width: image.widthPx, height: image.heightPx },
        tone: 'info',
      })
    }
  }

  const fail = (e: unknown) => {
    setStage({ kind: 'choose' })
    setError(t(`errors.${e instanceof ImportError ? e.code : 'corruptFile'}`))
  }

  const handleFile = async (file: File) => {
    setError(null)
    const kind = detectFileKind(file)
    if (kind !== 'image' && kind !== 'pdf') {
      setError(t('errors.unsupportedFile'))
      return
    }
    setStage({ kind: 'loading' })
    try {
      if (kind === 'image') {
        applyImage(await importImageFile(file), { kind: 'image' })
        return
      }
      const { openPdf } = await import('../io/pdfImport')
      const pdf = await openPdf(file)
      openPdfDoc.current = pdf
      if (pdf.pageCount === 1) {
        await choosePage(pdf, 1)
        return
      }
      setStage({ kind: 'pages', pdf, count: pdf.pageCount, page: 1 })
    } catch (e) {
      fail(e)
    }
  }

  const choosePage = async (pdf: PdfDocument, page: number) => {
    setStage({ kind: 'loading' })
    try {
      const image = await pdf.renderPage(page)
      openPdfDoc.current = null
      await pdf.close()
      applyImage(image, { kind: 'pdf', page })
    } catch (e) {
      fail(e)
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="upload-title">
        <h2 id="upload-title">{t('upload.title')}</h2>
        <p>{t('upload.body')}</p>

        {stage.kind === 'loading' && <p>{t('upload.loading')}</p>}

        {stage.kind === 'choose' && (
          <div
            className={`dropzone${dragging ? ' is-dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              e.stopPropagation() // handled here; keep the window-level project drop out of it
              setDragging(false)
              const file = e.dataTransfer.files[0]
              if (file) void handleFile(file)
            }}
          >
            <label className="button primary">
              {t('upload.choose')}
              <input
                type="file"
                hidden
                data-testid="upload-input"
                accept="image/png,image/jpeg,application/pdf,.png,.jpg,.jpeg,.pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void handleFile(file)
                }}
              />
            </label>
            <span className="muted">{t('upload.drop')}</span>
          </div>
        )}

        {stage.kind === 'pages' && (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              void choosePage(stage.pdf, stage.page)
            }}
          >
            <label className="field--inline">
              {t('upload.page')}
              <input
                type="number"
                min={1}
                max={stage.count}
                value={stage.page}
                onChange={(e) =>
                  setStage({ ...stage, page: clampPage(Number(e.target.value), stage.count) })
                }
              />
            </label>
            <span>{t('upload.pageCount', { count: stage.count })}</span>
            <button type="submit" className="primary">
              {t('upload.usePage')}
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}

        <div className="dialog-actions">
          <button onClick={close}>
            {stage.kind === 'pages' ? t('upload.cancel') : t('upload.skip')}
          </button>
        </div>
      </div>
    </div>
  )
}
