import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Project } from '../model/types'
import { readBlobBytes } from './bytes'

export interface ProjectSummary {
  id: string
  name: string
  updatedAt: string
}

export interface StoredProject {
  project: Project
  images: Record<string, Blob>
}

export interface ProjectRepo {
  save(project: Project, images: Record<string, Blob>): Promise<void>
  load(id: string): Promise<StoredProject | null>
  list(): Promise<ProjectSummary[]>
  remove(id: string): Promise<void>
}

interface StoredImage {
  imageId: string
  projectId: string
  type: string
  data: ArrayBuffer
}

interface FloorplanningDb extends DBSchema {
  projects: { key: string; value: Project }
  images: { key: string; value: StoredImage; indexes: { byProject: string } }
}

export function createProjectRepo(dbName = 'floorplanning'): ProjectRepo {
  let dbPromise: Promise<IDBPDatabase<FloorplanningDb>> | undefined
  const db = (): Promise<IDBPDatabase<FloorplanningDb>> => {
    dbPromise ??= openDB<FloorplanningDb>(dbName, 1, {
      upgrade(database) {
        database.createObjectStore('projects', { keyPath: 'id' })
        database
          .createObjectStore('images', { keyPath: 'imageId' })
          .createIndex('byProject', 'projectId')
      },
    })
    return dbPromise
  }

  return {
    async save(project, images) {
      const database = await db()
      const imageId = project.backdrop?.imageId
      // A scan never changes after upload, so one that is already stored is not read or written
      // again: with a large scan that would be megabytes of work on every autosave.
      const stored = await database.getAllKeysFromIndex('images', 'byProject', project.id)
      const blob = imageId && !stored.includes(imageId) ? images[imageId] : undefined
      // Read the bytes before opening the transaction: awaiting anything else inside an
      // IndexedDB transaction lets it auto-commit early.
      const data = blob ? (await readBlobBytes(blob)).buffer : undefined

      const tx = database.transaction(['projects', 'images'], 'readwrite')
      const imageStore = tx.objectStore('images')
      // Every request is made before the next await, so Promise.all handles all their failures.
      const requests: Promise<unknown>[] = [tx.objectStore('projects').put(project), tx.done]
      for (const key of stored) if (key !== imageId) requests.push(imageStore.delete(key))
      if (imageId && blob && data) {
        requests.push(
          imageStore.put({ imageId, projectId: project.id, type: blob.type || 'image/png', data }),
        )
      }
      await Promise.all(requests)
    },

    async load(id) {
      const database = await db()
      const project = await database.get('projects', id)
      if (!project) return null
      const rows = await database.getAllFromIndex('images', 'byProject', id)
      const images = Object.fromEntries(
        rows.map((row) => [row.imageId, new Blob([row.data], { type: row.type })]),
      )
      return { project, images }
    },

    async list() {
      const all = await (await db()).getAll('projects')
      return all
        .map(({ id, name, updatedAt }) => ({ id, name, updatedAt }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    },

    async remove(id) {
      const tx = (await db()).transaction(['projects', 'images'], 'readwrite')
      const keys = await tx.objectStore('images').index('byProject').getAllKeys(id)
      await Promise.all([
        tx.objectStore('projects').delete(id),
        ...keys.map((key) => tx.objectStore('images').delete(key)),
        tx.done,
      ])
    },
  }
}
