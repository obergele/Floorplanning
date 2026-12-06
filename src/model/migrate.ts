import { projectSchema, toProject } from './schema'
import { SCHEMA_VERSION, type Project } from './types'

export type LoadError = 'notAProjectFile' | 'newerVersion' | 'invalidProject'
export type LoadResult = { ok: true; project: Project } | { ok: false; error: LoadError }

type RawProject = Record<string, unknown>

/** A version 1 apartment's single entrance becomes a list of one. */
function entrancesAsLists(raw: RawProject): RawProject {
  if (!Array.isArray(raw.variants)) return raw
  const variants: unknown[] = raw.variants.map((variant: unknown) => {
    if (typeof variant !== 'object' || variant === null) return variant
    const plan = variant as RawProject
    if (!Array.isArray(plan.units)) return plan
    const units: unknown[] = plan.units.map((unit: unknown) => {
      if (typeof unit !== 'object' || unit === null) return unit
      const { entranceOpeningId, ...rest } = unit as RawProject
      return typeof entranceOpeningId === 'string'
        ? { ...rest, entranceOpeningIds: [entranceOpeningId] }
        : rest
    })
    return { ...plan, units }
  })
  return { ...raw, variants }
}

/** migrations[n] converts a schema-version-n project into version n + 1. */
const migrations: Record<number, (raw: RawProject) => RawProject> = {
  // Version 2 (M3) adds the project's default door and window widths, and lets an apartment have
  // several entrances. The widths are written out rather than taken from OPENING_DEFAULTS, so
  // that old files keep migrating to the same result.
  1: (raw) =>
    entrancesAsLists({ ...raw, schemaVersion: 2, defaultDoorWidth: 900, defaultWindowWidth: 1200 }),
}

export function loadProjectData(raw: unknown): LoadResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'notAProjectFile' }
  }
  let data = raw as RawProject
  const declared = data.schemaVersion
  if (typeof declared !== 'number' || !Number.isInteger(declared) || declared < 1) {
    return { ok: false, error: 'notAProjectFile' }
  }
  if (declared > SCHEMA_VERSION) return { ok: false, error: 'newerVersion' }

  let version: number = declared
  while (version < SCHEMA_VERSION) {
    const migrate = migrations[version]
    if (!migrate) return { ok: false, error: 'invalidProject' }
    data = migrate(data)
    version += 1
  }

  const parsed = projectSchema.safeParse(data)
  return parsed.success
    ? { ok: true, project: toProject(parsed.data) }
    : { ok: false, error: 'invalidProject' }
}
