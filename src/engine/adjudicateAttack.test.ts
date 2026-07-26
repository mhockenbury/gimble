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
  canMelee: true,
  canRanged: false,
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
    const r = adjudicateAttack(mk(), mkAttack(), mk({ conditions: ['prone'] }), { within5ft: false })
    expect(r.advState).toBe('disadvantage')
    expect(r.assumedInRange).toBeFalsy()
  })

  it('no geometry prompt when no condition needs it', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ conditions: ['restrained'] }))
    expect(r.needsGeometry).toBeFalsy()
  })
})

describe('adjudicateAttack — ranged in melee (2024 RAW)', () => {
  const ranged = () => mkAttack({ name: 'Shortbow', reach: null, range: 80, canMelee: false, canRanged: true })

  it('a ranged attack with an enemy within 5 ft of the attacker => disadvantage', () => {
    const r = adjudicateAttack(mk(), ranged(), mk(), { attackMode: 'ranged', enemyWithin5ft: true })
    expect(r.advState).toBe('disadvantage')
    expect(r.advSources.some((s) => /within 5 ft/i.test(s.reason))).toBe(true)
  })

  it('a ranged attack with NO adjacent enemy => normal', () => {
    const r = adjudicateAttack(mk(), ranged(), mk(), { attackMode: 'ranged', enemyWithin5ft: false })
    expect(r.advState).toBe('normal')
  })

  it('does NOT apply to a MELEE attack even if an enemy is adjacent', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk(), { attackMode: 'melee', enemyWithin5ft: true })
    expect(r.advState).toBe('normal')
  })

  it('flags the ranged-in-melee geometry prompt for a ranged attack', () => {
    const r = adjudicateAttack(mk(), ranged(), mk(), { attackMode: 'ranged' })
    expect(r.needsRangedMeleeCheck).toBe(true)
  })
})

describe('adjudicateAttack — cover', () => {
  it('half cover adds +2 to the AC to beat', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ ac: 15 }), { cover: 'half' })
    expect(r.beat).toEqual({ label: 'AC 17', value: 17 })
  })

  it('three-quarters cover adds +5', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ ac: 15 }), { cover: 'three-quarters' })
    expect(r.beat?.value).toBe(20)
  })

  it('total cover means the target cannot be targeted (warning, no roll)', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ ac: 15 }), { cover: 'total' })
    expect(r.beat).toBeNull()
    expect(r.warnings.join(' ')).toMatch(/total cover|can'?t be targeted/i)
  })

  it('no cover leaves AC unchanged', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ ac: 15 }), { cover: 'none' })
    expect(r.beat?.value).toBe(15)
  })

  it('notes the cover bonus in the coach layer for a coaching combatant', () => {
    const r = adjudicateAttack(mk({ coaching: true }), mkAttack(), mk({ ac: 15 }), { cover: 'half' })
    expect(r.coach.join(' ')).toMatch(/cover/i)
  })
})

