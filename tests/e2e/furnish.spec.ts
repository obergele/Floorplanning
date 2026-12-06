import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import {
  clickImage,
  createProject,
  moveToImage,
  pdfText,
  pngDimensions,
  tool,
  uploadScan,
} from './helpers.ts'

test('furnishes a plan, compares two plans, and exports a PDF and a PNG', async ({
  page,
}, testInfo) => {
  await createProject(page, 'Furnish and share')
  await uploadScan(page, 'synthetic-plan.png')
  await expect(page.getByTestId('backdrop')).toBeVisible()

  // Set the scale from the dimension line, which stands for 10 000 mm.
  await clickImage(page, 100, 60)
  await clickImage(page, 1100, 60)
  await page.getByLabel('Length (mm)').fill('10000')
  await page.getByRole('button', { name: 'Use this length' }).click()

  // The outer walls and the partition, as in plan.spec.ts.
  await tool(page, 'Rectangle').click()
  await moveToImage(page, 150, 150)
  await page.mouse.down()
  await moveToImage(page, 600, 400)
  await moveToImage(page, 1050, 650)
  await page.mouse.up()
  await page.getByLabel('Wall type').selectOption('partition')
  await tool(page, 'Wall').click()
  await clickImage(page, 600, 150)
  await clickImage(page, 600, 650)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('wall')).toHaveCount(5)

  // In the first plan: both halves as rooms of one apartment.
  await page.getByRole('tab', { name: 'Current' }).click()
  await tool(page, 'Room').click()
  await clickImage(page, 375, 400)
  await clickImage(page, 825, 400)
  await expect(page.getByTestId('room')).toHaveCount(2)
  await tool(page, 'Select').click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Add apartment' }).click()
  await tool(page, 'Apartment').click()
  await clickImage(page, 375, 400)
  await clickImage(page, 825, 400)

  // A double bed near the top wall of the left room. R turns it a quarter, but the wall turns
  // its back (the pillows) against the wall again, flush with the wall's inner face.
  await tool(page, 'Furniture').click()
  await expect(page.getByRole('heading', { name: 'Furniture library' })).toBeVisible()
  const bed = page.getByRole('button', { name: /^Double bed/ })
  await bed.click()
  await expect(bed).toHaveAttribute('aria-pressed', 'true')
  await moveToImage(page, 375, 270)
  await page.keyboard.press('r')
  await clickImage(page, 375, 270)
  await expect(page.getByTestId('furniture')).toHaveCount(1)
  await expect(page.getByText('1 furniture item selected')).toBeVisible()
  await expect(page.getByLabel('Rotation (°)')).toHaveValue('0')
  const bedBox = await page.getByTestId('furniture').boundingBox()
  const walls = await page.getByTestId('wall').evaluateAll((elements) =>
    elements.map((e) => {
      const r = e.getBoundingClientRect()
      return { top: r.top, bottom: r.bottom, width: r.width }
    }),
  )
  const topWall = walls.filter((w) => w.width > 300).sort((a, b) => a.top - b.top)[0]
  expect(bedBox).not.toBeNull()
  expect(Math.abs((bedBox?.y ?? 0) - topWall.bottom)).toBeLessThan(1.5)
  await page.keyboard.press('Escape')
  await expect(bed).toHaveAttribute('aria-pressed', 'false')

  // A copy of the plan, then both side by side.
  await page.getByRole('button', { name: 'New plan', exact: true }).click()
  const newPlan = page.getByRole('dialog', { name: 'New plan' })
  await newPlan.getByLabel('Start from').selectOption({ label: 'A copy of “Current”' })
  await newPlan.getByRole('button', { name: 'Create plan' }).click()
  await expect(page.getByRole('tab', { name: 'Plan A' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('furniture')).toHaveCount(1)

  await page.getByRole('button', { name: 'Compare' }).click()
  await expect(page.getByTestId('compare-column')).toHaveCount(2)
  await expect(page.getByLabel('Left plan').locator('option:checked')).toHaveText('Plan A')
  await expect(page.getByLabel('Right plan').locator('option:checked')).toHaveText('Current')
  await expect(page.getByTestId('furniture')).toHaveCount(2)
  for (const name of ['Plan A', 'Current']) {
    await expect(page.getByRole('list', { name: `Apartments in ${name}` })).toContainText(
      'Apartment A',
    )
  }

  // Export the comparison as a PDF and read its text back.
  await page.getByRole('button', { name: 'Export' }).click()
  const exportDialog = page.getByRole('dialog', { name: 'Export plan' })
  await expect(exportDialog).toContainText('Plan A and Current side by side')
  const pdfDownload = page.waitForEvent('download')
  await exportDialog.getByRole('button', { name: 'Download' }).click()
  const pdf = await pdfDownload
  // WebKit on Linux replaces spaces in suggested names with "_".
  expect(pdf.suggestedFilename().replace(/_/g, ' ')).toBe(
    'Furnish and share - Plan A - Current.pdf',
  )
  await expect(exportDialog).toBeHidden()
  const pdfPath = testInfo.outputPath('plans.pdf')
  await pdf.saveAs(pdfPath)
  expect(readFileSync(pdfPath).subarray(0, 5).toString('latin1')).toBe('%PDF-')
  const text = await pdfText(pdfPath)
  for (const words of [
    'Furnish and share',
    'Plan A',
    'Current',
    'Apartment A',
    'Total',
    'Scale 1:',
  ]) {
    expect(text).toContain(words)
  }
  expect(text).toMatch(/\d+\.\d m²/)

  // Back to editing; export the open plan as a PNG at 1×.
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('compare-column')).toHaveCount(0)
  await page.getByRole('button', { name: 'Export' }).click()
  await exportDialog.getByLabel('Image (PNG)').check()
  await exportDialog.getByLabel('Resolution').selectOption('1')
  const pngDownload = page.waitForEvent('download')
  await exportDialog.getByRole('button', { name: 'Download' }).click()
  const png = await pngDownload
  expect(png.suggestedFilename().replace(/_/g, ' ')).toBe('Furnish and share - Plan A.png')
  const pngPath = testInfo.outputPath('plan.png')
  await png.saveAs(pngPath)
  const size = pngDimensions(pngPath)
  expect(Math.max(size.width, size.height)).toBe(1200)
})
