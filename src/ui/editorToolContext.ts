import { useEditor } from '../store/editorStore'
import type { ToolContext } from '../tools/types'

/** A ToolContext that reads and writes the editor store at call time, so values are never stale. */
export function createStoreToolContext(): ToolContext {
  const store = () => useEditor.getState()
  const present = () => {
    const history = store().history
    if (!history) throw new Error('No project is open')
    return history.present
  }
  return {
    get project() {
      return present()
    },
    get zoom() {
      return store().viewport.zoom
    },
    get wallKind() {
      return store().wallKind
    },
    get selection() {
      return store().selection
    },
    get layer() {
      return store().layer
    },
    get activeUnitId() {
      return store().activeUnitId
    },
    get armedFurniture() {
      return store().armedFurniture
    },
    get wallsVisible() {
      return store().wallsVisible
    },
    apply: (op) => store().apply(op),
    preview: (op) => {
      if (!op) {
        store().setPreview(null)
        return
      }
      const result = op(present())
      store().setPreview(result.ok ? result.project : null)
    },
    setSelection: (ids) => store().setSelection(ids),
    showMessage: (message) => store().showMessage(message),
    openDialog: (dialog) => store().setDialog(dialog),
    setTool: (tool) => store().setTool(tool),
    armFurniture: (catalogId) => store().armFurniture(catalogId),
  }
}
