import { SaveBanner } from './SaveBanner'
import { TopBar } from './TopBar'

export function Editor() {
  return (
    <div className="editor">
      <TopBar />
      <SaveBanner />
      <main className="editor-body" />
    </div>
  )
}
