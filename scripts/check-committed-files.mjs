import { execFileSync } from 'node:child_process'
import { findForbiddenFiles } from './forbidden-files.mjs'

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean)

const forbidden = findForbiddenFiles(tracked)
if (forbidden.length > 0) {
  console.error('These files must not be committed to the public repository:')
  for (const path of forbidden) console.error(`  ${path}`)
  console.error('Only synthetic fixtures in tests/fixtures/ and assets in public/ are allowed.')
  process.exit(1)
}
console.log(`check:files OK (${tracked.length} tracked files)`)
