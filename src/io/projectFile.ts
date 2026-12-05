import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { loadProjectData, type LoadError } from '../model/migrate'
import type { Project } from '../model/types'
import { bytesToBlob, readBlobBytes } from './bytes'

export const PROJECT_FILE_EXTENSION = '.floorplan'

const PROJECT_JSON = 'project.json'
const BACKDROP_FILES = { 'backdrop.png': 'image/png', 'backdrop.jpg': 'image/jpeg' } as const

/** A .floorplan file is a zip with project.json and, if there is a scan, backdrop.png or .jpg. */
export async function writeProjectFile(
  project: Project,
  images: Record<string, Blob>,
): Promise<Blob> {
  const files: Zippable = { [PROJECT_JSON]: strToU8(JSON.stringify(project)) }
  const image = project.backdrop ? images[project.backdrop.imageId] : undefined
  if (image) {
    const name = image.type === 'image/jpeg' ? 'backdrop.jpg' : 'backdrop.png'
    // PNG and JPEG are compressed already; deflating them again only costs time.
    files[name] = [await readBlobBytes(image), { level: 0 }]
  }
  return bytesToBlob(zipSync(files), 'application/zip')
}

export type ReadProjectResult =
  { ok: true; project: Project; images: Record<string, Blob> } | { ok: false; error: LoadError }

export async function readProjectFile(file: Blob): Promise<ReadProjectResult> {
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(await readBlobBytes(file))
  } catch {
    return { ok: false, error: 'notAProjectFile' }
  }
  const json = entries[PROJECT_JSON]
  if (!json) return { ok: false, error: 'notAProjectFile' }

  let raw: unknown
  try {
    raw = JSON.parse(strFromU8(json))
  } catch {
    return { ok: false, error: 'invalidProject' }
  }
  const loaded = loadProjectData(raw)
  if (!loaded.ok) return loaded

  let project = loaded.project
  const images: Record<string, Blob> = {}
  if (project.backdrop) {
    const found = Object.entries(BACKDROP_FILES).find(([name]) => entries[name])
    if (found) {
      const [name, type] = found
      images[project.backdrop.imageId] = bytesToBlob(entries[name], type)
    } else {
      // The scan is missing. Keep the walls; drop the reference to the absent image.
      project = { ...project, backdrop: undefined }
    }
  }
  return { ok: true, project, images }
}
