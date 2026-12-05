import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import 'fake-indexeddb/auto'
import i18n from '../i18n'

await i18n.changeLanguage('en')

if (typeof window.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends window.MouseEvent {
    readonly pointerId: number

    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init)
      this.pointerId = init.pointerId ?? 1
    }
  }
  for (const target of [globalThis, window]) {
    Object.defineProperty(target, 'PointerEvent', {
      value: PointerEventPolyfill,
      configurable: true,
      writable: true,
    })
  }
}

afterEach(cleanup)
