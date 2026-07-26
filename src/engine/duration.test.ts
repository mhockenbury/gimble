import { describe, it, expect } from 'vitest'
import { buildExpiry, expiryLabel, DURATION_OPTIONS } from './duration'

describe('buildExpiry', () => {
  it('returns undefined for indefinite (no auto-expiry)', () => {
    expect(buildExpiry('indefinite', 'x')).toBeUndefined()
  })
  it('keys start/end-of-turn expiry to the owner', () => {
    expect(buildExpiry('start-of-turn', 'goblin-1')).toEqual({ kind: 'start-of-turn', ownerInstanceId: 'goblin-1' })
    expect(buildExpiry('end-of-turn', 'goblin-1')).toEqual({ kind: 'end-of-turn', ownerInstanceId: 'goblin-1' })
  })
})

describe('expiryLabel', () => {
  it('is null when there is no expiry', () => {
    expect(expiryLabel(undefined)).toBeNull()
  })
  it('describes the turn-boundary kinds', () => {
    expect(expiryLabel({ kind: 'end-of-turn', ownerInstanceId: 'x' })).toMatch(/its next turn/i)
    expect(expiryLabel({ kind: 'start-of-turn', ownerInstanceId: 'x' })).toMatch(/start of its next turn/i)
  })
  it('is null for kinds that do not auto-expire on a turn boundary', () => {
    expect(expiryLabel({ kind: 'indefinite' })).toBeNull()
  })
})

describe('DURATION_OPTIONS', () => {
  it('offers indefinite plus the two turn-boundary choices', () => {
    expect(DURATION_OPTIONS.map((d) => d.value)).toEqual(['indefinite', 'end-of-turn', 'start-of-turn'])
  })
})
