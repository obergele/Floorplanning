import type { Tool } from './types'

/**
 * The Hand tool. While it is active the canvas turns a left-drag into moving the view (as it does
 * with Space held or the middle button), so the pointer never reaches the tool and it changes
 * nothing in the drawing. It exists to be visible in the toolbar and to explain itself in the hint.
 */
export function createPanTool(): Tool {
  return {
    id: 'pan',

    pointerDown() {},

    pointerMove() {},

    pointerUp() {},

    keyDown() {
      return false
    },

    cancel() {},

    overlay() {
      return []
    },

    hint() {
      return { key: 'hints.pan' }
    },
  }
}
