import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto' // Dexie needs an IndexedDB impl in jsdom/node tests
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// RTL auto-cleanup relies on a global afterEach; register it explicitly since we
// don't enable Vitest globals.
afterEach(() => {
  cleanup()
})
