import { create } from 'zustand'
import { HISTORY_LIMIT } from '../model/defaults'
import { BASE_LAYER, findVariant, layerExists, type LayerRef } from '../model/layers'
import { elementIds } from '../model/project'
import { ok, type ModelResult } from '../model/result'
import type { Project, WallKind } from '../model/types'
import { canRedo, canUndo, commit, createHistory, redo, undo, type History } from './history'
import {
  toolsForLayer,
  type Dialog,
  type Message,
  type SaveStatus,
  type ToolId,
  type Viewport,
} from './types'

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
  /** The tab being edited: the structure (base) or one plan. */
  layer: LayerRef
  /** The apartment the Apartment tool works on; always one of the active plan's apartments. */
  activeUnitId: string | null
  /** The library item the Furniture tool places, by catalog id. */
  armedFurniture: string | null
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
  setLayer(layer: LayerRef): void
  setActiveUnit(unitId: string | null): void
  armFurniture(catalogId: string | null): void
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
  layer: BASE_LAYER,
  activeUnitId: null,
  armedFurniture: null,
}

function pruneSelection(selection: string[], project: Project): string[] {
  if (selection.length === 0) return selection
  const ids = elementIds(project)
  const kept = selection.filter((id) => ids.has(id))
  return kept.length === selection.length ? selection : kept
}

const toolFor = (layer: LayerRef, tool: ToolId): ToolId =>
  toolsForLayer(layer).includes(tool) ? tool : 'select'

type Followed = Pick<EditorState, 'selection' | 'layer' | 'activeUnitId' | 'tool'>

/** Editor state that must follow the project when it changes: stale ids, a deleted plan or apartment. */
function followProject(state: EditorState, project: Project): Followed {
  const layer = layerExists(project, state.layer) ? state.layer : BASE_LAYER
  const variant = layer.kind === 'variant' ? findVariant(project, layer.variantId) : undefined
  const unitId = state.activeUnitId
  const unitExists = unitId !== null && variant?.units.some((u) => u.id === unitId) === true
  return {
    selection: pruneSelection(state.selection, project),
    layer,
    activeUnitId: unitExists ? unitId : null,
    tool: toolFor(layer, state.tool),
  }
}

export const useEditor = create<EditorState & EditorActions>()((set, get) => ({
  ...initialEditorState,

  openProject: (project, images) =>
    set({ ...initialEditorState, history: createHistory(project), images }),

  closeProject: () => set({ ...initialEditorState }),

  apply: (op) => {
    const state = get()
    const { history } = state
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
      ...followProject(state, next),
    })
    return true
  },

  update: (fn) => {
    get().apply((project) => ok(fn(project)))
  },

  addImage: (imageId, blob) => set((s) => ({ images: { ...s.images, [imageId]: blob } })),

  undo: () => {
    const state = get()
    const { history } = state
    if (!history || !canUndo(history)) return
    const next = undo(history)
    set({ history: next, preview: null, ...followProject(state, next.present) })
  },

  redo: () => {
    const state = get()
    const { history } = state
    if (!history || !canRedo(history)) return
    const next = redo(history)
    set({ history: next, preview: null, ...followProject(state, next.present) })
  },

  setPreview: (preview) => set({ preview }),
  setTool: (tool) => set({ tool, preview: null }),
  setSelection: (selection) => set({ selection }),
  setViewport: (viewport) => set({ viewport }),
  setWallKind: (wallKind) => set({ wallKind }),
  showMessage: (message) => set({ message }),
  setDialog: (dialog) => set({ dialog }),
  setSaveStatus: (saveStatus) => set({ saveStatus }),

  setLayer: (layer) => {
    const { history, tool } = get()
    if (!history || !layerExists(history.present, layer)) return
    set({ layer, selection: [], preview: null, activeUnitId: null, tool: toolFor(layer, tool) })
  },

  setActiveUnit: (activeUnitId) => set({ activeUnitId }),

  armFurniture: (armedFurniture) => set({ armedFurniture }),
}))

export const selectRenderedProject = (s: EditorState): Project | null =>
  s.preview ?? s.history?.present ?? null

export const resetEditor = (): void => useEditor.setState({ ...initialEditorState })
