export type FileKind = 'image' | 'pdf' | 'project' | 'unsupported'

export function detectFileKind(file: { name: string; type: string }): FileKind {
  const name = file.name.toLowerCase()
  if (name.endsWith('.floorplan')) return 'project'
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (file.type === 'image/png' || file.type === 'image/jpeg' || /\.(png|jpe?g)$/.test(name)) {
    return 'image'
  }
  return 'unsupported'
}
