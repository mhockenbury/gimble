import { describe, it, expect } from 'vitest'
import { instanceNames, expandRoster, buildCombat, pcsInCombats, type EncounterSpec, type PartyMember } from './prep'
import type { Ability } from './types'

const noSaves: Record<Ability, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }

const pc = (id: string, name: string): PartyMember => ({
  id,
  name,
  ac: 15,
  saves: noSaves,
  passivePerception: 12,
  initiativeBonus: 2,
  attacks: [],
  coaching: true,
})

describe('instanceNames', () => {
  it('keeps a single instance un-numbered', () => {
    expect(instanceNames('Ogre', 1)).toEqual(['Ogre'])
  })
  it('numbers groups', () => {
    expect(instanceNames('Goblin', 3)).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3'])
  })
  it('treats 0 or negative as a single', () => {
    expect(instanceNames('Bat', 0)).toEqual(['Bat'])
  })
})

describe('expandRoster', () => {
  const spec: EncounterSpec = {
    name: 'Test Fight',
    party: [pc('sela', 'Sela'), pc('amos', 'Amos')],
    enemies: [
      { creatureName: 'Goblin Boss', count: 2 },
      { creatureName: 'Ogre', count: 1 },
    ],
  }

  it('lists PCs first, then enemies in entry order', () => {
    const r = expandRoster(spec)
    expect(r.slice(0, 2).map((c) => c.name)).toEqual(['Sela', 'Amos'])
    expect(r.every((c, i) => (i < 2 ? c.isPC : !c.isPC))).toBe(true)
  })

  it('auto-names grouped enemies and gives stable ids', () => {
    const r = expandRoster(spec)
    const enemies = r.filter((c) => !c.isPC)
    expect(enemies.map((c) => c.name)).toEqual(['Goblin Boss 1', 'Goblin Boss 2', 'Ogre'])
    expect(enemies.map((c) => c.id)).toEqual(['goblin-boss-1', 'goblin-boss-2', 'ogre-1'])
  })

  it('pulls real SRD stats for enemies', () => {
    const boss = expandRoster(spec).find((c) => c.name === 'Goblin Boss 1')!
    expect(boss.ac).toBe(17)
    expect(boss.hpMax).toBe(21)
    expect(boss.attacks.length).toBeGreaterThan(0)
  })

  it('skips unknown creature names', () => {
    const r = expandRoster({ name: 'x', party: [], enemies: [{ creatureName: 'Fake Beast', count: 2 }] })
    expect(r).toEqual([])
  })

  it('carries a PC hpMax from the sheet into the combatant (for HP pre-fill)', () => {
    const withHp = { ...pc('sela', 'Sela'), hpMax: 36 }
    const c = expandRoster({ name: 'x', party: [withHp], enemies: [] })[0]
    expect(c.hpMax).toBe(36)
    expect(c.hpCurrent).toBe(36) // defaults to full until combat start confirms
  })

  it('leaves hpMax 0 for a PC with no sheet HP (manual entry)', () => {
    const c = expandRoster({ name: 'x', party: [pc('a', 'A')], enemies: [] })[0]
    expect(c.hpMax).toBe(0)
  })
})

describe('buildCombat', () => {
  const spec: EncounterSpec = {
    name: 'Goblin Ambush',
    party: [pc('sela', 'Sela')],
    enemies: [{ creatureName: 'Goblin Boss', count: 1 }],
  }

  it('produces snapshots with initiative, PC HP, and enemy SRD HP', () => {
    const combatants = expandRoster(spec)
    const initiative = [
      { instanceId: 'sela', initiative: 18, turnOrder: 0 },
      { instanceId: 'goblin-boss-1', initiative: 12, turnOrder: 1 },
    ]
    const combat = buildCombat(spec, combatants, initiative, { sela: { current: 25, max: 36 } })

    const sela = combat.snapshots.find((s) => s.instanceId === 'sela')!
    expect(sela.initiative).toBe(18)
    expect(sela.hpInitial).toBe(25) // entered current HP
    expect(sela.hpMax).toBe(36)

    const boss = combat.snapshots.find((s) => s.instanceId === 'goblin-boss-1')!
    expect(boss.initiative).toBe(12)
    expect(boss.hpInitial).toBe(21) // full SRD HP
    expect(combat.events).toEqual([])
  })
})

describe('buildCombat — identity for multiple simultaneous combats', () => {
  const spec: EncounterSpec = { name: 'Wolf Fight', party: [pc('ervid', 'Ervid')], enemies: [] }

  it('stores the encounter name and a slugged id', () => {
    const c = buildCombat(spec, expandRoster(spec), [], {})
    expect(c.name).toBe('Wolf Fight')
    expect(c.id).toBe('combat-wolf-fight')
  })

  it('makes the id unique against existing combats (same-named encounters)', () => {
    const first = buildCombat(spec, expandRoster(spec), [], {})
    const second = buildCombat(spec, expandRoster(spec), [], {}, new Set([first.id]))
    expect(second.id).toBe('combat-wolf-fight-2')
    const third = buildCombat(spec, expandRoster(spec), [], {}, new Set([first.id, second.id]))
    expect(third.id).toBe('combat-wolf-fight-3')
  })

  it('falls back to "Encounter" for a blank name', () => {
    const c = buildCombat({ name: '  ', party: [], enemies: [] }, [], [], {})
    expect(c.name).toBe('Encounter')
    expect(c.id).toBe('combat-encounter')
  })
})

describe('pcsInCombats', () => {
  it('collects PC ids across combats, ignoring enemies', () => {
    const a = buildCombat({ name: 'A', party: [pc('ervid', 'Ervid')], enemies: [{ creatureName: 'Goblin Boss', count: 1 }] }, expandRoster({ name: 'A', party: [pc('ervid', 'Ervid')], enemies: [{ creatureName: 'Goblin Boss', count: 1 }] }), [], {})
    const b = buildCombat({ name: 'B', party: [pc('val', 'Val')], enemies: [] }, expandRoster({ name: 'B', party: [pc('val', 'Val')], enemies: [] }), [], {})
    const ids = pcsInCombats([a, b])
    expect(ids.has('ervid')).toBe(true)
    expect(ids.has('val')).toBe(true)
    expect(ids.has('goblin-boss-1')).toBe(false) // enemy, not a PC
  })

  it('is empty for no combats', () => {
    expect(pcsInCombats([]).size).toBe(0)
  })
})
