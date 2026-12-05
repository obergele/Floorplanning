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
}

/** An in-memory ToolContext that behaves like the store, for tool tests. */
export function createTestContext(
  project: Project,
  options: { zoom?: number; wallKind?: WallKind } = {},
): { ctx: ToolContext; state: TestToolState } {
  const state: TestToolState = {
    project,
    selection: [],
    preview: null,
    messages: [],
    dialogs: [],
    tool: null,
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
  }
  return { ctx, state }
}
