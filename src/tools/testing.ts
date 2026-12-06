import { BASE_LAYER, type LayerRef } from '../model/layers'
import type { Project, WallKind } from '../model/types'
import type { Dialog, Message, ToolId } from '../store/types'
import type { ToolContext } from './types'

export interface TestToolState {
  project: Project
  selection: string[]
  preview: Project | null
  messages: Message[]
  dialogs: Dialog[]
  tool: ToolId | null
  armedFurniture: string | null
}

export interface TestContextOptions {
  zoom?: number
  wallKind?: WallKind
  /** Default: the Structure tab. */
  layer?: LayerRef
  activeUnitId?: string | null
  armedFurniture?: string | null
  /** Default: true. */
  wallsVisible?: boolean
}

/** An in-memory ToolContext that behaves like the store, for tool tests. */
export function createTestContext(
  project: Project,
  options: TestContextOptions = {},
): { ctx: ToolContext; state: TestToolState } {
  const state: TestToolState = {
    project,
    selection: [],
    preview: null,
    messages: [],
    dialogs: [],
    tool: null,
    armedFurniture: options.armedFurniture ?? null,
  }
  const ctx: ToolContext = {
    get project() {
      return state.project
    },
    zoom: options.zoom ?? 1,
    wallKind: options.wallKind ?? 'partition',
    get selection() {
      return state.selection
    },
    layer: options.layer ?? BASE_LAYER,
    activeUnitId: options.activeUnitId ?? null,
    get armedFurniture() {
      return state.armedFurniture
    },
    wallsVisible: options.wallsVisible ?? true,
    apply(op) {
      const result = op(state.project)
      if (!result.ok) {
        state.messages.push({ key: `errors.${result.error}`, tone: 'error' })
        return false
      }
      state.project = result.project
      state.preview = null
      return true
    },
    preview(op) {
      if (!op) {
        state.preview = null
        return
      }
      const result = op(state.project)
      state.preview = result.ok ? result.project : null
    },
    setSelection(ids) {
      state.selection = ids
    },
    showMessage(message) {
      state.messages.push(message)
    },
    openDialog(dialog) {
      state.dialogs.push(dialog)
    },
    setTool(tool) {
      state.tool = tool
    },
    armFurniture(catalogId) {
      state.armedFurniture = catalogId
    },
  }
  return { ctx, state }
}
