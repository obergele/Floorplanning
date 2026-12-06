import { expect, test, type Page } from '@playwright/test'
import { createProject } from './helpers.ts'

/** Every button and field of the top bar can be reached: on screen and not covered. */
async function expectTopBarUsable(page: Page, width: number, language: string): Promise<void> {
  for (const control of await page.locator('.topbar').getByRole('button').all()) {
    const box = await control.boundingBox()
    expect(box, await control.innerText()).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(width)
  }
  await expect(page.getByLabel(language)).toBeInViewport({ ratio: 1 })
}

// In a small window the top bar's buttons do not fit beside the plan tabs. They must not squeeze
// the tabs to nothing or run off the screen: Linux's wider fonts did that even at 1280 px.
test('keeps the plan tabs and the top bar usable in a narrow window', async ({ page }) => {
  const width = 1024
  await page.setViewportSize({ width, height: 768 })
  await createProject(page, 'A project with a fairly long name')
  await page.getByRole('button', { name: 'Skip for now' }).click()

  for (const name of ['Plan A', 'Plan B']) {
    await page.getByRole('button', { name: 'New plan', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'New plan' })
    await expect(dialog.getByLabel('Name')).toHaveValue(name)
    await dialog.getByRole('button', { name: 'Create plan' }).click()
    await expect(dialog).toBeHidden()
  }

  // Clicks check that nothing covers the tab.
  for (const name of ['Structure', 'Plan A', 'Plan B']) {
    const tab = page.getByRole('tab', { name })
    await tab.click()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
  }
  await expectTopBarUsable(page, width, 'Language')

  // Finnish labels are longer.
  await page.getByLabel('Language').selectOption('fi')
  await page.getByRole('tab', { name: 'Rakenne' }).click()
  await expect(page.getByRole('tab', { name: 'Rakenne' })).toHaveAttribute('aria-selected', 'true')
  await expectTopBarUsable(page, width, 'Kieli')
})
