import type { ToolId } from '../store/types'
import { createApartmentTool } from './apartmentTool'
import { createCalibrateTool } from './calibrateTool'
import { createDemolishTool } from './demolishTool'
import { createFurnitureTool } from './furnitureTool'
import { createOpeningTool } from './openingTool'
import { createPanTool } from './panTool'
import { createRectangleTool } from './rectangleTool'
import { createRoomTool } from './roomTool'
import { createSelectTool } from './selectTool'
import { createStraightenTool } from './straightenTool'
import type { Tool } from './types'
import { createWallTool } from './wallTool'

export function createTool(id: ToolId): Tool {
  switch (id) {
    case 'select':
      return createSelectTool()
    case 'pan':
      return createPanTool()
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
      return createDemolishTool()
    case 'room':
      return createRoomTool()
    case 'apartment':
      return createApartmentTool()
    case 'furniture':
      return createFurnitureTool()
  }
}
