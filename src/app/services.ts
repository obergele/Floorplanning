import { createAutosaver } from '../io/autosave'
import { createProjectRepo } from '../io/projectRepo'
import { useEditor } from '../store/editorStore'

export const projectRepo = createProjectRepo()

/** The app's only autosaver, so everything that reads storage can first wait for pending saves. */
export const autosaver = createAutosaver({
  repo: projectRepo,
  onStatus: (status) => useEditor.getState().setSaveStatus(status),
})
