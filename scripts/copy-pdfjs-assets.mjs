// Copies pdf.js runtime assets into public/pdfjs/ so they are served from our own origin (spec §10).
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const source = join(process.cwd(), 'node_modules', 'pdfjs-dist')
const target = join(process.cwd(), 'public', 'pdfjs')

rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
for (const dir of ['wasm', 'cmaps', 'standard_fonts', 'iccs']) {
  cpSync(join(source, dir), join(target, dir), { recursive: true })
}
console.log('Copied pdf.js assets to public/pdfjs/')
