import { expect, test } from '@playwright/test'
import { createProject, tool, uploadScan } from './helpers.ts'

test('imports a chosen page of a PDF', async ({ page }) => {
  await createProject(page, 'PDF plan')
  await uploadScan(page, 'synthetic-plan.pdf')
  await expect(page.getByText('of 2')).toBeVisible()
  await page.getByLabel('Page', { exact: true }).fill('2')
  await page.getByRole('button', { name: 'Use this page' }).click()
  await expect(page.getByTestId('backdrop')).toBeVisible({ timeout: 20_000 })
  await expect(tool(page, 'Set scale')).toHaveAttribute('aria-pressed', 'true')
})

test('explains when a PDF cannot be read', async ({ page }) => {
  await createProject(page, 'Broken PDF')
  await uploadScan(page, 'corrupt.pdf')
  await expect(page.getByRole('alert')).toHaveText('The file could not be read. It may be damaged.')
})
