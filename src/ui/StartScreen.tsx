import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate } from '../i18n/format'
import { useLanguage } from '../i18n/useLanguage'
import type { Autosaver } from '../io/autosave'
import type { ProjectRepo, ProjectSummary, StoredProject } from '../io/projectRepo'
import { loadProjectData } from '../model/migrate'
import { useEditor } from '../store/editorStore'
import { LanguageSwitch } from './LanguageSwitch'
import { openProjectFile, startNewProject } from './projectActions'
import { useProjectFileDrop } from './useProjectFileDrop'

export interface StartScreenProps {
  repo: ProjectRepo
  /** Storage is read only after pending autosaves finish, so a just-closed edit is never lost. */
  autosaver: Pick<Autosaver, 'flush'>
}

export function StartScreen({ repo, autosaver }: StartScreenProps) {
  const { t } = useTranslation()
  const language = useLanguage()
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  useProjectFileDrop({ repo, autosaver }, (failure) => setError(t(`errors.${failure}`)))

  const refresh = useCallback(() => {
    autosaver
      .flush()
      .then(() => repo.list())
      .then(setProjects)
      .catch(() => setProjects([]))
  }, [repo, autosaver])

  useEffect(() => {
    refresh()
  }, [refresh])

  const create = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim()
    startNewProject(name || t('start.defaultName'), t('variants.current'))
  }

  const openStored = async (id: string) => {
    await autosaver.flush()
    let stored: StoredProject | null
    try {
      stored = await repo.load(id)
    } catch {
      setError(t('errors.invalidProject'))
      return
    }
    if (!stored) return
    // Stored projects get the same checks and migrations as project files.
    const loaded = loadProjectData(stored.project)
    if (!loaded.ok) {
      setError(t(`errors.${loaded.error}`))
      return
    }
    useEditor.getState().openProject(loaded.project, stored.images)
  }

  const remove = async (summary: ProjectSummary) => {
    if (!window.confirm(t('start.confirmDelete', { name: summary.name }))) return
    await autosaver.flush() // a save still running must not bring the project back
    await repo.remove(summary.id)
    refresh()
  }

  const openFile = async (file: File) => {
    const failure = await openProjectFile(file, { repo, autosaver })
    if (failure) setError(t(`errors.${failure}`))
  }

  return (
    <main className="start">
      <header className="start-header">
        <h1>{t('app.title')}</h1>
        <LanguageSwitch />
      </header>
      <p className="muted">{t('app.privacy')}</p>

      <section className="card">
        <h2>{t('start.newProject')}</h2>
        <form className="start-form" onSubmit={create}>
          <label className="field">
            {t('start.projectName')}
            <input name="name" placeholder={t('start.defaultName')} autoComplete="off" />
          </label>
          <button type="submit" className="primary">
            {t('start.create')}
          </button>
        </form>
        <div>
          <button onClick={() => fileInput.current?.click()}>{t('start.openFile')}</button>
          <input
            ref={fileInput}
            type="file"
            accept=".floorplan"
            hidden
            data-testid="start-open-input"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void openFile(file)
            }}
          />
        </div>
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
      </section>

      <section className="card">
        <h2>{t('start.recent')}</h2>
        {projects.length === 0 ? (
          <p className="muted">{t('start.none')}</p>
        ) : (
          <ul className="recent-list">
            {projects.map((p) => (
              <li key={p.id}>
                <span className="recent-name">{p.name}</span>
                <span className="muted">
                  {t('start.updated', { date: formatDate(p.updatedAt, language) })}
                </span>
                <button onClick={() => void openStored(p.id)}>{t('start.open')}</button>
                <button className="danger" onClick={() => void remove(p)}>
                  {t('start.delete')}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="muted">{t('start.browserOnly')}</p>
      </section>
    </main>
  )
}
