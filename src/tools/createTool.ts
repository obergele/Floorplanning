import type { ToolId } from '../store/types'
import { createCalibrateTool } from './calibrateTool'
import { createOpeningTool } from './openingTool'
import { createRectangleTool } from './rectangleTool'
import { createSelectTool } from './selectTool'
import { createStraightenTool } from './straightenTool'
import type { Tool } from './types'
import { createWallTool } from './wallTool'

export function createTool(id: ToolId): Tool {
  switch (id) {
    case 'select':
      return createSelectTool()
    case 'wall':
      return createWallTool()
    case 'rectangle':
      return createRectangleTool()
    case 'door':
      return createOpeningTool('door')
    case 'window':
      return createOpeningTool('window')
    case 'calibrate':
      return createCalibrateTool()
    case 'straighten':
      return createStraightenTool()
    case 'demolish':
    case 'room':
    case 'apartment':
      // Placeholders until Task 11 adds the Demolish, Room, and Apartment tools.
      return createSelectTool()
  }
}
