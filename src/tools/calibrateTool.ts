import type { Tool } from './types'
import { createTwoPointTool } from './twoPointTool'

export function createCalibrateTool(): Tool {
  return createTwoPointTool({
    id: 'calibrate',
    startHint: 'hints.calibrateStart',
    endHint: 'hints.calibrateEnd',
    onComplete: (p1, p2, ctx) => ctx.openDialog({ kind: 'calibrate', p1, p2 }),
  })
}
