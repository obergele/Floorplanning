import { useEffect, useRef } from 'react'
import { detectFileKind } from '../io/fileKind'
import type { LoadError } from '../model/migrate'
import { openProjectFile, type ProjectStorage } from './projectActions'

/** Opens a .floorplan file dropped anywhere on the window. Other dropped files are ignored. */
export function useProjectFileDrop(
  storage: ProjectStorage,
  onError: (error: LoadError) => void,
): void {
  const latest = useRef({ storage, onError })
  useEffect(() => {
    latest.current = { storage, onError }
  })

  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    const onDrop = (e: DragEvent) => {
      const file = e.dataTransfer?.files[0]
      if (!file) return
      // Always stop the browser from navigating away to the dropped file.
      e.preventDefault()
      if (detectFileKind(file) !== 'project') return
      void openProjectFile(file, latest.current.storage).then((error) => {
        if (error) latest.current.onError(error)
      })
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])
}
