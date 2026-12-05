import { useEffect, useRef } from 'react'
import { detectFileKind } from '../io/fileKind'
import type { LoadError } from '../model/migrate'
import { openProjectFile } from './projectActions'

/** Opens a .floorplan file dropped anywhere on the window. Other dropped files are ignored. */
export function useProjectFileDrop(onError: (error: LoadError) => void): void {
  const latestOnError = useRef(onError)
  useEffect(() => {
    latestOnError.current = onError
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
      void openProjectFile(file).then((error) => {
        if (error) latestOnError.current(error)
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
