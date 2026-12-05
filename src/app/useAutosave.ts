import { useEffect } from 'react'
import type { Autosaver } from '../io/autosave'
import { useEditor } from '../store/editorStore'

/**
 * Saves the open project to the browser shortly after every change, and at once when it is
 * closed or the page is hidden.
 */
export function useAutosave(saver: Autosaver): void {
  useEffect(() => {
    const unsubscribe = useEditor.subscribe((state, previous) => {
      const project = state.history?.present
      if (!project) {
        // Closed: save the last edit now, so reopening the project reads it from storage.
        if (previous.history) void saver.flush()
        return
      }
      if (project === previous.history?.present && state.images === previous.images) return
      const previousId = previous.history?.present.id
      if (previousId !== undefined && previousId !== project.id) {
        // A different project was opened: flush captures the previous project's pending edit now.
        void saver.flush()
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
  }, [saver])
}
