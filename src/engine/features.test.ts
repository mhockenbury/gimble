import { describe, it, expect } from 'vitest'
import {
  applyActiveFeatures,
  activeMeleeBonusDamage,
  attackerFeatureAdvSources,
  targetFeatureAdvSources,
} from './features'
import type { Combatant, Feature } from '../domain/types'

const rage: Feature = {
  name: 'Rage',
  reminder: 'While Raging: +2 damage on STR melee, resistance to b/p/s.',
  toggleable: true,
  whileActive: { resistances: ['bludgeoning', 'piercing', 'slashing'], meleeBonusDamage: 2 },
}

const kekha = (over: Partial<Combatant> = {}): Combatant => ({
  id: 'k',
  name: 'Kekha',
  ac: 14,
  hpCurrent: 15,
  hpMax: 15,
  saves: { str: 5, dex: 1, con: 5, int: -1, wis: 1, cha: 0 },
  passivePerception: 13,
  initiativeBonus: 1,
  conditions: [],
  damageResistances: [],
  damageImmunities: [],
  damageVulnerabilities: [],
  attacks: [],
  features: [rage],
  isPC: true,
  coaching: true,
  ...over,
})

describe('applyActiveFeatures', () => {
  it('adds Rage resistances when the Rage tag is active', () => {
    const c = applyActiveFeatures(kekha(), new Set(['Rage']))
    expect(c.damageResistances).toEqual(expect.arrayContaining(['bludgeoning', 'piercing', 'slashing']))
  })

  it('returns the SAME object (no copy) when no feature is active', () => {
    const base = kekha()
    const c = applyActiveFeatures(base, new Set())
    expect(c).toBe(base)
    expect(c.damageResistances).toEqual([])
  })

  it('does not duplicate a resistance the creature already had', () => {
    const c = applyActiveFeatures(kekha({ damageResistances: ['slashing'] }), new Set(['Rage']))
    expect(c.damageResistances.filter((r) => r === 'slashing')).toHaveLength(1)
  })

  it('ignores non-toggleable features', () => {
    const passive: Feature = { name: 'Savage Attacker', reminder: 'Reroll damage once per turn.' }
    const c = applyActiveFeatures(kekha({ features: [passive] }), new Set(['Savage Attacker']))
    expect(c.damageResistances).toEqual([])
  })
})

const reckless: Feature = {
  name: 'Reckless Attack',
  reminder: 'Advantage on your melee attacks; attacks against you have Advantage until your next turn.',
  toggleable: true,
  whileActive: { advantageOnAttacks: true, advantageAgainst: true },
}

describe('feature advantage sources', () => {
  it('an attacker using Reckless Attack has advantage on their attacks', () => {
    const c = kekha({ features: [reckless], conditions: ['Reckless Attack'] })
    const src = attackerFeatureAdvSources(c)
    expect(src).toHaveLength(1)
    expect(src[0]).toMatchObject({ dir: 'adv' })
    expect(src[0].reason).toMatch(/reckless/i)
  })

  it('a target using Reckless Attack grants advantage to attacks against them', () => {
    const c = kekha({ features: [reckless], conditions: ['Reckless Attack'] })
    expect(targetFeatureAdvSources(c)).toHaveLength(1)
  })

  it('no sources when the feature is not active', () => {
    const c = kekha({ features: [reckless], conditions: [] })
    expect(attackerFeatureAdvSources(c)).toEqual([])
    expect(targetFeatureAdvSources(c)).toEqual([])
  })

  it('Rage (no advantage effects) produces no advantage sources', () => {
    const c = kekha({ conditions: ['Rage'] })
    expect(attackerFeatureAdvSources(c)).toEqual([])
    expect(targetFeatureAdvSources(c)).toEqual([])
  })
})

describe('activeMeleeBonusDamage', () => {
  it('sums the bonus damage from active toggleable features', () => {
    expect(activeMeleeBonusDamage([rage], new Set(['Rage']))).toBe(2)
  })
  it('is 0 when nothing is active', () => {
    expect(activeMeleeBonusDamage([rage], new Set())).toBe(0)
  })
})
