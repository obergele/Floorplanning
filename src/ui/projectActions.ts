import i18n from '../i18n'
import type { Autosaver } from '../io/autosave'
import { safeFileName, saveFile, type FileHandleLike, type SavedFile } from '../io/fileAccess'
import { PROJECT_FILE_EXTENSION, readProjectFile, writeProjectFile } from '../io/projectFile'
import type { ProjectRepo, ProjectSummary } from '../io/projectRepo'
import { newId } from '../model/ids'
import type { LoadError } from '../model/migrate'
import { asCopy, createProject } from '../model/project'
import { useEditor } from '../store/editorStore'

/** The browser storage that opening a project file checks against. */
export interface ProjectStorage {
  repo: Pick<ProjectRepo, 'list'>
  autosaver: Pick<Autosaver, 'flush'>
}

/** Creates and opens a project, then starts the guided flow with the upload dialog. */
export function startNewProject(name: string, currentVariantName: string): void {
  const project = createProject({ name, currentVariantName, now: new Date().toISOString(), newId })
  const editor = useEditor.getState()
  editor.openProject(project, {})
  editor.setDialog({ kind: 'upload' })
}

async function findStored(
  { repo, autosaver }: ProjectStorage,
  id: string,
): Promise<ProjectSummary | undefined> {
  // Compare against the newest stored version, including an edit still waiting to be saved.
  await autosaver.flush()
  try {
    return (await repo.list()).find((summary) => summary.id === id)
  } catch {
    // Storage cannot be read, so autosave cannot overwrite anything there either.
    return undefined
  }
}

/**
 * Opens a .floorplan file. If this browser already holds a different version of the same project,
 * the file opens as a copy, so autosave never replaces the stored version with the file.
 */
export async function openProjectFile(
  file: Blob,
  storage: ProjectStorage,
): Promise<LoadError | null> {
  const result = await readProjectFile(file)
  if (!result.ok) return result.error
  const stored = await findStored(storage, result.project.id)
  const opened =
    stored && stored.updatedAt !== result.project.updatedAt
      ? asCopy(result.project, result.images, { newId, suffix: i18n.t('start.copySuffix') })
      : result
  const editor = useEditor.getState()
  editor.openProject(opened.project, opened.images)
  // openProject clears the message, so show this one after it.
  if (opened !== result) editor.showMessage({ key: 'messages.openedAsCopy', tone: 'info' })
  return null
}

/** Saves the open project to a file; null when there is no project or the user cancels. */
export async function saveProjectFile(handle: FileHandleLike | null): Promise<SavedFile | null> {
  const { history, images } = useEditor.getState()
  if (!history) return null
  const project = history.present
  return saveFile(
    () => writeProjectFile(project, images),
    `${safeFileName(project.name)}${PROJECT_FILE_EXTENSION}`,
    handle,
  )
}
