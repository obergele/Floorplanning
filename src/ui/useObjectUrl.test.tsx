import { render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useObjectUrl } from './useObjectUrl'

let counter = 0
let revoked: string[] = []

beforeEach(() => {
  counter = 0
  revoked = []
  URL.createObjectURL = vi.fn(() => `blob:${++counter}`)
  URL.revokeObjectURL = vi.fn((url: string) => {
    revoked.push(url)
  })
})

afterEach(() => {
  Reflect.deleteProperty(URL, 'createObjectURL')
  Reflect.deleteProperty(URL, 'revokeObjectURL')
})

function Probe({ blob }: { blob: Blob }) {
  const url = useObjectUrl(blob)
  return <output data-testid="url">{url}</output>
}

const shown = (container: HTMLElement) => container.querySelector('output')?.textContent

describe('useObjectUrl', () => {
  it('never returns a revoked URL under StrictMode', () => {
    const { container } = render(
      <StrictMode>
        <Probe blob={new Blob(['a'])} />
      </StrictMode>,
    )
    const url = shown(container)
    expect(url).toMatch(/^blob:/)
    expect(revoked).not.toContain(url)
  })

  it('revokes the URL on unmount', () => {
    const { container, unmount } = render(<Probe blob={new Blob(['a'])} />)
    const url = shown(container)
    unmount()
    expect(revoked).toContain(url)
  })

  it('revokes the old URL when the blob changes', () => {
    const { container, rerender } = render(<Probe blob={new Blob(['a'])} />)
    const first = shown(container)
    rerender(<Probe blob={new Blob(['b'])} />)
    expect(revoked).toContain(first)
    expect(revoked).not.toContain(shown(container))
  })
})
