import { expect, test } from '@playwright/test'
import { clickImage, createProject, tool, uploadScan, useDownloadsForSaving } from './helpers.ts'

test('never contacts another origin and violates no security policy', async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('baseURL is not configured')
  const origin = new URL(baseURL).origin
  const foreign: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (url.startsWith('data:') || url.startsWith('blob:')) return
    if (new URL(url).origin !== origin) foreign.push(url)
  })
  await page.addInitScript(() => {
    const log: string[] = []
    Object.defineProperty(window, '__cspViolations', { value: log })
    document.addEventListener('securitypolicyviolation', (e) => {
      log.push(`${e.violatedDirective} ${e.blockedURI}`)
    })
  })
  await useDownloadsForSaving(page)

  await createProject(page, 'Privacy check')
  await uploadScan(page, 'synthetic-plan.pdf')
  await page.getByRole('button', { name: 'Use this page' }).click()
  await expect(page.getByTestId('backdrop')).toBeVisible({ timeout: 20_000 })

  await page.getByRole('button', { name: 'Replace scan' }).click()
  await uploadScan(page, 'synthetic-plan.png')
  await expect(page.getByTestId('backdrop')).toBeVisible()

  await tool(page, 'Wall').click()
  await clickImage(page, 150, 150)
  await clickImage(page, 1050, 150)
  await expect(page.getByTestId('wall')).toHaveCount(1)

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save file' }).click()
  await downloadPromise
  await page.getByRole('dialog', { name: 'File saved' }).getByRole('button', { name: 'OK' }).click()

  // Export a PDF (loads jsPDF, svg2pdf.js, and the fonts) and a PNG, both with the scan.
  for (const format of ['PDF document', 'Image (PNG)']) {
    await page.getByRole('button', { name: 'Export' }).click()
    const dialog = page.getByRole('dialog', { name: 'Export plan' })
    await dialog.getByLabel(format).check()
    await dialog.getByLabel('Include the scan').check()
    const exported = page.waitForEvent('download')
    await dialog.getByRole('button', { name: 'Download' }).click()
    await exported
    await expect(dialog).toBeHidden()
  }

  const violations = await page.evaluate(
    () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
  )
  expect(foreign).toEqual([])
  expect(violations).toEqual([])
})
