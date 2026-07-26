import { describe, it, expect } from 'vitest'
import { snapshotCombatant } from './snapshot'
import type { Combatant } from './types'

function combatant(over: Partial<Combatant> = {}): Combatant {
  return {
    id: 'sela',
    name: 'Sela',
    ac: 15,
    hpCurrent: 28,
    hpMax: 36,
    saves: { str: 0, dex: 5, con: 1, int: 2, wis: 1, cha: 2 },
    passivePerception: 14,
    initiativeBonus: 0,
    conditions: ['restrained'],
    damageResistances: ['fire'],
    damageImmunities: [],
    damageVulnerabilities: [],
    attacks: [],
    isPC: true,
    coaching: true,
    ...over,
  }
}

describe('snapshotCombatant', () => {
  it('captures adjudication stats at combat start', () => {
    const s = snapshotCombatant(combatant(), { initiative: 19, turnOrder: 0 })
    expect(s.name).toBe('Sela')
    expect(s.ac).toBe(15)
    expect(s.hpMax).toBe(36)
    expect(s.saves.dex).toBe(5)
    expect(s.damageResistances).toEqual(['fire'])
    expect(s.isPC).toBe(true)
    expect(s.coaching).toBe(true)
  })

  it('snapshots CURRENT hp as hpInitial (a PC may enter already damaged)', () => {
    const s = snapshotCombatant(combatant({ hpCurrent: 28, hpMax: 36 }), { initiative: 19, turnOrder: 0 })
    expect(s.hpInitial).toBe(28)
    expect(s.tempHPInitial).toBe(0)
  })

  it('carries conditions as ConditionInstances', () => {
    const s = snapshotCombatant(combatant({ conditions: ['restrained', 'poisoned'] }), { initiative: 10, turnOrder: 1 })
    expect(s.initialConditions.map((c) => c.key)).toEqual(['restrained', 'poisoned'])
  })

  it('records initiative and turnOrder from the entry args', () => {
    const s = snapshotCombatant(combatant(), { initiative: 12, turnOrder: 3 })
    expect(s.initiative).toBe(12)
    expect(s.turnOrder).toBe(3)
  })

  it('keeps a sourceRef for display/traceability', () => {
    const s = snapshotCombatant(combatant({ id: 'goblin-1', isPC: false }), {
      initiative: 8,
      turnOrder: 0,
      sourceKind: 'srd',
    })
    expect(s.sourceRef).toEqual({ kind: 'srd', id: 'goblin-1' })
  })

  it('defaults sourceKind to pc for PCs and srd otherwise', () => {
    expect(snapshotCombatant(combatant({ isPC: true }), { initiative: 1, turnOrder: 0 }).sourceRef.kind).toBe('pc')
    expect(snapshotCombatant(combatant({ isPC: false }), { initiative: 1, turnOrder: 0 }).sourceRef.kind).toBe('srd')
  })

  it('allows an explicit tempHPInitial override', () => {
    const s = snapshotCombatant(combatant(), { initiative: 1, turnOrder: 0, tempHPInitial: 5 })
    expect(s.tempHPInitial).toBe(5)
  })
})
