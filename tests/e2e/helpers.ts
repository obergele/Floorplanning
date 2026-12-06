import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const fixture = (name: string): string =>
  fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url))

/** Size of tests/fixtures/synthetic-plan.png; see tests/fixtures/README.md for its geometry. */
const PLAN = { width: 1200, height: 800 }

/** Makes "Save file" download instead of opening the native save dialog (Chromium). */
export async function useDownloadsForSaving(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true })
  })
}

export async function createProject(page: Page, name: string): Promise<void> {
  await page.goto('/')
  await page.getByLabel('Project name').fill(name)
  await page.getByRole('button', { name: 'Create project' }).click()
}

export async function uploadScan(page: Page, file: string): Promise<void> {
  await page.getByTestId('upload-input').setInputFiles(fixture(file))
}

export const tool = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** Screen position of a pixel of synthetic-plan.png as currently displayed. */
async function imagePoint(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = await page.getByTestId('backdrop').boundingBox()
  if (!box) throw new Error('The scan is not visible')
  return { x: box.x + (x / PLAN.width) * box.width, y: box.y + (y / PLAN.height) * box.height }
}

export async function clickImage(page: Page, x: number, y: number): Promise<void> {
  const p = await imagePoint(page, x, y)
  await page.mouse.click(p.x, p.y)
}

export async function moveToImage(page: Page, x: number, y: number): Promise<void> {
  const p = await imagePoint(page, x, y)
  await page.mouse.move(p.x, p.y)
}

/** All text of a PDF, read with pdf.js as a reader would see it. */
export async function pdfText(path: string): Promise<string> {
  // The legacy build runs in Node; it has the same API as the typed main entry.
  const legacy: string = 'pdfjs-dist/legacy/build/pdf.mjs'
  const pdfjs = (await import(legacy)) as typeof import('pdfjs-dist')
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), verbosity: 0 })
  const doc = await task.promise
  const parts: string[] = []
  for (let i = 1; i <= doc.numPages; i += 1) {
    const content = await (await doc.getPage(i)).getTextContent()
    for (const item of content.items) if ('str' in item) parts.push(item.str)
  }
  await task.destroy()
  return parts.join(' ')
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Width and height of a PNG file, from its header. Throws if the file is not a PNG. */
export function pngDimensions(path: string): { width: number; height: number } {
  const bytes = readFileSync(path)
  if (!PNG_SIGNATURE.every((b, i) => bytes[i] === b)) throw new Error(`${path} is not a PNG`)
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}
