// The built-in furniture library (spec §7). Sizes are real-world millimetres; see decision 3 of
// the M3 plan. Names are the i18n keys furniture.items.<id> and furniture.categories.<category>.

export type FurnitureCategory = 'bedroom' | 'living' | 'dining' | 'kitchen' | 'bathroom' | 'generic'

export const FURNITURE_CATEGORIES: readonly FurnitureCategory[] = [
  'bedroom',
  'living',
  'dining',
  'kitchen',
  'bathroom',
  'generic',
]

/**
 * A detail of an item's top-down symbol. Coordinates are fractions of the item's width (x) and
 * depth (y), so the symbol stretches when the item is resized; y = 0 is the back edge, the side
 * that goes against a wall. A rectangle's corner radius `r` is in millimetres.
 */
export type SymbolShape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r?: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }

export interface FurnitureDef {
  id: string
  category: FurnitureCategory
  /** Default width along the back edge, mm. */
  width: number
  /** Default depth from the back edge to the front, mm. */
  depth: number
  /** Corner radius of the outline, mm. */
  radius?: number
  details: readonly SymbolShape[]
}

/** The generic labelled box, also used to draw items whose catalog id is unknown. */
export const GENERIC_BOX_ID = 'box'

/** Drag-and-drop data type of an item dragged from the library onto the plan. */
export const FURNITURE_DRAG_TYPE = 'application/x-floorplanning-furniture'

const rect = (x: number, y: number, w: number, h: number, r?: number): SymbolShape =>
  r === undefined ? { kind: 'rect', x, y, w, h } : { kind: 'rect', x, y, w, h, r }
const ellipse = (cx: number, cy: number, rx: number, ry: number): SymbolShape => ({
  kind: 'ellipse',
  cx,
  cy,
  rx,
  ry,
})
const line = (x1: number, y1: number, x2: number, y2: number): SymbolShape => ({
  kind: 'line',
  x1,
  y1,
  x2,
  y2,
})

