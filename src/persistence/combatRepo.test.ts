import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { saveCombat, listCombats, loadCombat, clearCombat } from './combatRepo'
import { db } from './db'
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

const combat = (id: string, name: string, events: ActiveCombat['events'] = []): ActiveCombat => ({
  id,
  name,
  snapshots: [snap('a'), snap('b')],
  events,
})

describe('combatRepo — multiple simultaneous combats', () => {
  beforeEach(async () => {
    await db.activeCombat.clear()
  })

  it('returns null / empty when nothing is saved', async () => {
    expect(await loadCombat('nope')).toBeNull()
    expect(await listCombats()).toEqual([])
  })

  it('saves and reloads a combat verbatim by id', async () => {
    const c = combat('c1', 'Fight A', [{ id: 'e1', t: 'damage', target: 'a', amount: 4 }])
    await saveCombat(c, { now: 100 })
    expect(await loadCombat('c1')).toEqual(c)
  })

  it('keeps multiple combats side by side; a save only replaces its own id', async () => {
    await saveCombat(combat('c1', 'Fight A', [{ id: 'e1', t: 'turn-advance' }]), { now: 1 })
    await saveCombat(combat('c2', 'Fight B'), { now: 2 })
    // update c1 — must not touch c2
    await saveCombat(combat('c1', 'Fight A', [{ id: 'e2', t: 'turn-advance' }, { id: 'e3', t: 'turn-advance' }]), { now: 3 })

    const ids = (await listCombats()).map((c) => c.id).sort()
    expect(ids).toEqual(['c1', 'c2'])
    expect((await loadCombat('c1'))?.events).toHaveLength(2)
    expect((await loadCombat('c2'))?.events).toHaveLength(0)
  })

  it('lists combats most-recently-updated first', async () => {
    await saveCombat(combat('old', 'Old'), { now: 1 })
    await saveCombat(combat('new', 'New'), { now: 5 })
    expect((await listCombats()).map((c) => c.id)).toEqual(['new', 'old'])
  })

  it('clearing one combat leaves the others', async () => {
    await saveCombat(combat('c1', 'A'), { now: 1 })
    await saveCombat(combat('c2', 'B'), { now: 2 })
    await clearCombat('c1')
    const ids = (await listCombats()).map((c) => c.id)
    expect(ids).toEqual(['c2'])
    expect(await loadCombat('c1')).toBeNull()
  })

  it('preserves the event log so live state re-derives correctly', async () => {
    const c = combat('c1', 'A', [
      { id: 'e1', t: 'damage', target: 'a', amount: 3 },
      { id: 'e2', t: 'condition-add', target: 'b', condition: { key: 'poisoned' } },
    ])
    await saveCombat(c)
    expect((await loadCombat('c1'))?.events.map((e) => e.t)).toEqual(['damage', 'condition-add'])
  })
})
