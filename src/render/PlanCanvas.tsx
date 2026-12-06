import {
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { FURNITURE_DRAG_TYPE } from '../catalog/furniture'
import { useTranslation } from 'react-i18next'
import { findVariant, resolvePlan, type LayerRef } from '../model/layers'
import type { Opening, Point, Project, Unit, Wall } from '../model/types'
import type { Viewport } from '../store/types'
import { BackdropLayer } from './BackdropLayer'
import './canvas.css'
import { isTypingTarget } from './dom'
import { FurnitureLayer } from './FurnitureLayer'
import { OpeningLayer } from './OpeningLayer'
import type { OverlayShape } from './overlay'
import { OverlayLayer } from './OverlayLayer'
import { RoomLabelLayer, RoomLayer } from './RoomLayer'
import { UnitLabelLayer } from './UnitLabelLayer'
import { screenToModel, zoomAt, type Size } from './viewport'
import { WallLayer } from './WallLayer'

export interface CanvasPointer {
  /** Plan coordinates in millimetres, not rounded. */
  point: Point
  shiftKey: boolean
  altKey: boolean
}

export interface PlanCanvasProps {
  project: Project
  /** The tab shown: the structure, or one plan resolved from it. */
  layer: LayerRef
  imageUrl: string | null
  viewport: Viewport
  selection: readonly string[]
  overlay: readonly OverlayShape[]
  /** The Hand tool is active: a left-drag moves the view instead of reaching the tool. */
  handTool?: boolean
  /** False leaves the walls out so the scan shows through. Omitted: walls are drawn. */
  wallsVisible?: boolean
  /** False leaves out demolished walls and openings. Omitted: they are drawn. */
  demolishedVisible?: boolean
  onViewportChange(viewport: Viewport): void
  onPointerDown(pointer: CanvasPointer): void
  onPointerMove(pointer: CanvasPointer): void
  onPointerUp(pointer: CanvasPointer): void
  onResize(size: Size): void
  /** An item from the furniture library was dropped on the canvas. Without it, no drops. */
  onDropFurniture?(catalogId: string, pointer: CanvasPointer): void
}

interface PanDrag {
  startX: number
  startY: number
  viewport: Viewport
}

const NO_WALLS: readonly Wall[] = []
const NO_OPENINGS: readonly Opening[] = []
const NO_IDS: ReadonlySet<string> = new Set()

/** Opening id → colour of the apartment whose entrance it is. */
function entranceColors(units: readonly Unit[]): Map<string, string> {
  const colors = new Map<string, string>()
  for (const unit of units) {
    for (const id of unit.entranceOpeningIds ?? []) colors.set(id, unit.color)
  }
  return colors
}

export function PlanCanvas(props: PlanCanvasProps) {
  const { t } = useTranslation()
  const svgRef = useRef<SVGSVGElement>(null)
  const panDrag = useRef<PanDrag | null>(null)
  // State rather than refs, because both change the cursor.
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [panning, setPanning] = useState(false)
  const latest = useRef(props)

  useEffect(() => {
    latest.current = props
  })

  // The wheel listener must be non-passive to stop the page from scrolling or zooming.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = svg.getBoundingClientRect()
      const { viewport, onViewportChange } = latest.current
      const factor = Math.exp(-e.deltaY * 0.0015)
      onViewportChange(
        zoomAt(viewport, factor, { x: e.clientX - rect.left, y: e.clientY - rect.top }),
      )
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) {
        setSpaceHeld(true)
        e.preventDefault()
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceHeld(false)
    }
    // A key released while another window has the focus never reports its keyup.
    const release = () => setSpaceHeld(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', release)
    }
  }, [])

  useEffect(() => {
    const svg = svgRef.current
    if (!svg || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      latest.current.onResize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])

  /** With the Hand tool or with Space held, a left-drag moves the view. */
  const leftDragPans = spaceHeld || props.handTool === true

  const toPointer = (e: {
    currentTarget: Element
    clientX: number
    clientY: number
    shiftKey: boolean
    altKey: boolean
  }): CanvasPointer => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      point: screenToModel(props.viewport, { x: e.clientX - rect.left, y: e.clientY - rect.top }),
      shiftKey: e.shiftKey,
      altKey: e.altKey,
    }
  }

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {
      // NotFoundError when the pointer is no longer active. Capture is only a convenience.
    }
    if (e.button === 1 || (e.button === 0 && leftDragPans)) {
      e.preventDefault()
      panDrag.current = { startX: e.clientX, startY: e.clientY, viewport: props.viewport }
      setPanning(true)
      return
    }
    if (e.button === 0) props.onPointerDown(toPointer(e))
  }

  /**
   * Ends a pan drag, also one whose pointer-up never arrives: after a pointercancel, a lost pointer
   * capture (e.g. Alt+Tab mid-drag), or a move with no button held. The tool is not involved.
   */
  const endPan = () => {
    if (!panDrag.current) return
    panDrag.current = null
    setPanning(false)
  }

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = panDrag.current
    if (drag) {
      if (e.buttons === 0) {
        endPan()
        return
      }
      props.onViewportChange({
        ...drag.viewport,
        panX: drag.viewport.panX + e.clientX - drag.startX,
        panY: drag.viewport.panY + e.clientY - drag.startY,
      })
      return
    }
    props.onPointerMove(toPointer(e))
  }

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (panDrag.current) {
      endPan()
      return
    }
    if (e.button === 0) props.onPointerUp(toPointer(e))
  }

  /** Accepts only items from the furniture library, and only when someone takes them. */
  const handleDragOver = (e: ReactDragEvent<SVGSVGElement>) => {
    if (!props.onDropFurniture || !e.dataTransfer.types.includes(FURNITURE_DRAG_TYPE)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  const handleDrop = (e: ReactDragEvent<SVGSVGElement>) => {
    const catalogId = e.dataTransfer.getData(FURNITURE_DRAG_TYPE)
    if (!props.onDropFurniture || !catalogId) return
    e.preventDefault()
    props.onDropFurniture(catalogId, toPointer(e))
  }

  const { zoom, panX, panY } = props.viewport
  const cursor = panning ? ' plan-canvas--grabbing' : leftDragPans ? ' plan-canvas--grab' : ''
  const selected = new Set(props.selection)
  const plan = resolvePlan(props.project, props.layer)
  const variant =
    props.layer.kind === 'variant' ? findVariant(props.project, props.layer.variantId) : undefined
  const wallsVisible = props.wallsVisible !== false
  const demolishedVisible = props.demolishedVisible !== false
  return (
    <svg
      ref={svgRef}
      className={`plan-canvas${cursor}`}
      data-testid="plan-canvas"
      role="img"
      aria-label={t('canvas.label')}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={endPan}
      onLostPointerCapture={endPan}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <g transform={`translate(${panX} ${panY}) scale(${zoom})`}>
        <BackdropLayer backdrop={props.project.backdrop} imageUrl={props.imageUrl} />
        <RoomLayer rooms={plan.rooms} units={plan.units} selected={selected} />
        <FurnitureLayer items={plan.furniture} selection={props.selection} />
        {wallsVisible && (
          <WallLayer
            walls={plan.walls}
            demolished={demolishedVisible ? plan.demolishedWalls : NO_WALLS}
            newIds={variant ? plan.ownWallIds : NO_IDS}
            selected={selected}
          />
        )}
        <OpeningLayer
          walls={[...plan.walls, ...plan.demolishedWalls]}
          openings={plan.openings}
          demolished={demolishedVisible ? plan.demolishedOpenings : NO_OPENINGS}
          selected={selected}
          entrances={entranceColors(plan.units)}
          wallsHidden={!wallsVisible}
        />
        <RoomLabelLayer rooms={plan.rooms} zoom={zoom} />
        <UnitLabelLayer variant={variant} zoom={zoom} />
        <OverlayLayer shapes={props.overlay} zoom={zoom} />
      </g>
    </svg>
  )
}