export const FURNITURE: readonly FurnitureDef[] = [
  // Bedroom: pillows at the back (head) end.
  {
    id: 'singleBed',
    category: 'bedroom',
    width: 900,
    depth: 2000,
    radius: 30,
    details: [rect(0.1, 0.04, 0.8, 0.12, 40), line(0, 0.3, 1, 0.3)],
  },
  {
    id: 'doubleBed',
    category: 'bedroom',
    width: 1600,
    depth: 2000,
    radius: 30,
    details: [
      rect(0.06, 0.04, 0.41, 0.12, 40),
      rect(0.53, 0.04, 0.41, 0.12, 40),
      line(0, 0.3, 1, 0.3),
    ],
  },
  {
    id: 'wardrobe',
    category: 'bedroom',
    width: 1000,
    depth: 600,
    details: [line(0.03, 0.5, 0.97, 0.5), line(0.5, 0.75, 0.5, 1)],
  },
  {
    id: 'bedsideTable',
    category: 'bedroom',
    width: 450,
    depth: 400,
    details: [ellipse(0.5, 0.5, 0.25, 0.28)],
  },
  // Living: backrests at the back.
  {
    id: 'sofa',
    category: 'living',
    width: 2000,
    depth: 900,
    radius: 60,
    details: [
      line(0.1, 0.25, 0.9, 0.25),
      line(0.1, 0, 0.1, 1),
      line(0.9, 0, 0.9, 1),
      line(0.5, 0.25, 0.5, 1),
    ],
  },
  {
    id: 'armchair',
    category: 'living',
    width: 800,
    depth: 800,
    radius: 60,
    details: [line(0.18, 0.25, 0.82, 0.25), line(0.18, 0, 0.18, 1), line(0.82, 0, 0.82, 1)],
  },
  { id: 'coffeeTable', category: 'living', width: 1200, depth: 600, radius: 30, details: [] },
  {
    id: 'tvUnit',
    category: 'living',
    width: 1600,
    depth: 450,
    details: [rect(0.15, 0.3, 0.7, 0.15)],
  },
  {
    id: 'bookshelf',
    category: 'living',
    width: 800,
    depth: 300,
    details: [line(0.25, 0, 0.25, 1), line(0.5, 0, 0.5, 1), line(0.75, 0, 0.75, 1)],
  },
  // Dining and work
  { id: 'diningTable', category: 'dining', width: 1600, depth: 900, radius: 30, details: [] },
  {
    id: 'chair',
    category: 'dining',
    width: 450,
    depth: 500,
    details: [line(0, 0.15, 1, 0.15), rect(0.08, 0.25, 0.84, 0.7, 40)],
  },
  {
    id: 'desk',
    category: 'dining',
    width: 1400,
    depth: 700,
    details: [rect(0.7, 0.05, 0.27, 0.9)],
  },
  // Kitchen: worktops and doors at the front.
  {
    id: 'baseCabinet',
    category: 'kitchen',
    width: 600,
    depth: 600,
    details: [line(0, 0.85, 1, 0.85)],
  },
  {
    id: 'sinkUnit',
    category: 'kitchen',
    width: 800,
    depth: 600,
    details: [rect(0.15, 0.25, 0.7, 0.6, 50), ellipse(0.5, 0.12, 0.05, 0.06)],
  },
  {
    id: 'stove',
    category: 'kitchen',
    width: 600,
    depth: 600,
    details: [
      ellipse(0.3, 0.3, 0.14, 0.14),
      ellipse(0.7, 0.3, 0.14, 0.14),
      ellipse(0.3, 0.7, 0.14, 0.14),
      ellipse(0.7, 0.7, 0.14, 0.14),
    ],
  },
  {
    id: 'refrigerator',
    category: 'kitchen',
    width: 600,
    depth: 650,
    details: [line(0, 0, 1, 1), line(1, 0, 0, 1)],
  },
  {
    id: 'dishwasher',
    category: 'kitchen',
    width: 600,
    depth: 600,
    details: [rect(0.1, 0.12, 0.8, 0.78)],
  },
  {
    id: 'kitchenIsland',
    category: 'kitchen',
    width: 1800,
    depth: 900,
    details: [line(0, 0.5, 1, 0.5)],
  },
  // Bathroom and sauna
  {
    id: 'toilet',
    category: 'bathroom',
    width: 400,
    depth: 650,
    details: [rect(0.05, 0, 0.9, 0.28, 20), ellipse(0.5, 0.63, 0.38, 0.33)],
  },
  {
    id: 'washbasin',
    category: 'bathroom',
    width: 600,
    depth: 450,
    radius: 30,
    details: [ellipse(0.5, 0.55, 0.35, 0.32)],
  },
  {
    id: 'shower',
    category: 'bathroom',
    width: 900,
    depth: 900,
    details: [line(0, 0, 1, 1), line(1, 0, 0, 1), ellipse(0.5, 0.5, 0.05, 0.05)],
  },
  {
    id: 'bathtub',
    category: 'bathroom',
    width: 1700,
    depth: 750,
    radius: 40,
    details: [rect(0.06, 0.1, 0.88, 0.8, 150)],
  },
  {
    id: 'washingMachine',
    category: 'bathroom',
    width: 600,
    depth: 600,
    details: [ellipse(0.5, 0.55, 0.35, 0.35)],
  },
  {
    id: 'saunaStove',
    category: 'bathroom',
    width: 450,
    depth: 500,
    details: [rect(0.15, 0.15, 0.7, 0.7)],
  },
  {
    id: 'saunaBench',
    category: 'bathroom',
    width: 1800,
    depth: 600,
    details: [line(0, 0.33, 1, 0.33), line(0, 0.66, 1, 0.66)],
  },
  // Other
  { id: GENERIC_BOX_ID, category: 'generic', width: 1000, depth: 1000, details: [] },
]

const byId = new Map(FURNITURE.map((def) => [def.id, def]))

export function findFurnitureDef(catalogId: string): FurnitureDef | undefined {
  return byId.get(catalogId)
}

/** The definition to draw an item with. Unknown ids (from a newer app version) draw as the box. */
export function furnitureDefFor(catalogId: string): FurnitureDef {
  return byId.get(catalogId) ?? (byId.get(GENERIC_BOX_ID) as FurnitureDef)
}
