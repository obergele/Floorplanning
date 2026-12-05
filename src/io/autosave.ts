import type { Project } from '../model/types'
import type { SaveStatus } from '../store/types'
import type { ProjectRepo } from './projectRepo'

export interface Autosaver {
  schedule(project: Project, images: Record<string, Blob>): void
  flush(): Promise<void>
  cancel(): void
}

export interface AutosaverOptions {
  repo: ProjectRepo
  delayMs?: number
  onStatus(status: SaveStatus): void
}

export function createAutosaver({ repo, delayMs = 1000, onStatus }: AutosaverOptions): Autosaver {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: { project: Project; images: Record<string, Blob> } | undefined
  let persistRequested = false

  const clearTimer = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }

  async function save(): Promise<void> {
    const job = pending
    pending = undefined
    if (!job) return
    onStatus('saving')
    try {
      await repo.save(job.project, job.images)
      if (!persistRequested) {
        persistRequested = true
        // Ask the browser not to evict our storage. Best effort; not all browsers support it.
        void navigator.storage?.persist?.()
      }
      onStatus('saved')
    } catch {
      onStatus('error')
    }
  }

  return {
    schedule(project, images) {
      pending = { project, images }
      clearTimer()
      timer = setTimeout(() => {
        timer = undefined
        void save()
      }, delayMs)
    },
    async flush() {
      clearTimer()
      await save()
    },
    cancel() {
      clearTimer()
      pending = undefined
    },
  }
}
