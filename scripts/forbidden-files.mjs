// File types that could carry a real floor plan or a client's documents.
const BLOCKED = /\.(pdf|docx?|dwg|dxf|floorplan|png|jpe?g|gif|webp|bmp|tiff?|heic|avif)$/i

// Synthetic test fixtures and the app's own public assets are the only exceptions.
const ALLOWED_PREFIXES = ['tests/fixtures/', 'public/']

/** Returns the tracked paths that must not be committed to this public repository. */
export function findForbiddenFiles(paths) {
  return paths.filter(
    (path) => BLOCKED.test(path) && !ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix)),
  )
}
