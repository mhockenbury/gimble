import { describe, it, expect } from 'vitest'
import { rollInitiative, resolveInitiativeOrder } from './initiative'

describe('rollInitiative', () => {
  it('adds the bonus to the provided d20 face', () => {
    expect(rollInitiative(2, () => 15)).toBe(17)
  })

  it('handles a negative bonus', () => {
    expect(rollInitiative(-1, () => 10)).toBe(9)
  })

  it('uses a d20 in [1,20] from the rng by default', () => {
    const results = Array.from({ length: 200 }, () => rollInitiative(0))
    expect(Math.min(...results)).toBeGreaterThanOrEqual(1)
    expect(Math.max(...results)).toBeLessThanOrEqual(20)
  })
})

describe('resolveInitiativeOrder', () => {
  it('assigns turnOrder by descending initiative, stable for ties', () => {
    const entries = [
      { instanceId: 'a', initiative: 12 },
      { instanceId: 'b', initiative: 20 },
      { instanceId: 'c', initiative: 12 },
    ]
    const ordered = resolveInitiativeOrder(entries)
    // b (20) first, then a & c (12) in stable input order
    expect(ordered.map((e) => e.instanceId)).toEqual(['b', 'a', 'c'])
    expect(ordered.map((e) => e.turnOrder)).toEqual([0, 1, 2])
  })

  it('preserves each entry initiative', () => {
    const ordered = resolveInitiativeOrder([{ instanceId: 'x', initiative: 7 }])
    expect(ordered[0]).toEqual({ instanceId: 'x', initiative: 7, turnOrder: 0 })
  })
})
