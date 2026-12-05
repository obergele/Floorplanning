import { safeFileName, saveFile, type FileHandleLike } from '../io/fileAccess'
import { PROJECT_FILE_EXTENSION, readProjectFile, writeProjectFile } from '../io/projectFile'
import { newId } from '../model/ids'
import type { LoadError } from '../model/migrate'
import { createProject } from '../model/project'
import { useEditor } from '../store/editorStore'

/** Creates and opens a project, then starts the guided flow with the upload dialog. */
export function startNewProject(name: string, currentVariantName: string): void {
  const project = createProject({ name, currentVariantName, now: new Date().toISOString(), newId })
  const editor = useEditor.getState()
  editor.openProject(project, {})
  editor.setDialog({ kind: 'upload' })
}

export async function openProjectFile(file: Blob): Promise<LoadError | null> {
  const result = await readProjectFile(file)
  if (!result.ok) return result.error
  useEditor.getState().openProject(result.project, result.images)
  return null
}

export async function saveProjectFile(
  handle: FileHandleLike | null,
): Promise<FileHandleLike | null> {
  const { history, images } = useEditor.getState()
  if (!history) return handle
  const project = history.present
  const blob = await writeProjectFile(project, images)
  return saveFile(blob, `${safeFileName(project.name)}${PROJECT_FILE_EXTENSION}`, handle)
}
