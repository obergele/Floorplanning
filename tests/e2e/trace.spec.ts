import { expect, test } from '@playwright/test'
import {
  clickImage,
  createProject,
  moveToImage,
  tool,
  uploadScan,
  useDownloadsForSaving,
} from './helpers.ts'

test('trace walls over a calibrated scan, then save, reload, and reopen', async ({
  page,
}, testInfo) => {
  await useDownloadsForSaving(page)
  await createProject(page, 'E2E plan')
  // The canvas fills the editor whether or not the autosave warning banner is shown.
  await expect(page.getByTestId('plan-canvas')).toBeVisible()
  const canvasBox = await page.getByTestId('plan-canvas').boundingBox()
  const viewportHeight = page.viewportSize()?.height ?? 0
  expect(canvasBox?.height ?? 0).toBeGreaterThan(0.6 * viewportHeight)
  await uploadScan(page, 'synthetic-plan.png')
  await expect(page.getByTestId('backdrop')).toBeVisible()
  await expect(tool(page, 'Set scale')).toHaveAttribute('aria-pressed', 'true')

  // Set the scale from the dimension line, which stands for 10 000 mm.
  await clickImage(page, 100, 60)
  await clickImage(page, 1100, 60)
  await page.getByLabel('Length (mm)').fill('10000')
  await page.getByRole('button', { name: 'Use this length' }).click()
  await expect(tool(page, 'Wall')).toHaveAttribute('aria-pressed', 'true')
  // Clicks land on whole screen pixels, so allow a tiny rounding difference around 10 mm/px.
  await expect(page.getByText(/^Scale: (9\.9\d?|10(\.0\d?)?) mm per pixel$/)).toBeVisible()

  // Trace two outer walls with typed lengths.
  await clickImage(page, 150, 150)
  await moveToImage(page, 1050, 150)
  await page.keyboard.type('9000')
  await page.keyboard.press('Enter')
  await moveToImage(page, 1050, 650)
  await page.keyboard.type('5000')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('wall')).toHaveCount(2)

  // Select the first wall and change its height.
  await tool(page, 'Select').click()
  await clickImage(page, 600, 150)
  await expect(page.getByText('1 wall selected')).toBeVisible()
  await expect(page.getByLabel('Length', { exact: true })).toHaveText('9,000 mm')
  await page.getByLabel('Height (mm)').fill('2800')
  await page.getByLabel('Height (mm)').press('Enter')
  await expect(page.getByLabel('Height (mm)')).toHaveValue('2800')

  // Add a door, then undo and redo it.
  await tool(page, 'Door').click()
  await clickImage(page, 600, 150)
  await expect(page.getByTestId('opening')).toHaveCount(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('opening')).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(page.getByTestId('opening')).toHaveCount(1)

  // Save a project file.
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save file' }).click()
  const download = await downloadPromise
  // The app suggests "E2E plan.floorplan"; WebKit on Linux replaces the space with "_".
  expect(download.suggestedFilename()).toMatch(/^E2E[ _]plan\.floorplan$/)
  const savedFile = testInfo.outputPath('saved.floorplan')
  await download.saveAs(savedFile)
  // A dialog confirms the save, naming the file.
  const saved = page.getByRole('dialog', { name: 'File saved' })
  await expect(saved).toContainText('E2E plan.floorplan')
  await saved.getByRole('button', { name: 'OK' }).click()
  await expect(saved).toBeHidden()

  // Autosave runs one second after the last change; let it finish, then reload.
  await page.waitForTimeout(1_500)
  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible()
  await page.reload()
  await page
    .getByRole('listitem')
    .filter({ hasText: 'E2E plan' })
    .getByRole('button', { name: 'Open' })
    .click()
  await expect(page.getByTestId('wall')).toHaveCount(2)
  await expect(page.getByTestId('opening')).toHaveCount(1)

  // The saved file opens as well.
  await page.getByRole('button', { name: 'Close project' }).click()
  await page.getByTestId('start-open-input').setInputFiles(savedFile)
  await expect(page.getByTestId('wall')).toHaveCount(2)
})
