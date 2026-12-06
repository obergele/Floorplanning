import type { FurnitureItem, Opening, Project, Room, Structure, Unit, Variant, Wall } from './types'

/** Which part of the project an edit targets: the base (Structure tab) or one plan. */
export type LayerRef = { kind: 'base' } | { kind: 'variant'; variantId: string }

export const BASE_LAYER: LayerRef = { kind: 'base' }

export function variantLayer(variantId: string): LayerRef {
  return { kind: 'variant', variantId }
}

export function findVariant(project: Project, variantId: string): Variant | undefined {
  return project.variants.find((v) => v.id === variantId)
}

export function layerExists(project: Project, layer: LayerRef): boolean {
  return layer.kind === 'base' || findVariant(project, layer.variantId) !== undefined
}

/** Replaces the variant that has the same id. */
export function replaceVariant(project: Project, variant: Variant): Project {
  return { ...project, variants: project.variants.map((v) => (v.id === variant.id ? variant : v)) }
}

/** The layer's own walls and openings. An unknown plan has none. */
export function layerStructure(project: Project, layer: LayerRef): Structure {
  if (layer.kind === 'base') return project.base
  const variant = findVariant(project, layer.variantId)
  return variant
    ? { walls: variant.walls, openings: variant.openings }
    : { walls: [], openings: [] }
}

/** Sets the layer's own walls and openings. An unknown plan leaves the project unchanged. */
export function withLayerStructure(
  project: Project,
  layer: LayerRef,
  structure: Structure,
): Project {
  if (layer.kind === 'base') return { ...project, base: structure }
  const variant = findVariant(project, layer.variantId)
  if (!variant) return project
  return replaceVariant(project, {
    ...variant,
    walls: structure.walls,
    openings: structure.openings,
  })
}

export interface ResolvedPlan {
  /** Standing: base walls not demolished, plus the plan's own walls (base layer: base walls). */
  walls: Wall[]
  /** Standing openings: the wall stands and the opening is not demolished. */
  openings: Opening[]
  /** Base walls demolished in this plan. */
  demolishedWalls: Wall[]
  /** Base openings demolished in this plan, or whose base wall is demolished. */
  demolishedOpenings: Opening[]
  /** Walls that belong to the layer and can be edited in its tab. */
  ownWallIds: ReadonlySet<string>
  /** Openings that belong to the layer, including any whose wall no longer stands. */
  ownOpeningIds: ReadonlySet<string>
  /** Empty for the base layer. */
  rooms: Room[]
  /** Empty for the base layer. */
  units: Unit[]
  /** Empty for the base layer. */
  furniture: FurnitureItem[]
}

const idsOf = (items: readonly { id: string }[]): Set<string> => new Set(items.map((i) => i.id))

/** What a tab shows. An unknown plan resolves like an empty plan: the base, owning nothing. */
export function resolvePlan(project: Project, layer: LayerRef): ResolvedPlan {
  const base = project.base
  const baseWallIds = idsOf(base.walls)
  if (layer.kind === 'base') {
    return {
      walls: base.walls,
      openings: base.openings.filter((o) => baseWallIds.has(o.wallId)),
      demolishedWalls: [],
      demolishedOpenings: [],
      ownWallIds: baseWallIds,
      ownOpeningIds: idsOf(base.openings),
      rooms: [],
      units: [],
      furniture: [],
    }
  }

  const variant = findVariant(project, layer.variantId)
  const demolishedWallIds = new Set(variant?.demolishedBaseWallIds ?? [])
  const demolishedOpeningIds = new Set(variant?.demolishedBaseOpeningIds ?? [])
  const ownWalls = variant?.walls ?? []
  const ownOpenings = variant?.openings ?? []

  const walls = [...base.walls.filter((w) => !demolishedWallIds.has(w.id)), ...ownWalls]
  const standingWallIds = idsOf(walls)
  const openings: Opening[] = []
  const demolishedOpenings: Opening[] = []
  for (const o of base.openings) {
    if (!baseWallIds.has(o.wallId)) continue
    if (demolishedWallIds.has(o.wallId) || demolishedOpeningIds.has(o.id)) {
      demolishedOpenings.push(o)
    } else {
      openings.push(o)
    }
  }
  for (const o of ownOpenings) {
    if (standingWallIds.has(o.wallId)) openings.push(o)
  }

  return {
    walls,
    openings,
    demolishedWalls: base.walls.filter((w) => demolishedWallIds.has(w.id)),
    demolishedOpenings,
    ownWallIds: idsOf(ownWalls),
    ownOpeningIds: idsOf(ownOpenings),
    rooms: variant?.rooms ?? [],
    units: variant?.units ?? [],
    furniture: variant?.furniture ?? [],
  }
}

/** A wall that stands in the layer's plan: a base wall not demolished there, or its own wall. */
export function findStandingWall(
  project: Project,
  layer: LayerRef,
  wallId: string,
): Wall | undefined {
  return resolvePlan(project, layer).walls.find((w) => w.id === wallId)
}
