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

/** Two plans shown side by side, by id. */
export interface Comparison {
  left: string
  right: string
}

const comparisonExists = (project: Project, compare: Comparison): boolean =>
  findVariant(project, compare.left) !== undefined &&
  findVariant(project, compare.right) !== undefined

/**
 * What the Compare button shows: the open plan (from the Structure tab, the first plan) on the
 * left and the first other plan on the right. Null while the project has fewer than two plans.
 */
export function defaultComparison(project: Project, layer: LayerRef): Comparison | null {
  const open =
    layer.kind === 'variant' && findVariant(project, layer.variantId)
      ? layer.variantId
      : project.variants[0]?.id
  const other = project.variants.find((v) => v.id !== open)
  return open !== undefined && other ? { left: open, right: other.id } : null
}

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
  /**
   * Whether the canvas draws walls; off lets the scan show through (a view setting, not saved).
   * Hidden walls cannot be selected, so hiding them drops them from the selection.
   */
  wallsVisible: boolean
  /** Whether plans show demolished walls and openings (a view setting, not saved). */
  demolishedVisible: boolean
  message: Message | null
  dialog: Dialog | null
  saveStatus: SaveStatus
  /** The tab being edited: the structure (base) or one plan. */
  layer: LayerRef
  /** The apartment the Apartment tool works on; always one of the active plan's apartments. */
  activeUnitId: string | null
  /** The library item the Furniture tool places, by catalog id. */
  armedFurniture: string | null
  /** Two plans shown side by side instead of the editor; null while editing. */
  compare: Comparison | null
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
  setWallsVisible(visible: boolean): void
  setDemolishedVisible(visible: boolean): void
  showMessage(message: Message | null): void
  setDialog(dialog: Dialog | null): void
  setSaveStatus(status: SaveStatus): void
  setLayer(layer: LayerRef): void
  setActiveUnit(unitId: string | null): void
  armFurniture(catalogId: string | null): void
  setCompare(compare: Comparison | null): void
}

export const initialEditorState: EditorState = {
  history: null,
  images: {},
  preview: null,
  tool: 'select',
  selection: [],
  viewport: { zoom: 0.05, panX: 0, panY: 0 },
  wallKind: 'exterior',
  wallsVisible: true,
  demolishedVisible: true,
  message: null,
  dialog: null,
  saveStatus: 'idle',
  layer: BASE_LAYER,
  activeUnitId: null,
  armedFurniture: null,
  compare: null,
}

function pruneSelection(selection: string[], project: Project): string[] {
  if (selection.length === 0) return selection
  const ids = elementIds(project)
  const kept = selection.filter((id) => ids.has(id))
  return kept.length === selection.length ? selection : kept
}

/** The selection without walls, which cannot be picked while they are hidden. */
function withoutWalls(selection: string[], project: Project | undefined): string[] {
  if (!project || selection.length === 0) return selection
  const walls = [...project.base.walls, ...project.variants.flatMap((v) => v.walls)]
  const wallIds = new Set(walls.map((w) => w.id))
  const kept = selection.filter((id) => !wallIds.has(id))
  return kept.length === selection.length ? selection : kept
}

const toolFor = (layer: LayerRef, tool: ToolId): ToolId =>
  toolsForLayer(layer).includes(tool) ? tool : 'select'

type Followed = Pick<EditorState, 'selection' | 'layer' | 'activeUnitId' | 'tool' | 'compare'>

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
    compare: state.compare && comparisonExists(project, state.compare) ? state.compare : null,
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
  setWallsVisible: (wallsVisible) =>
    set((s) => ({
      wallsVisible,
      selection: wallsVisible ? s.selection : withoutWalls(s.selection, s.history?.present),
    })),
  setDemolishedVisible: (demolishedVisible) => set({ demolishedVisible }),
  showMessage: (message) => set({ message }),
  setDialog: (dialog) => set({ dialog }),
  setSaveStatus: (saveStatus) => set({ saveStatus }),

  setLayer: (layer) => {
    const { history, tool } = get()
    if (!history || !layerExists(history.present, layer)) return
    set({
      layer,
      selection: [],
      preview: null,
      activeUnitId: null,
      tool: toolFor(layer, tool),
      compare: null,
    })
  },

  setActiveUnit: (activeUnitId) => set({ activeUnitId }),

  armFurniture: (armedFurniture) => set({ armedFurniture }),

  setCompare: (compare) => {
    const { history } = get()
    if (!history) return
    if (compare && !comparisonExists(history.present, compare)) return
    set({ compare, selection: [], preview: null })
  },
}))

export const selectRenderedProject = (s: EditorState): Project | null =>
  s.preview ?? s.history?.present ?? null

export const resetEditor = (): void => useEditor.setState({ ...initialEditorState })
