import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// RTL auto-cleanup relies on a global afterEach; register it explicitly since we
// don't enable Vitest globals.
afterEach(() => {
  cleanup()
})
