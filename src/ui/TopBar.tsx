import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { FileHandleLike } from '../io/fileAccess'
import { BASE_LAYER, variantLayer, type LayerRef } from '../model/layers'
import { updateProjectSettings } from '../model/project'
import { rotateProjectClockwise, rotationCentre } from '../model/rotation'
import type { Project } from '../model/types'
import { defaultComparison, useEditor } from '../store/editorStore'
import { canRedo, canUndo } from '../store/history'
import { LanguageSwitch } from './LanguageSwitch'
import { openProjectFile, saveProjectFile, type ProjectStorage } from './projectActions'

function SaveStatusText() {
  const { t } = useTranslation()
  const status = useEditor((s) => s.saveStatus)
  const text = status === 'saving' ? t('save.saving') : status === 'saved' ? t('save.saved') : ''
  return <span className="save-status">{text}</span>
}

const sameLayer = (a: LayerRef, b: LayerRef): boolean =>
  a.kind === 'base' ? b.kind === 'base' : b.kind === 'variant' && a.variantId === b.variantId

function LayerTab({ label, layer, open }: { label: string; layer: LayerRef; open: LayerRef }) {
  const comparing = useEditor((s) => s.compare !== null)
  const selected = !comparing && sameLayer(layer, open)
  return (
    <button
      className="tab"
      role="tab"
      aria-selected={selected}
      onClick={() => {
        // Opening a tab clears the selection, so clicking the open tab again does nothing.
        if (!selected) useEditor.getState().setLayer(layer)
      }}
    >
      {label}
    </button>
  )
}

/** `onRotated` is told about the turned project, so the editor can fit the view to it. */
export function TopBar({
  repo,
  autosaver,
  onRotated,
}: ProjectStorage & { onRotated?: (rotated: Project) => void }) {
  const { t } = useTranslation()
  const project = useEditor((s) => s.history?.present)
  const layer = useEditor((s) => s.layer)
  const comparing = useEditor((s) => s.compare !== null)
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
  const comparison = defaultComparison(project, layer)

  const rename = (value: string) => {
    if (value.trim() && value.trim() !== project.name) {
      editor().apply((p) => updateProjectSettings(p, { name: value }))
    }
  }

  const save = async () => {
    try {
      const saved = await saveProjectFile(fileHandle.current)
      if (!saved) return
      fileHandle.current = saved.handle
      // Saving to the same file again shows no dialog, so say each time where the file went.
      editor().showMessage({
        key: saved.handle ? 'messages.savedToFile' : 'messages.downloadedFile',
        params: { name: saved.name },
        tone: 'info',
      })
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
      <div className="tabbar">
        <div className="tabs" role="tablist" aria-label={t('tabs.label')}>
          <LayerTab label={t('tabs.structure')} layer={BASE_LAYER} open={layer} />
          {project.variants.map((variant) => (
            <LayerTab
              key={variant.id}
              label={variant.name}
              layer={variantLayer(variant.id)}
              open={layer}
            />
          ))}
        </div>
        <button
          className="tab-add"
          aria-label={t('tabs.newPlan')}
          title={t('tabs.newPlan')}
          onClick={() => editor().setDialog({ kind: 'newVariant' })}
        >
          +
        </button>
      </div>
      <div className="topbar-actions">
        <button onClick={() => editor().undo()} disabled={!undoable}>
          {t('topbar.undo')}
        </button>
        <button onClick={() => editor().redo()} disabled={!redoable}>
          {t('topbar.redo')}
        </button>
        <button
          onClick={() => {
            editor().apply(rotateProjectClockwise)
            const rotated = editor().history?.present
            if (rotated) onRotated?.(rotated)
          }}
          disabled={rotationCentre(project) === null}
          title={t('topbar.rotateTitle')}
        >
          {t('topbar.rotate')}
        </button>
        <button
          aria-pressed={comparing}
          disabled={!comparing && comparison === null}
          title={
            !comparing && comparison === null
              ? t('topbar.compareNeedsTwo')
              : t('topbar.compareTitle')
          }
          onClick={() => editor().setCompare(comparing ? null : comparison)}
        >
          {t('topbar.compare')}
        </button>
        <button onClick={() => editor().setDialog({ kind: 'export' })}>{t('topbar.export')}</button>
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
