import { describe, it, expect } from 'vitest'
import { adjudicateAttack } from './adjudicateAttack'
import type { Attack, Combatant } from '../domain/types'

const mkAttack = (over: Partial<Attack> = {}): Attack => ({
  name: 'Shortsword',
  toHit: 7,
  dice: '1d6',
  damageBonus: 4,
  damageType: 'piercing',
  reach: 5,
  range: null,
  isMelee: true,
  desc: 'Melee Attack Roll: +7. Hit: 1d6 + 4 piercing.',
  ...over,
})

const mk = (over: Partial<Combatant> = {}): Combatant => ({
  id: 'c',
  name: 'Someone',
  ac: 15,
  hpCurrent: 20,
  hpMax: 20,
  saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  passivePerception: 10,
  conditions: [],
  damageResistances: [],
  damageImmunities: [],
  damageVulnerabilities: [],
  attacks: [],
  isPC: false,
  coaching: false,
  ...over,
})

describe('adjudicateAttack — composition', () => {
  it('produces the roll headline and beat=target AC', () => {
    const r = adjudicateAttack(mk({ name: 'Sela', isPC: true }), mkAttack(), mk({ name: 'Goblin', ac: 13 }))
    expect(r.headline).toContain('1d20 + 7')
    expect(r.beat).toEqual({ label: 'AC 13', value: 13 })
    expect(r.onHit?.damage).toBe('1d6 + 4 piercing')
  })

  it('gates on action economy: an Incapacitated actor cannot act', () => {
    const r = adjudicateAttack(mk({ name: 'Sela', conditions: ['stunned'] }), mkAttack(), mk())
    expect(r.warnings.join(' ')).toMatch(/cannot|can't|incapacitat/i)
    expect(r.beat).toBeNull() // no roll to make
  })

  it('applies advantage from a Restrained target', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ conditions: ['restrained'] }))
    expect(r.advState).toBe('advantage')
    expect(r.advSources.some((s) => /restrained/i.test(s.reason))).toBe(true)
  })

  it('nets adv + dis to normal', () => {
    const r = adjudicateAttack(mk({ conditions: ['poisoned'] }), mkAttack(), mk({ conditions: ['restrained'] }))
    expect(r.advState).toBe('normal')
    expect(r.advSources).toHaveLength(2)
  })
})

describe('adjudicateAttack — geometry', () => {
  it('defaults to in-range with a caveat when geometry matters and is unanswered', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ conditions: ['prone'] }))
    expect(r.needsGeometry).toBe(true)
    expect(r.assumedInRange).toBe(true)
    expect(r.advState).toBe('advantage') // assumed within 5ft
  })

  it('honors an explicit "not adjacent" answer', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ conditions: ['prone'] }), false)
    expect(r.advState).toBe('disadvantage')
    expect(r.assumedInRange).toBeFalsy()
  })

  it('no geometry prompt when no condition needs it', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ conditions: ['restrained'] }))
    expect(r.needsGeometry).toBeFalsy()
  })
})

describe('adjudicateAttack — auto-crit', () => {
  it('flags auto-crit vs an Unconscious target in melee', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ conditions: ['unconscious'] }), true)
    expect(r.onHit?.autoCritIfInRange).toBe(true)
    expect(r.needsGeometry).toBe(true)
  })

  it('does NOT flag auto-crit for a RANGED attack vs Unconscious (melee-only rule)', () => {
    const ranged = mkAttack({ name: 'Shortbow', reach: null, range: 80, isMelee: false })
    const r = adjudicateAttack(mk(), ranged, mk({ conditions: ['unconscious'] }), false)
    expect(r.onHit?.autoCritIfInRange).toBeFalsy()
    // RAW: at range, Unconscious's advantage and its granted Prone's disadvantage cancel.
    expect(r.advState).toBe('normal')
  })
})

describe('adjudicateAttack — prose fallback', () => {
  it('surfaces the description verbatim when the attack is unstructured', () => {
    const prose = mkAttack({ toHit: null, dice: null, desc: 'The cat scratches for 1 slashing.' })
    const r = adjudicateAttack(mk(), prose, mk())
    expect(r.onHit?.proseRiders?.[0]).toMatch(/scratches/)
    expect(r.warnings.join(' ')).toMatch(/description|structured/i)
  })
})
