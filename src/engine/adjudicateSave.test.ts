import { describe, it, expect } from 'vitest'
import { adjudicateSave } from './adjudicateSave'
import type { Combatant } from '../domain/types'

const mk = (over: Partial<Combatant> = {}): Combatant => ({
  id: 'c',
  name: 'Goblin',
  ac: 15,
  hpCurrent: 7,
  hpMax: 7,
  saves: { str: 0, dex: 2, con: 1, int: -1, wis: -1, cha: -1 },
  passivePerception: 9,
  initiativeBonus: 2,
  conditions: [],
  damageResistances: [],
  damageImmunities: [],
  damageVulnerabilities: [],
  attacks: [],
  isPC: false,
  coaching: false,
  ...over,
})

describe('adjudicateSave', () => {
  it('composes "d20 + save mod" vs the DC', () => {
    const r = adjudicateSave(mk(), 'dex', 15, 'Fireball')
    expect(r.headline).toBe('1d20 + 2')
    expect(r.beat).toEqual({ label: 'DC 15', value: 15 })
    expect(r.autoFail).toBe(false)
  })

  it('formats a negative save mod', () => {
    expect(adjudicateSave(mk(), 'wis', 12, 'Fear').headline).toBe('1d20 - 1')
  })

  it('auto-fails STR/DEX saves for a Paralyzed target', () => {
    const r = adjudicateSave(mk({ conditions: ['paralyzed'] }), 'dex', 15, 'Fireball')
    expect(r.autoFail).toBe(true)
    expect(r.headline).toMatch(/automatic fail/i)
    expect(r.autoFailReason).toMatch(/paralyzed/i)
  })

  it('does NOT auto-fail a CON save for a Paralyzed target (only STR/DEX)', () => {
    const r = adjudicateSave(mk({ conditions: ['paralyzed'] }), 'con', 15, 'Poison')
    expect(r.autoFail).toBe(false)
  })

  it('applies disadvantage on DEX saves for a Restrained target', () => {
    const r = adjudicateSave(mk({ conditions: ['restrained'] }), 'dex', 14, 'Trap')
    expect(r.advState).toBe('disadvantage')
    expect(r.advSources.some((s) => /restrained/i.test(s.reason))).toBe(true)
  })

  it('a Restrained target has no disadvantage on non-DEX saves', () => {
    expect(adjudicateSave(mk({ conditions: ['restrained'] }), 'wis', 14, 'Charm').advState).toBe('normal')
  })

  it('produces coach lines for a coaching target', () => {
    const r = adjudicateSave(mk({ coaching: true, conditions: ['restrained'] }), 'dex', 14, 'Web')
    expect(r.coach.length).toBeGreaterThan(0)
    expect(r.coach.join(' ')).toMatch(/disadvantage/i)
  })

  it('no coach lines when coaching is off', () => {
    expect(adjudicateSave(mk({ coaching: false }), 'dex', 14, 'Web').coach).toEqual([])
  })
})

describe('classifySave — did the target pass?', () => {
  it('total >= DC passes; below fails', async () => {
    const { classifySave } = await import('./adjudicateSave')
    expect(classifySave(15, { total: 15 }).outcome).toBe('pass')
    expect(classifySave(15, { total: 14 }).outcome).toBe('fail')
  })
})
