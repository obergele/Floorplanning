import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { FileHandleLike } from '../io/fileAccess'
import { updateProjectSettings } from '../model/project'
import { useEditor } from '../store/editorStore'
import { canRedo, canUndo } from '../store/history'
import { LanguageSwitch } from './LanguageSwitch'
import { openProjectFile, saveProjectFile, type ProjectStorage } from './projectActions'

function SaveStatusText() {
  const { t } = useTranslation()
  const status = useEditor((s) => s.saveStatus)
  const text = status === 'saving' ? t('save.saving') : status === 'saved' ? t('save.saved') : ''
  return <span className="save-status">{text}</span>
}

export function TopBar({ repo, autosaver }: ProjectStorage) {
  const { t } = useTranslation()
  const project = useEditor((s) => s.history?.present)
  const undoable = useEditor((s) => (s.history ? canUndo(s.history) : false))
  const redoable = useEditor((s) => (s.history ? canRedo(s.history) : false))
  const fileHandle = useRef<FileHandleLike | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const projectId = project?.id

  useEffect(() => {
    fileHandle.current = null
  }, [projectId])

  if (!project) return null
  const editor = useEditor.getState

  const rename = (value: string) => {
    if (value.trim() && value.trim() !== project.name) {
      editor().apply((p) => updateProjectSettings(p, { name: value }))
    }
  }

  const save = async () => {
    try {
      fileHandle.current = await saveProjectFile(fileHandle.current)
    } catch {
      // The file may have been moved or locked; ask where to save next time instead of failing again.
      fileHandle.current = null
      editor().showMessage({ key: 'errors.saveFailed', tone: 'error' })
    }
  }

  const open = async (file: File) => {
    const failure = await openProjectFile(file, { repo, autosaver })
    if (failure) editor().showMessage({ key: `errors.${failure}`, tone: 'error' })
  }

  return (
    <header className="topbar">
      <input
        key={project.name}
        className="topbar-name"
        aria-label={t('topbar.name')}
        defaultValue={project.name}
        onBlur={(e) => rename(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      <div className="tabs" role="tablist" aria-label={t('tabs.label')}>
        <button className="tab" role="tab" aria-selected="true">
          {t('tabs.structure')}
        </button>
      </div>
      <div className="topbar-actions">
        <button onClick={() => editor().undo()} disabled={!undoable}>
          {t('topbar.undo')}
        </button>
        <button onClick={() => editor().redo()} disabled={!redoable}>
          {t('topbar.redo')}
        </button>
        <SaveStatusText />
        <button onClick={() => void save()}>{t('topbar.save')}</button>
        <button onClick={() => fileInput.current?.click()}>{t('topbar.open')}</button>
        <input
          ref={fileInput}
          type="file"
          accept=".floorplan"
          hidden
          data-testid="topbar-open-input"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void open(file)
          }}
        />
        <button onClick={() => editor().closeProject()}>{t('topbar.close')}</button>
        <LanguageSwitch />
      </div>
    </header>
  )
}
