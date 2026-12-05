import { useEditor } from '../store/editorStore'
import { Editor } from '../ui/Editor'
import { StartScreen } from '../ui/StartScreen'
import { ErrorBoundary } from './ErrorBoundary'
import { ErrorScreen } from './ErrorScreen'
import { projectRepo } from './services'
import { useAutosave } from './useAutosave'

export function App() {
  useAutosave(projectRepo)
  const hasProject = useEditor((s) => s.history !== null)
  return (
    <ErrorBoundary fallback={<ErrorScreen repo={projectRepo} />}>
      {hasProject ? <Editor /> : <StartScreen repo={projectRepo} />}
    </ErrorBoundary>
  )
}
