import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[]
}

// vercel.json is the single source of the security headers; `vite preview` serves the same ones
// so end-to-end tests run under the production policy. The dev server stays without them
// because hot reloading needs inline scripts.
const vercel = JSON.parse(
  readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'),
) as VercelConfig
const securityHeaders = Object.fromEntries(
  vercel.headers.flatMap((rule) => rule.headers.map((h) => [h.key, h.value])),
)

export default defineConfig({
  plugins: [react()],
  preview: { headers: securityHeaders },
})
