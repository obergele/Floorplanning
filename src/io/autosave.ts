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

interface Job {
  project: Project
  images: Record<string, Blob>
}

export function createAutosaver({ repo, delayMs = 1000, onStatus }: AutosaverOptions): Autosaver {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: Job | undefined
  let persistRequested = false
  // Saves run one after another, so an older write can never finish after a newer one.
  let inFlight: Promise<void> = Promise.resolve()

  const clearTimer = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }

  async function runJob(job: Job | undefined): Promise<void> {
    if (!job) return
    onStatus('saving')
    try {
      await repo.save(job.project, job.images)
      if (!persistRequested) {
        persistRequested = true
        // Ask the browser not to evict our storage. Best effort; not all browsers support it.
        void navigator.storage?.persist?.()?.catch(() => {})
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
        // Takes the newest pending job when its turn comes, so edits keep coalescing.
        inFlight = inFlight.then(() => {
          const job = pending
          pending = undefined
          return runJob(job)
        })
      }, delayMs)
    },
    async flush() {
      clearTimer()
      // Capture the job now: later schedule() calls must not replace it while it waits its turn.
      const job = pending
      pending = undefined
      inFlight = inFlight.then(() => runJob(job))
      await inFlight
    },
    cancel() {
      clearTimer()
      pending = undefined
    },
  }
}
