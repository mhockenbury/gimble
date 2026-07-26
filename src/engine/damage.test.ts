import { describe, it, expect } from 'vitest'
import { composeDamage } from './damage'
import type { Attack, Combatant } from '../domain/types'

const attack = (over: Partial<Attack> = {}): Attack => ({
  name: 'Shortsword',
  toHit: 5,
  dice: '1d6',
  damageBonus: 3,
  damageType: 'piercing',
  reach: 5,
  range: null,
  canMelee: true,
  canRanged: false,
  desc: 'Melee Attack Roll: +5. Hit: 1d6 + 3 piercing.',
  ...over,
})

const target = (over: Partial<Combatant> = {}): Combatant => ({
  id: 't',
  name: 'Goblin',
  ac: 15,
  hpCurrent: 7,
  hpMax: 7,
  saves: { str: 0, dex: 2, con: 0, int: 0, wis: 0, cha: 0 },
  passivePerception: 9,
  initiativeBonus: 0,
  conditions: [],
  damageResistances: [],
  damageImmunities: [],
  damageVulnerabilities: [],
  attacks: [],
  isPC: false,
  coaching: false,
  ...over,
})

describe('composeDamage', () => {
  it('formats structured damage as "dice + bonus type"', () => {
    expect(composeDamage(attack(), target()).damage).toBe('1d6 + 3 piercing')
  })

  it('omits a zero/absent bonus cleanly', () => {
    expect(composeDamage(attack({ damageBonus: 0 }), target()).damage).toBe('1d6 piercing')
    expect(composeDamage(attack({ damageBonus: null }), target()).damage).toBe('1d6 piercing')
  })

  it('handles flat damage (no dice) — e.g. Octopus 1 bludgeoning', () => {
    const flat = attack({ dice: null, damageBonus: 1, damageType: 'bludgeoning' })
    expect(composeDamage(flat, target()).damage).toBe('1 bludgeoning')
  })

  it('flags resistance to the damage type (case-insensitive)', () => {
    const r = composeDamage(attack({ damageType: 'Fire' }), target({ damageResistances: ['fire'] }))
    expect(r.modifiers).toHaveLength(1)
    expect(r.modifiers[0]).toMatchObject({ kind: 'resistance', type: 'fire' })
    expect(r.modifiers[0].instruction).toMatch(/halve/i)
  })

  it('flags immunity (deals 0)', () => {
    const r = composeDamage(attack({ damageType: 'poison' }), target({ damageImmunities: ['poison'] }))
    expect(r.modifiers[0]).toMatchObject({ kind: 'immunity' })
    expect(r.modifiers[0].instruction).toMatch(/0|immune/i)
  })

  it('flags vulnerability (double)', () => {
    const r = composeDamage(attack({ damageType: 'fire' }), target({ damageVulnerabilities: ['fire'] }))
    expect(r.modifiers[0]).toMatchObject({ kind: 'vulnerability' })
    expect(r.modifiers[0].instruction).toMatch(/double/i)
  })

  it('immunity takes precedence over resistance if both somehow listed', () => {
    const r = composeDamage(
      attack({ damageType: 'fire' }),
      target({ damageImmunities: ['fire'], damageResistances: ['fire'] }),
    )
    expect(r.modifiers).toHaveLength(1)
    expect(r.modifiers[0].kind).toBe('immunity')
  })

  it('no modifier when target has no matching res/imm/vuln', () => {
    expect(composeDamage(attack(), target()).modifiers).toEqual([])
  })
})
