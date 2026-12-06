import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { isTypingTarget } from '../render/dom'
import { PlanCanvas, type CanvasPointer } from '../render/PlanCanvas'
import { fitBounds, projectBounds, type Size } from '../render/viewport'
import { selectRenderedProject, useEditor } from '../store/editorStore'
import type { TextRef } from '../store/types'
import { createTool } from '../tools/createTool'
import { placeFurniture } from '../tools/furnitureTool'
import { CalibrateDialog } from './CalibrateDialog'
import { CompareView } from './CompareView'
import { createStoreToolContext } from './editorToolContext'
import { ExportDialog } from './ExportDialog'
import { HintBar } from './HintBar'
import { NewVariantDialog } from './NewVariantDialog'
import type { ProjectStorage } from './projectActions'
import { PropertiesPanel } from './PropertiesPanel'
import { SaveBanner } from './SaveBanner'
import { SavedDialog } from './SavedDialog'
import { Toolbar } from './Toolbar'
import { TopBar } from './TopBar'
import { UploadDialog } from './UploadDialog'
import { useObjectUrl } from './useObjectUrl'
import { useProjectFileDrop } from './useProjectFileDrop'

const NO_SIZE: Size = { width: 0, height: 0 }
const COMPARE_HINT: TextRef = { key: 'hints.compare' }

export function Editor({ repo, autosaver }: ProjectStorage) {
  useProjectFileDrop({ repo, autosaver }, (error) =>
    useEditor.getState().showMessage({ key: `errors.${error}`, tone: 'error' }),
  )
  const project = useEditor(selectRenderedProject)
  const toolId = useEditor((s) => s.tool)
  const layer = useEditor((s) => s.layer)
  const comparing = useEditor((s) => s.compare !== null)
  const viewport = useEditor((s) => s.viewport)
  const selection = useEditor((s) => s.selection)
  const wallsVisible = useEditor((s) => s.wallsVisible)
  const demolishedVisible = useEditor((s) => s.demolishedVisible)
  const dialog = useEditor((s) => s.dialog)
  const image = useEditor((s) => {
    const imageId = s.history?.present.backdrop?.imageId
    return imageId ? s.images[imageId] : undefined
  })
  const projectId = useEditor((s) => s.history?.present.id)
  const scanKey = useEditor((s) => {
    const b = s.history?.present.backdrop
    return b ? `${b.imageId}:${b.mmPerPx}:${b.rotationDeg}` : 'none'
  })
  const imageUrl = useObjectUrl(image)
  const layerKey = layer.kind === 'base' ? 'base' : `variant:${layer.variantId}`

  // Tool state lives outside React; re-render after every tool event to refresh overlay and hint.
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  const ctx = useMemo(() => createStoreToolContext(), [])
  const tool = useMemo(() => createTool(toolId), [toolId])
  // Cancel a half-finished action when the tool changes, and when another tab opens, so that,
  // for example, a wall chain started in one tab never continues in another. The tab has already
  // been drawn with the old overlay and hint by then, so draw it again.
  useEffect(
    () => () => {
      tool.cancel(ctx)
      rerender()
    },
    [tool, ctx, layerKey, comparing],
  )

  // The canvas size per layout. Entering or leaving the comparison swaps the canvases, so the
  // size counts only once the new canvas has reported it; then the view is fitted again.
  const layoutKey = comparing ? 'compare' : 'edit'
  const [measured, setMeasured] = useState<{ key: string; size: Size }>({
    key: 'edit',
    size: NO_SIZE,
  })
  const size = measured.key === layoutKey ? measured.size : NO_SIZE
  const onResize = (next: Size) => setMeasured({ key: layoutKey, size: next })
  const sizeRef = useRef(size)
  useEffect(() => {
    sizeRef.current = size
  }, [size])

  // Fit the view once the canvas has a size, and again when another project opens or the scan
  // changes.
  const hasSize = size.width > 0 && size.height > 0
  useEffect(() => {
    if (!hasSize) return
    const editor = useEditor.getState()
    const present = editor.history?.present
    if (present) editor.setViewport(fitBounds(projectBounds(present), sizeRef.current))
  }, [hasSize, projectId, scanKey, layoutKey])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const editor = useEditor.getState()
      if (editor.dialog) return
      // A plan picker keeps focus after a choice, so Esc must still end the comparison from it.
      const inSelect = e.target instanceof HTMLSelectElement
      if (editor.compare && e.key === 'Escape' && inSelect) {
        editor.setCompare(null)
        return
      }
      if (isTypingTarget(e.target)) return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) editor.redo()
        else editor.undo()
        rerender()
        return
      }
      if (mod && key === 'y') {
        e.preventDefault()
        editor.redo()
        rerender()
        return
      }
      if (e.key === 'Alt') {
        e.preventDefault() // keep Windows from moving focus to the browser menu
        return
      }
      if (editor.compare) {
        if (e.key === 'Escape') editor.setCompare(null)
        return
      }
      if (mod) return
      if (tool.keyDown({ key: e.key }, ctx)) {
        e.preventDefault()
        rerender()
        return
      }
      if (key === 'h' && !e.altKey) {
        editor.setTool('pan')
        return
      }
      if (e.key === 'Escape') editor.setSelection([])
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [tool, ctx])

  if (!project) return null

  const forward = (handler: (p: CanvasPointer) => void) => (p: CanvasPointer) => {
    handler(p)
    rerender()
  }

  return (
    <div className="editor">
      <TopBar
        repo={repo}
        autosaver={autosaver}
        onRotated={(rotated) => {
          // A wide drawing turned tall would otherwise run off the screen.
          if (hasSize) useEditor.getState().setViewport(fitBounds(projectBounds(rotated), size))
        }}
      />
      <SaveBanner />
      <div className={comparing ? 'editor-body editor-body--compare' : 'editor-body'}>
        {comparing ? (
          <CompareView imageUrl={imageUrl} onResize={onResize} />
        ) : (
          <>
            <Toolbar />
            <div className="canvas-area">
              <PlanCanvas
                wallsVisible={wallsVisible}
                demolishedVisible={demolishedVisible}
                project={project}
                layer={layer}
                imageUrl={imageUrl}
                viewport={viewport}
                selection={selection}
                overlay={tool.overlay(ctx)}
                handTool={toolId === 'pan'}
                onViewportChange={(v) => useEditor.getState().setViewport(v)}
                onPointerDown={forward((p) => tool.pointerDown(p, ctx))}
                onPointerMove={forward((p) => tool.pointerMove(p, ctx))}
                onPointerUp={forward((p) => tool.pointerUp(p, ctx))}
                onDropFurniture={
                  layer.kind === 'variant'
                    ? (catalogId, p) => {
                        placeFurniture(ctx, catalogId, p.point, 0, p.altKey)
                        rerender()
                      }
                    : undefined
                }
                onResize={onResize}
              />
            </div>
            <PropertiesPanel />
          </>
        )}
      </div>
      <HintBar hint={comparing ? COMPARE_HINT : tool.hint(ctx)} size={size} />
      {dialog?.kind === 'upload' && <UploadDialog />}
      {dialog?.kind === 'calibrate' && <CalibrateDialog p1={dialog.p1} p2={dialog.p2} />}
      {dialog?.kind === 'newVariant' && <NewVariantDialog />}
      {dialog?.kind === 'export' && <ExportDialog />}
      {dialog?.kind === 'saved' && (
        <SavedDialog name={dialog.name} downloaded={dialog.downloaded} />
      )}
    </div>
  )
}
