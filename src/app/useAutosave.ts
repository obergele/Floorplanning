import { useEffect } from 'react'
import { createAutosaver } from '../io/autosave'
import type { ProjectRepo } from '../io/projectRepo'
import { useEditor } from '../store/editorStore'

/** Saves the open project to the browser shortly after every change, and when the page is hidden. */
export function useAutosave(repo: ProjectRepo): void {
  useEffect(() => {
    const saver = createAutosaver({
      repo,
      onStatus: (status) => useEditor.getState().setSaveStatus(status),
    })
    const unsubscribe = useEditor.subscribe((state, previous) => {
      const project = state.history?.present
      if (!project) return
      if (project === previous.history?.present && state.images === previous.images) return
      const previousId = previous.history?.present.id
      if (previousId !== undefined && previousId !== project.id) {
        // A different project was opened: write the previous project's pending edit first.
        void saver.flush().then(() => {
          const latest = useEditor.getState()
          if (latest.history) saver.schedule(latest.history.present, latest.images)
        })
        return
      }
      saver.schedule(project, state.images)
    })
    const flush = () => void saver.flush()
    window.addEventListener('pagehide', flush)
    return () => {
      unsubscribe()
      window.removeEventListener('pagehide', flush)
      void saver.flush()
    }
  }, [repo])
}
