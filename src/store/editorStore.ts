import { create } from 'zustand'
import { HISTORY_LIMIT } from '../model/defaults'
import { elementIds } from '../model/project'
import { ok, type ModelResult } from '../model/result'
import type { Project, WallKind } from '../model/types'
import { canRedo, canUndo, commit, createHistory, redo, undo, type History } from './history'
import type { Dialog, Message, SaveStatus, ToolId, Viewport } from './types'

export interface EditorState {
  history: History<Project> | null
  /** Image blobs by imageId. Kept out of the project so the project stays plain JSON. */
  images: Record<string, Blob>
  /** Uncommitted project shown while dragging; never part of the history. */
  preview: Project | null
  tool: ToolId
  selection: string[]
  viewport: Viewport
  wallKind: WallKind
  message: Message | null
  dialog: Dialog | null
  saveStatus: SaveStatus
}

export interface EditorActions {
  openProject(project: Project, images: Record<string, Blob>): void
  closeProject(): void
  apply(op: (project: Project) => ModelResult): boolean
  update(fn: (project: Project) => Project): void
  addImage(imageId: string, blob: Blob): void
  undo(): void
  redo(): void
  setPreview(project: Project | null): void
  setTool(tool: ToolId): void
  setSelection(ids: string[]): void
  setViewport(viewport: Viewport): void
  setWallKind(kind: WallKind): void
  showMessage(message: Message | null): void
  setDialog(dialog: Dialog | null): void
  setSaveStatus(status: SaveStatus): void
}

export const initialEditorState: EditorState = {
  history: null,
  images: {},
  preview: null,
  tool: 'select',
  selection: [],
  viewport: { zoom: 0.05, panX: 0, panY: 0 },
  wallKind: 'exterior',
  message: null,
  dialog: null,
  saveStatus: 'idle',
}

function pruneSelection(selection: string[], project: Project): string[] {
  if (selection.length === 0) return selection
  const ids = elementIds(project)
  const kept = selection.filter((id) => ids.has(id))
  return kept.length === selection.length ? selection : kept
}

export const useEditor = create<EditorState & EditorActions>()((set, get) => ({
  ...initialEditorState,

  openProject: (project, images) =>
    set({ ...initialEditorState, history: createHistory(project), images }),

  closeProject: () => set({ ...initialEditorState }),

  apply: (op) => {
    const { history } = get()
    if (!history) return false
    const result = op(history.present)
    if (!result.ok) {
      set({ message: { key: `errors.${result.error}`, tone: 'error' }, preview: null })
      return false
    }
    const next: Project = { ...result.project, updatedAt: new Date().toISOString() }
    set({
      history: commit(history, next, HISTORY_LIMIT),
      preview: null,
      selection: pruneSelection(get().selection, next),
    })
    return true
  },

  update: (fn) => {
    get().apply((project) => ok(fn(project)))
  },

  addImage: (imageId, blob) => set((s) => ({ images: { ...s.images, [imageId]: blob } })),

  undo: () => {
    const { history, selection } = get()
    if (!history || !canUndo(history)) return
    const next = undo(history)
    set({ history: next, preview: null, selection: pruneSelection(selection, next.present) })
  },

  redo: () => {
    const { history, selection } = get()
    if (!history || !canRedo(history)) return
    const next = redo(history)
    set({ history: next, preview: null, selection: pruneSelection(selection, next.present) })
  },

  setPreview: (preview) => set({ preview }),
  setTool: (tool) => set({ tool, preview: null }),
  setSelection: (selection) => set({ selection }),
  setViewport: (viewport) => set({ viewport }),
  setWallKind: (wallKind) => set({ wallKind }),
  showMessage: (message) => set({ message }),
  setDialog: (dialog) => set({ dialog }),
  setSaveStatus: (saveStatus) => set({ saveStatus }),
}))

export const selectRenderedProject = (s: EditorState): Project | null =>
  s.preview ?? s.history?.present ?? null

export const resetEditor = (): void => useEditor.setState({ ...initialEditorState })