describe('adjudicateAttack — auto-crit', () => {
  it('flags auto-crit vs an Unconscious target in melee', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk({ conditions: ['unconscious'] }), { within5ft: true })
    expect(r.onHit?.autoCritIfInRange).toBe(true)
    expect(r.needsGeometry).toBe(true)
  })

  it('does NOT flag auto-crit for a RANGED attack vs Unconscious (melee-only rule)', () => {
    const ranged = mkAttack({ name: 'Shortbow', reach: null, range: 80, canMelee: false, canRanged: true })
    const r = adjudicateAttack(mk(), ranged, mk({ conditions: ['unconscious'] }), {
      attackMode: 'ranged',
      within5ft: false,
    })
    expect(r.onHit?.autoCritIfInRange).toBeFalsy()
    // RAW: at range, Unconscious's advantage and its granted Prone's disadvantage cancel.
    expect(r.advState).toBe('normal')
  })

  it('a VERSATILE weapon (reach + range) used in melee CAN auto-crit vs Unconscious', () => {
    // Javelin-like: both reach and range. Bug the review caught — must not be
    // misclassified as ranged-only.
    const javelin = mkAttack({ name: 'Javelin', reach: 5, range: 30, canMelee: true, canRanged: true })
    const r = adjudicateAttack(mk(), javelin, mk({ conditions: ['unconscious'] }), {
      attackMode: 'melee',
      within5ft: true,
    })
    expect(r.onHit?.autoCritIfInRange).toBe(true)
  })

  it('the SAME versatile weapon thrown (ranged mode) does NOT auto-crit', () => {
    const javelin = mkAttack({ name: 'Javelin', reach: 5, range: 30, canMelee: true, canRanged: true })
    const r = adjudicateAttack(mk(), javelin, mk({ conditions: ['unconscious'] }), {
      attackMode: 'ranged',
      within5ft: false,
    })
    expect(r.onHit?.autoCritIfInRange).toBeFalsy()
  })

  it('a REACH melee weapon at 10 ft (within5ft=false) does NOT auto-crit vs Unconscious', () => {
    // RAW: auto-crit needs the attacker within 5 ft. A glaive/pike hit from 10 ft
    // is an advantaged hit, not a crit — even though it's a melee attack.
    const glaive = mkAttack({ name: 'Glaive', reach: 10, range: null, canMelee: true, canRanged: false })
    const r = adjudicateAttack(mk(), glaive, mk({ conditions: ['unconscious'] }), {
      attackMode: 'melee',
      within5ft: false,
    })
    expect(r.onHit?.autoCritIfInRange).toBeFalsy()
    // At 10 ft, Unconscious's advantage and its granted Prone's ranged disadvantage
    // cancel → normal. The point of THIS test is the crit, which is correctly absent.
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

describe('adjudicateAttack — toggleable features (Reckless Attack)', () => {
  const reckless = {
    name: 'Reckless Attack',
    reminder: '...',
    toggleable: true,
    whileActive: { advantageOnAttacks: true, advantageAgainst: true },
  }

  it("an attacker using Reckless Attack has advantage on their own attack", () => {
    const actor = mk({ features: [reckless], conditions: ['Reckless Attack'] })
    const r = adjudicateAttack(actor, mkAttack(), mk())
    expect(r.advState).toBe('advantage')
    expect(r.advSources.some((s) => /reckless/i.test(s.reason))).toBe(true)
  })

  it('attacking a target who used Reckless Attack gives advantage', () => {
    const target = mk({ features: [reckless], conditions: ['Reckless Attack'] })
    const r = adjudicateAttack(mk(), mkAttack(), target)
    expect(r.advState).toBe('advantage')
    expect(r.advSources.some((s) => /target is using reckless/i.test(s.reason))).toBe(true)
  })

  it('no effect when Reckless Attack is off', () => {
    const actor = mk({ features: [reckless], conditions: [] })
    expect(adjudicateAttack(actor, mkAttack(), mk()).advState).toBe('normal')
  })
})

describe('adjudicateAttack — Sneak Attack coach hint', () => {
  const sneaky = { name: 'Sneak Attack', reminder: '...', sneakAttackDice: '1d6' }

  it('with advantage → "Sneak Attack applies"', () => {
    const actor = mk({ coaching: true, features: [sneaky] })
    const finesse = mkAttack({ canMelee: true, canRanged: true }) // dagger-like
    const r = adjudicateAttack(actor, finesse, mk({ conditions: ['restrained'] }))
    expect(r.advState).toBe('advantage')
    expect(r.coach.join(' ')).toMatch(/sneak attack applies/i)
    expect(r.coach.join(' ')).toMatch(/1d6/)
  })

  it('without advantage → "may apply if an ally is within 5 ft"', () => {
    const actor = mk({ coaching: true, features: [sneaky] })
    const finesse = mkAttack({ canMelee: true, canRanged: true })
    const r = adjudicateAttack(actor, finesse, mk())
    expect(r.coach.join(' ')).toMatch(/may apply if an ally/i)
  })

  it('no sneak hint for a non-finesse melee-only weapon', () => {
    const actor = mk({ coaching: true, features: [sneaky] })
    const heavy = mkAttack({ canMelee: true, canRanged: false }) // e.g. greatsword
    const r = adjudicateAttack(actor, heavy, mk())
    expect(r.coach.join(' ')).not.toMatch(/sneak attack/i)
  })
})

describe('adjudicateAttack — DM manual adv/dis override', () => {
  it('forceAdvantage injects a "DM ruling" adv source → advantage', () => {
    const r = adjudicateAttack(mk({ coaching: true }), mkAttack(), mk(), { forceAdvantage: true })
    expect(r.advState).toBe('advantage')
    expect(r.advSources.some((s) => s.dir === 'adv' && /DM ruling/.test(s.reason))).toBe(true)
  })

  it('forceDisadvantage → disadvantage', () => {
    const r = adjudicateAttack(mk(), mkAttack(), mk(), { forceDisadvantage: true })
    expect(r.advState).toBe('disadvantage')
  })

  it('a forced advantage cancels an existing disadvantage (net normal)', () => {
    // target Prone at range gives the attacker disadvantage; a DM adv cancels it.
    const proneTarget = mk({ conditions: ['prone'] })
    const ranged = mkAttack({ canMelee: false, canRanged: true })
    const r = adjudicateAttack(mk(), ranged, proneTarget, { forceAdvantage: true })
    expect(r.advState).toBe('normal')
  })
})
