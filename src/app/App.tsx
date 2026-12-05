import { useEditor } from '../store/editorStore'
import { Editor } from '../ui/Editor'
import { StartScreen } from '../ui/StartScreen'
import { ErrorBoundary } from './ErrorBoundary'
import { ErrorScreen } from './ErrorScreen'
import { autosaver, projectRepo } from './services'
import { useAutosave } from './useAutosave'

export function App() {
  useAutosave(autosaver)
  const hasProject = useEditor((s) => s.history !== null)
  return (
    <ErrorBoundary fallback={<ErrorScreen repo={projectRepo} autosaver={autosaver} />}>
      {hasProject ? (
        <Editor repo={projectRepo} autosaver={autosaver} />
      ) : (
        <StartScreen repo={projectRepo} autosaver={autosaver} />
      )}
    </ErrorBoundary>
  )
}
