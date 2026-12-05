import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The global jsdom environment replaces URL, so build the path from the import.meta.url string.
const vercelPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'vercel.json')
const config = JSON.parse(readFileSync(vercelPath, 'utf8'))
const headers = Object.fromEntries(
  config.headers.flatMap((rule) => rule.headers.map((h) => [h.key, h.value])),
)
const csp = headers['Content-Security-Policy'] ?? ''
const directives = Object.fromEntries(
  csp
    .split(';')
    .map((d) => d.trim().split(/\s+/))
    .filter((parts) => parts[0])
    .map(([name, ...values]) => [name, values]),
)

describe('security headers', () => {
  it('apply to every path', () => {
    expect(config.headers.map((rule) => rule.source)).toEqual(['/(.*)'])
  })

  it('allow nothing but the app itself', () => {
    const allowed = ["'self'", "'none'", 'blob:', 'data:', "'wasm-unsafe-eval'"]
    for (const [name, values] of Object.entries(directives)) {
      for (const value of values) expect(allowed, `${name} ${value}`).toContain(value)
    }
  })

  it('block inline scripts and JavaScript eval', () => {
    expect(directives['script-src']).toEqual(["'self'", "'wasm-unsafe-eval'"])
    expect(csp).not.toMatch(/'unsafe-inline'/)
    expect(csp).not.toMatch(/(^|\s)'unsafe-eval'/)
  })

  it('restrict network connections to the app', () => {
    expect(directives['default-src']).toEqual(["'self'"])
    expect(directives['connect-src']).toEqual(["'self'", 'blob:'])
    expect(directives['frame-ancestors']).toEqual(["'none'"])
  })

  it('send the other privacy headers', () => {
    expect(headers['Referrer-Policy']).toBe('no-referrer')
    expect(headers['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()')
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
  })
})
