import type { Page } from '@playwright/test'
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
