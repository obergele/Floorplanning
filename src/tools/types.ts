import type { LayerRef } from '../model/layers'
import type { ModelResult } from '../model/result'
import type { Point, Project, WallKind } from '../model/types'
import type { OverlayShape } from '../render/overlay'
import type { Dialog, Message, TextRef, ToolId } from '../store/types'

export interface ToolPointer {
  point: Point
  shiftKey: boolean
  altKey: boolean
}

export interface ToolKey {
  key: string
}

export interface ToolContext {
  readonly project: Project
  readonly zoom: number
  readonly wallKind: WallKind
  readonly selection: readonly string[]
  /** The tab being edited. Tools add to it and pick from it. */
  readonly layer: LayerRef
  /** The apartment the Apartment tool assigns rooms to, or null. */
  readonly activeUnitId: string | null
  /** The library item the Furniture tool places, or null. */
  readonly armedFurniture: string | null
  /** Whether the canvas draws walls; while it does not, the Select tool leaves walls alone. */
  readonly wallsVisible: boolean
  apply(op: (project: Project) => ModelResult): boolean
  preview(op: ((project: Project) => ModelResult) | null): void
  setSelection(ids: string[]): void
  showMessage(message: Message): void
  openDialog(dialog: Dialog): void
  setTool(tool: ToolId): void
  armFurniture(catalogId: string | null): void
}

export interface Tool {
  readonly id: ToolId
  pointerDown(e: ToolPointer, ctx: ToolContext): void
  pointerMove(e: ToolPointer, ctx: ToolContext): void
  pointerUp(e: ToolPointer, ctx: ToolContext): void
  keyDown(e: ToolKey, ctx: ToolContext): boolean
  cancel(ctx: ToolContext): void
  overlay(ctx: ToolContext): OverlayShape[]
  hint(ctx: ToolContext): TextRef
}

export const SNAP_TOLERANCE_PX = 8
export const HIT_TOLERANCE_PX = 6

export const pxToModel = (px: number, zoom: number): number => px / zoom
