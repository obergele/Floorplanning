import { useTranslation } from 'react-i18next'
import type { Autosaver } from '../io/autosave'
import { downloadBlob, safeFileName } from '../io/fileAccess'
import { PROJECT_FILE_EXTENSION, writeProjectFile } from '../io/projectFile'
import type { ProjectRepo } from '../io/projectRepo'
import { useEditor } from '../store/editorStore'

export function ErrorScreen({
  repo,
  autosaver,
}: {
  repo: ProjectRepo
  autosaver: Pick<Autosaver, 'flush'>
}) {
  const { t } = useTranslation()
  const projectId = useEditor.getState().history?.present.id

  const download = async () => {
    if (!projectId) return
    await autosaver.flush()
    const stored = await repo.load(projectId)
    if (!stored) return
    const blob = await writeProjectFile(stored.project, stored.images)
    downloadBlob(blob, `${safeFileName(stored.project.name)}${PROJECT_FILE_EXTENSION}`)
  }

  return (
    <main className="error-screen" role="alert">
      <h1>{t('error.title')}</h1>
      <p>{t('error.body')}</p>
      <div className="row">
        {projectId && (
          <button className="primary" onClick={() => void download()}>
            {t('error.download')}
          </button>
        )}
        <button onClick={() => window.location.reload()}>{t('error.reload')}</button>
      </div>
    </main>
  )
}
