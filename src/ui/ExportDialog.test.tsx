import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ExportRequest, ExportResult } from '../io/export/exportPlans'
import { setBackdrop } from '../model/backdrop'
import { sequentialIds } from '../model/ids'
import { variantLayer } from '../model/layers'
import { makeProject, makeWall, PLAN_ID } from '../model/testing'
import type { Project } from '../model/types'
import { addVariant } from '../model/variants'
import { resetEditor, useEditor } from '../store/editorStore'
import { ExportDialog } from './ExportDialog'

/** A 9 m wall; a 22 000 mm wall does not fit A4 or A3 at 1:50 (440 mm on paper). */
const house = (length = 9000): Project => ({
  ...makeProject({ walls: [makeWall('w1', [0, 0], [length, 0], { thickness: 300 })] }),
  name: 'House',
})

interface SetupOptions {
  project?: Project
  open?: string
  compare?: boolean
  fail?: boolean
  demolishedVisible?: boolean
}

/** The dialog over a project with a second plan "Plan B", exporting through fakes. */
function setup({
  project = house(),
  open,
  compare = false,
  fail = false,
  demolishedVisible = true,
}: SetupOptions = {}) {
  resetEditor()
  const editor = useEditor.getState()
  editor.openProject(project, {})
  editor.apply((p) => addVariant(p, { id: 'plan-b', name: 'Plan B' }, sequentialIds('c')))
  if (open) editor.setLayer(variantLayer(open))
  if (compare) editor.setCompare({ left: PLAN_ID, right: 'plan-b' })
  if (!demolishedVisible) editor.setDemolishedVisible(false)
  editor.setDialog({ kind: 'export' })
  const blob = new Blob(['%PDF'], { type: 'application/pdf' })
  const exporter = vi.fn(async (_request: ExportRequest): Promise<ExportResult> => {
    if (fail) throw new Error('No canvas')
    return { ok: true, blob, fileName: 'House - Current.pdf' }
  })
  const download = vi.fn()
  render(<ExportDialog exporter={exporter} download={download} />)
  return { exporter, download, blob, dialog: screen.getByRole('dialog', { name: 'Export plan' }) }
}

const downloadButton = () => screen.getByRole('button', { name: 'Download' })

describe('ExportDialog', () => {
  it('exports the first plan as an A4 landscape PDF fitted to the page by default', async () => {
    const { exporter, download, blob, dialog } = setup()
    expect(within(dialog).getByLabelText('Plan')).toHaveValue(PLAN_ID)
    expect(within(dialog).getByLabelText('PDF document')).toBeChecked()
    expect(within(dialog).getByLabelText('Paper size')).toHaveValue('a4')
    expect(within(dialog).getByLabelText('Orientation')).toHaveValue('landscape')
    expect(within(dialog).getByLabelText('Scale')).toHaveValue('fit')
    expect(within(dialog).getByLabelText('Include the scan')).toBeDisabled()
    await userEvent.click(downloadButton())
    await waitFor(() => expect(download).toHaveBeenCalledWith(blob, 'House - Current.pdf'))
    expect(exporter.mock.calls[0][0]).toMatchObject({
      variantIds: [PLAN_ID],
      format: { kind: 'pdf', paper: 'a4', orientation: 'landscape', scale: 'fit' },
      includeScan: false,
      includeDemolished: true,
      language: 'en',
    })
    expect(useEditor.getState().dialog).toBe(null)
  })

  it('starts at the open plan, and exports a PNG at the chosen resolution', async () => {
    const { exporter, dialog } = setup({ open: 'plan-b' })
    expect(within(dialog).getByLabelText('Plan')).toHaveValue('plan-b')
    await userEvent.click(within(dialog).getByLabelText('Image (PNG)'))
    expect(within(dialog).queryByLabelText('Paper size')).toBe(null)
    const resolution = within(dialog).getByLabelText('Resolution')
    expect(resolution).toHaveValue('2')
    expect(within(dialog).getByRole('option', { name: '4× (4,800 px)' })).toBeInTheDocument()
    await userEvent.selectOptions(resolution, '4')
    await userEvent.click(downloadButton())
    await waitFor(() => expect(exporter).toHaveBeenCalled())
    expect(exporter.mock.calls[0][0]).toMatchObject({
      variantIds: ['plan-b'],
      format: { kind: 'png', factor: 4 },
    })
  })

  it('exports the two compared plans side by side', async () => {
    const { exporter, dialog } = setup({ compare: true })
    expect(within(dialog).getByText('Current and Plan B side by side')).toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Plan')).toBe(null)
    await userEvent.click(downloadButton())
    await waitFor(() => expect(exporter).toHaveBeenCalled())
    expect(exporter.mock.calls[0][0].variantIds).toEqual([PLAN_ID, 'plan-b'])
  })

  it('says when the plan does not fit at the chosen scale, and offers no download', async () => {
    const { exporter, dialog } = setup({ project: house(22_000) })
    await userEvent.selectOptions(within(dialog).getByLabelText('Scale'), '50')
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'The plan does not fit on the page at this scale.',
    )
    expect(downloadButton()).toBeDisabled()
    await userEvent.selectOptions(within(dialog).getByLabelText('Paper size'), 'a3')
    // 22 000 mm at 1:50 is 440 mm: A3 landscape has 400 mm, still too little.
    expect(downloadButton()).toBeDisabled()
    await userEvent.selectOptions(within(dialog).getByLabelText('Scale'), 'fit')
    expect(within(dialog).queryByRole('alert')).toBe(null)
    expect(downloadButton()).toBeEnabled()
    expect(exporter).not.toHaveBeenCalled()
  })

  it('says when there is nothing to export yet', () => {
    const { dialog } = setup({ project: makeProject() })
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'There is nothing to export yet. Draw walls or rooms first.',
    )
    expect(downloadButton()).toBeDisabled()
  })

  it('keeps the dialog open and says so when the export fails', async () => {
    const { download, dialog } = setup({ fail: true })
    await userEvent.click(downloadButton())
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The file could not be made.',
    )
    expect(download).not.toHaveBeenCalled()
    expect(useEditor.getState().dialog).toEqual({ kind: 'export' })
    expect(downloadButton()).toBeEnabled()
  })

  it('includes the scan when asked to', async () => {
    const scanned = setBackdrop(house(), {
      imageId: 'img1',
      widthPx: 1200,
      heightPx: 800,
      source: { kind: 'image' },
    })
    const { exporter, dialog } = setup({ project: scanned })
    const scan = within(dialog).getByLabelText('Include the scan')
    expect(scan).not.toBeChecked()
    await userEvent.click(scan)
    await userEvent.click(downloadButton())
    await waitFor(() => expect(exporter).toHaveBeenCalled())
    expect(exporter.mock.calls[0][0].includeScan).toBe(true)
  })

  it('closes with Cancel', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(useEditor.getState().dialog).toBe(null)
  })

  it('starts from the screen setting for demolished walls, and can change it for one export', async () => {
    const { exporter, dialog } = setup({ demolishedVisible: false })
    const toggle = within(dialog).getByLabelText('Show demolished walls')
    expect(toggle).not.toBeChecked()
    await userEvent.click(toggle)
    await userEvent.click(downloadButton())
    await waitFor(() => expect(exporter).toHaveBeenCalled())
    expect(exporter.mock.calls[0][0].includeDemolished).toBe(true)
    expect(useEditor.getState().demolishedVisible).toBe(false)
  })
})
