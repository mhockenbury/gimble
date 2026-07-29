import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { saveActiveCombat, loadActiveCombat, clearActiveCombat } from './combatRepo'
import type { ActiveCombat, CombatantSnapshot } from '../domain/combat'
import type { Ability } from '../domain/types'

const noSaves: Record<Ability, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }

function snap(id: string): CombatantSnapshot {
  return {
    instanceId: id,
    sourceRef: { kind: 'srd', id },
    name: id,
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

const combat = (events: ActiveCombat['events'] = []): ActiveCombat => ({
  id: 'c1',
  name: 'Test Combat',
  snapshots: [snap('a'), snap('b')],
  events,
})

describe('combatRepo — session continuation', () => {
  beforeEach(async () => {
    await clearActiveCombat()
  })

  it('returns null when no combat is saved', async () => {
    expect(await loadActiveCombat()).toBeNull()
  })

  it('saves and reloads the active combat verbatim', async () => {
    const c = combat([{ id: 'e1', t: 'damage', target: 'a', amount: 4 }])
    await saveActiveCombat(c, { now: 100 })
    const loaded = await loadActiveCombat()
    expect(loaded).toEqual(c)
  })

  it('is a singleton — a second save replaces the first', async () => {
    await saveActiveCombat(combat([{ id: 'e1', t: 'turn-advance' }]))
    await saveActiveCombat(combat([{ id: 'e2', t: 'turn-advance' }, { id: 'e3', t: 'turn-advance' }]))
    const loaded = await loadActiveCombat()
    expect(loaded?.events).toHaveLength(2)
  })

  it('clear removes the saved combat', async () => {
    await saveActiveCombat(combat())
    await clearActiveCombat()
    expect(await loadActiveCombat()).toBeNull()
  })

  it('preserves the event log so live state re-derives correctly', async () => {
    const c = combat([
      { id: 'e1', t: 'damage', target: 'a', amount: 3 },
      { id: 'e2', t: 'condition-add', target: 'b', condition: { key: 'poisoned' } },
    ])
    await saveActiveCombat(c)
    const loaded = await loadActiveCombat()
    expect(loaded?.events.map((e) => e.t)).toEqual(['damage', 'condition-add'])
  })
})
