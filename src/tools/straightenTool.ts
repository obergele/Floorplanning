import { straightenBackdrop } from '../model/backdrop'
import type { Tool } from './types'
import { createTwoPointTool } from './twoPointTool'

export function createStraightenTool(): Tool {
  return createTwoPointTool({
    id: 'straighten',
    startHint: 'hints.straightenStart',
    endHint: 'hints.straightenEnd',
    onComplete: (p1, p2, ctx) => {
      if (ctx.apply((project) => straightenBackdrop(project, p1, p2))) {
        ctx.showMessage({ key: 'messages.straightened', tone: 'info' })
        ctx.setTool('select')
      }
    },
  })
}
