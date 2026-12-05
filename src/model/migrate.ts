import { projectSchema, toProject } from './schema'
import { SCHEMA_VERSION, type Project } from './types'

export type LoadError = 'notAProjectFile' | 'newerVersion' | 'invalidProject'
export type LoadResult = { ok: true; project: Project } | { ok: false; error: LoadError }

type RawProject = Record<string, unknown>

/** migrations[n] converts a schema-version-n project into version n + 1. Empty until version 2. */
const migrations: Record<number, (raw: RawProject) => RawProject> = {}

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
