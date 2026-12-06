import { expect, test } from '@playwright/test'
import { clickImage, createProject, moveToImage, tool, uploadScan } from './helpers.ts'

/** Square metres from an area text such as "40.4 m²" (English) or "40,4 m²" (Finnish). */
const squareMetres = (text: string): number => Number(text.replace(/\s*m²$/, '').replace(',', '.'))

test('lays out a plan, demolishes a wall, and reopens it after a reload', async ({ page }) => {
  await createProject(page, 'Plan layout')
  await uploadScan(page, 'synthetic-plan.png')
  await expect(page.getByTestId('backdrop')).toBeVisible()
  await expect(tool(page, 'Set scale')).toHaveAttribute('aria-pressed', 'true')

  // Set the scale from the dimension line, which stands for 10 000 mm.
  await clickImage(page, 100, 60)
  await clickImage(page, 1100, 60)
  await page.getByLabel('Length (mm)').fill('10000')
  await page.getByRole('button', { name: 'Use this length' }).click()
  await expect(tool(page, 'Wall')).toHaveAttribute('aria-pressed', 'true')

  // The outer walls: one rectangle along the scan's outline. New walls start as exterior walls.
  await tool(page, 'Rectangle').click()
  await moveToImage(page, 150, 150)
  await page.mouse.down()
  await moveToImage(page, 600, 400)
  await moveToImage(page, 1050, 650)
  await page.mouse.up()
  await expect(page.getByTestId('wall')).toHaveCount(4)

  // The partition at x = 600, from the top wall to the bottom wall.
  await page.getByLabel('Wall type').selectOption('partition')
  await tool(page, 'Wall').click()
  await clickImage(page, 600, 150)
  await clickImage(page, 600, 650)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('wall')).toHaveCount(5)

  // A new plan from the structure only. It opens in its own tab and shows the existing walls.
  await page.getByRole('button', { name: 'New plan', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'New plan' })
  await expect(dialog.getByLabel('Name')).toHaveValue('Plan A')
  await dialog.getByLabel('Start from').selectOption({ label: 'The structure only' })
  await dialog.getByRole('button', { name: 'Create plan' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('tab', { name: 'Plan A' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('wall')).toHaveCount(5)

  // Fill both halves of the building with rooms.
  await tool(page, 'Room').click()
  await clickImage(page, 375, 400)
  await clickImage(page, 825, 400)
  await expect(page.getByTestId('room')).toHaveCount(2)

  // Add an apartment (it becomes the active one) and assign both rooms with the Apartment tool.
  // Esc with the Select tool clears any selection, so the panel lists the apartments.
  await tool(page, 'Select').click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Add apartment' }).click()
  await tool(page, 'Apartment').click()
  await clickImage(page, 375, 400)
  await clickImage(page, 825, 400)
  await tool(page, 'Select').click()
  await page.keyboard.press('Escape')

  const apartments = page.getByRole('list', { name: 'Apartments' }).getByRole('listitem')
  await expect(apartments).toHaveCount(1)
  await expect(apartments).toContainText('Apartment A')
  await expect(apartments).toContainText('2 rooms')
  const area = apartments.getByText(/^\d+[.,]\d\sm²$/)
  await expect(area).toBeVisible()
  const areaText = (await area.textContent()) ?? ''
  const value = squareMetres(areaText)
  expect(value).toBeGreaterThanOrEqual(38)
  expect(value).toBeLessThanOrEqual(42)
  await expect(page.getByTestId('unit-label')).toHaveCount(1)
  await expect(page.getByTestId('unit-label')).toContainText('Apartment A')

  // Demolish the partition in this plan, undo, and redo.
  await tool(page, 'Demolish').click()
  await clickImage(page, 600, 400)
  await expect(page.getByTestId('demolished-wall')).toHaveCount(1)
  await expect(page.getByTestId('wall')).toHaveCount(4)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('demolished-wall')).toHaveCount(0)
  await expect(page.getByTestId('wall')).toHaveCount(5)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(page.getByTestId('demolished-wall')).toHaveCount(1)
  await expect(page.getByTestId('wall')).toHaveCount(4)

  // Rooms and demolition belong to the plan: the Structure tab shows all five walls, no rooms,
  // and no room tools.
  await page.getByRole('tab', { name: 'Structure' }).click()
  await expect(page.getByRole('tab', { name: 'Structure' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(page.getByTestId('wall')).toHaveCount(5)
  await expect(page.getByTestId('demolished-wall')).toHaveCount(0)
  await expect(page.getByTestId('room')).toHaveCount(0)
  await expect(tool(page, 'Room')).toHaveCount(0)

  // Autosave runs one second after the last change; let it finish, then reload and reopen.
  await page.waitForTimeout(1_500)
  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible()
  await page.reload()
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Plan layout' })
    .getByRole('button', { name: 'Open' })
    .click()

  // The plan comes back with its rooms, its apartment and area, and the demolished wall.
  await page.getByRole('tab', { name: 'Plan A' }).click()
  await expect(page.getByRole('tab', { name: 'Plan A' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('room')).toHaveCount(2)
  await expect(page.getByTestId('demolished-wall')).toHaveCount(1)
  await expect(page.getByTestId('wall')).toHaveCount(4)
  const reopened = page.getByRole('list', { name: 'Apartments' }).getByRole('listitem')
  await expect(reopened).toHaveCount(1)
  await expect(reopened).toContainText('Apartment A')
  await expect(reopened).toContainText('2 rooms')
  await expect(reopened.getByText(/^\d+[.,]\d\sm²$/)).toHaveText(areaText)
  await expect(page.getByTestId('unit-label')).toContainText('Apartment A')
})
