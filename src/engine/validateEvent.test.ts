import { describe, it, expect } from 'vitest'
import { validateEvent } from './validateEvent'
import type { ActiveCombat, CombatEvent, CombatantSnapshot } from '../domain/combat'
import type { Ability } from '../domain/types'

const noSaves: Record<Ability, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }

function snap(instanceId: string): CombatantSnapshot {
  return {
    instanceId,
    sourceRef: { kind: 'srd', id: 'x' },
    name: instanceId,
    ac: 15,
    hpMax: 10,
    hpInitial: 10,
    tempHPInitial: 0,
    saves: noSaves,
    passivePerception: 9,
    attacks: [],
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    coaching: false,
    initiative: 10,
    turnOrder: 0,
    isPC: false,
    initialConditions: [],
  }
}

const combat = (events: CombatEvent[] = []): ActiveCombat => ({
  name: 'Test',
  id: 'c',
  snapshots: [snap('a'), snap('b')],
  events,
})

describe('validateEvent', () => {
  it('accepts a well-formed damage event for a known target', () => {
    const r = validateEvent(combat(), { id: 'e1', t: 'damage', target: 'a', amount: 5 })
    expect(r.ok).toBe(true)
  })

  it('rejects an unknown target id', () => {
    const r = validateEvent(combat(), { id: 'e1', t: 'damage', target: 'ghost', amount: 5 })
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/target/i)
  })

  it('rejects negative damage / heal / temp-hp amounts', () => {
    expect(validateEvent(combat(), { id: 'e1', t: 'damage', target: 'a', amount: -3 }).ok).toBe(false)
    expect(validateEvent(combat(), { id: 'e2', t: 'heal', target: 'a', amount: -1 }).ok).toBe(false)
    expect(validateEvent(combat(), { id: 'e3', t: 'temp-hp', target: 'a', amount: -5 }).ok).toBe(false)
  })

  it('rejects non-integer / NaN amounts', () => {
    expect(validateEvent(combat(), { id: 'e1', t: 'damage', target: 'a', amount: 2.5 }).ok).toBe(false)
    expect(validateEvent(combat(), { id: 'e2', t: 'damage', target: 'a', amount: NaN }).ok).toBe(false)
  })

  it('rejects a duplicate event id', () => {
    const existing = combat([{ id: 'dup', t: 'damage', target: 'a', amount: 1 }])
    const r = validateEvent(existing, { id: 'dup', t: 'heal', target: 'a', amount: 2 })
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/id/i)
  })

  it('accepts a turn-advance (no target)', () => {
    expect(validateEvent(combat(), { id: 'e1', t: 'turn-advance' }).ok).toBe(true)
  })

  it('rejects a condition-add with an empty key', () => {
    const r = validateEvent(combat(), { id: 'e1', t: 'condition-add', target: 'a', condition: { key: '' } })
    expect(r.ok).toBe(false)
  })

  it('rejects malformed / missing event type', () => {
    // Simulates corrupt persisted data.
    const bad = { id: 'e1', target: 'a', amount: 5 } as unknown as CombatEvent
    expect(validateEvent(combat(), bad).ok).toBe(false)
  })
})
