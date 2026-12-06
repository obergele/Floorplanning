import { expect, test, type Page } from '@playwright/test'
import { clickImage, createProject, moveToImage, tool, uploadScan } from './helpers.ts'

/** Square metres from an area text such as "40.4 m²" (English). */
const squareMetres = (text: string): number => Number(text.replace(/\s*m²$/, ''))

/** The area of the room at a pixel of the scan, read from the panel after selecting it. */
async function roomArea(page: Page, x: number, y: number): Promise<number> {
  await tool(page, 'Select').click()
  await clickImage(page, x, y)
  const area = page.locator('output[aria-label="Area"]')
  await expect(area).toHaveText(/^\d+\.\d\sm²$/)
  return squareMetres((await area.textContent()) ?? '')
}

test('drags an inner wall sideways, and the rooms in the plan follow', async ({ page }) => {
  await createProject(page, 'Drag walls')
  await uploadScan(page, 'synthetic-plan.png')
  await expect(page.getByTestId('backdrop')).toBeVisible()

  // Set the scale from the dimension line, which stands for 10 000 mm: 10 mm per pixel.
  await clickImage(page, 100, 60)
  await clickImage(page, 1100, 60)
  await page.getByLabel('Length (mm)').fill('10000')
  await page.getByRole('button', { name: 'Use this length' }).click()

  // Outer walls 9000 × 5000 mm, and a partition at x = 600 px (4500 mm from the left wall).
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

  // A plan with a room on each side of the partition.
  await page.getByRole('button', { name: 'New plan', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'New plan' })
  await dialog.getByLabel('Start from').selectOption({ label: 'The structure only' })
  await dialog.getByRole('button', { name: 'Create plan' }).click()
  await expect(dialog).toBeHidden()
  await tool(page, 'Room').click()
  await clickImage(page, 375, 400)
  await clickImage(page, 825, 400)
  await expect(page.getByTestId('room')).toHaveCount(2)
  // About 4300 × 4700 mm and 3300 × 4700 mm inside the 300 mm outer walls and the 100 mm
  // partition. The scale comes from clicks, so the areas vary by a little between browsers.
  const leftBefore = await roomArea(page, 375, 400)
  const rightBefore = await roomArea(page, 825, 400)
  expect(leftBefore).toBeGreaterThan(19.5)
  expect(leftBefore).toBeLessThan(21)

  // In the Structure tab, drag the partition 100 px (1000 mm) to the right.
  await page.getByRole('tab', { name: 'Structure' }).click()
  await tool(page, 'Select').click()
  await moveToImage(page, 600, 400)
  await page.mouse.down()
  await moveToImage(page, 650, 400)
  await moveToImage(page, 700, 400)
  await page.mouse.up()
  await expect(page.getByTestId('wall')).toHaveCount(5)

  // The plan's rooms followed: about 1000 × 4700 mm (4.7 m²) moved from right to left.
  await page.getByRole('tab', { name: 'Plan A' }).click()
  const gained = (await roomArea(page, 375, 400)) - leftBefore
  const lost = rightBefore - (await roomArea(page, 900, 400))
  expect(gained).toBeGreaterThan(4.4)
  expect(gained).toBeLessThan(5)
  expect(Math.abs(gained - lost)).toBeLessThanOrEqual(0.2)
})
