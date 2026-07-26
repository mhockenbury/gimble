/**
 * Gameplay integration tests — the behavioral safety net.
 *
 * These drive the WHOLE engine (adjudicateAttack over real SRD 2024 creature data
 * + the condition table) through realistic table situations. They read like actual
 * play and are the regression wall for gameplay correctness: if a rules change ever
 * breaks one of these scenarios, it breaks a real ruling at the table.
 *
 * Mirrors and extends the worked examples in docs/adjudicator.md §7.
 */
import { describe, it, expect } from 'vitest'
import { combatantFromSRD } from '../domain/creatures'
import type { Attack, Combatant } from '../domain/types'
import { adjudicateAttack } from './adjudicateAttack'

// A stand-in level-5 Rogue PC (players keep their sheets; gimble stores minimal stats).
function sela(conditions: string[] = []): Combatant {
  return {
    id: 'sela',
    name: 'Sela',
    ac: 15,
    hpCurrent: 28,
    hpMax: 36,
    saves: { str: 0, dex: 5, con: 1, int: 2, wis: 1, cha: 2 },
    passivePerception: 14,
    initiativeBonus: 0,
    conditions,
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    attacks: [],
    isPC: true,
    coaching: true,
  }
}

const shortsword: Attack = {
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
}

const shortbow: Attack = {
  name: 'Shortbow',
  toHit: 7,
  dice: '1d6',
  damageBonus: 4,
  damageType: 'piercing',
  reach: null,
  range: 80,
  canMelee: false,
  canRanged: true,
  desc: 'Ranged Attack Roll: +7. Hit: 1d6 + 4 piercing.',
}

describe('SCENARIO A: Sela stabs a Restrained Goblin in melee', () => {
  it('gives advantage (target Restrained) and beats the real goblin AC', () => {
    const goblin = combatantFromSRD('Goblin Boss', { name: 'Goblin', conditions: ['restrained'] })!
    const r = adjudicateAttack(sela(), shortsword, goblin)

    expect(r.advState).toBe('advantage')
    expect(r.advSources.some((s) => /restrained/i.test(s.reason))).toBe(true)
    expect(r.headline).toContain('1d20 + 7')
    expect(r.beat).toEqual({ label: `AC ${goblin.ac}`, value: goblin.ac })
    expect(r.onHit?.damage).toBe('1d6 + 4 piercing')
  })

  it('produces a coach explanation because Sela has coaching on', () => {
    const goblin = combatantFromSRD('Goblin Boss', { name: 'Goblin', conditions: ['restrained'] })!
    const r = adjudicateAttack(sela(), shortsword, goblin) // sela() has coaching: true
    expect(r.coach.length).toBeGreaterThan(0)
    expect(r.coach.join(' ')).toMatch(/advantage.*higher/i)
  })
})

describe('SCENARIO B: same, but Sela is Poisoned — advantage and disadvantage cancel', () => {
  it('nets to a normal roll and lists BOTH reasons for the coach layer', () => {
    const goblin = combatantFromSRD('Goblin Boss', { name: 'Goblin', conditions: ['restrained'] })!
    const r = adjudicateAttack(sela(['poisoned']), shortsword, goblin)

    expect(r.advState).toBe('normal')
    const reasons = r.advSources.map((s) => s.reason.toLowerCase()).join(' | ')
    expect(reasons).toMatch(/restrained/)
    expect(reasons).toMatch(/poisoned/)
    expect(r.advSources).toHaveLength(2)
  })
})

describe('SCENARIO C: an archer shoots a Prone target from across the room', () => {
  it('ranged attack vs Prone => disadvantage (harder to hit at range)', () => {
    const target = combatantFromSRD('Bandit', { conditions: ['prone'] })!
    const r = adjudicateAttack(sela(), shortbow, target, { attackMode: 'ranged', within5ft: false })
    expect(r.advState).toBe('disadvantage')
  })
})

describe('SCENARIO D: Sela finishes off an Unconscious enemy in melee', () => {
  it('advantage + auto-crit, and geometry prompt to confirm the 5 ft', () => {
    const target = combatantFromSRD('Bandit', { conditions: ['unconscious'] })!
    const r = adjudicateAttack(sela(), shortsword, target, { attackMode: 'melee', within5ft: true })
    expect(r.advState).toBe('advantage')
    expect(r.onHit?.autoCritIfInRange).toBe(true)
    expect(r.needsGeometry).toBe(true)
  })

  it('but the SAME unconscious enemy shot from range: NORMAL roll, NO auto-crit', () => {
    // RAW: Unconscious grants Prone; at range Prone's disadvantage cancels
    // Unconscious's advantage → normal. Auto-crit is melee-only regardless.
    const target = combatantFromSRD('Bandit', { conditions: ['unconscious'] })!
    const r = adjudicateAttack(sela(), shortbow, target, { attackMode: 'ranged', within5ft: false })
    expect(r.advState).toBe('normal')
    expect(r.onHit?.autoCritIfInRange).toBeFalsy()
  })
})

describe('SCENARIO E: a Stunned monster tries to attack', () => {
  it('cannot act — Stunned is incapacitating, so there is no roll', () => {
    const ogre = combatantFromSRD('Ogre', { conditions: ['stunned'] })!
    const greatclub = ogre.attacks[0]
    const r = adjudicateAttack(ogre, greatclub, sela())
    expect(r.beat).toBeNull()
    expect(r.warnings.join(' ')).toMatch(/cannot|stunned|incapacitat/i)
  })
})

describe('SCENARIO H: a Frightened attacker (relational) gets a caveat, not auto-disadvantage', () => {
  it('does not silently apply disadvantage; surfaces a confirm-at-table caveat', () => {
    const ogre = combatantFromSRD('Ogre', { conditions: ['frightened'] })!
    const greatclub = ogre.attacks[0]
    const r = adjudicateAttack(ogre, greatclub, sela())
    // Engine can't verify the fear source is in sight, so it must NOT decide the roll.
    expect(r.advState).toBe('normal')
    expect(r.caveats.join(' ')).toMatch(/see|sight|confirm/i)
  })
})

describe('SCENARIO F: default geometry — melee vs Prone with no answer yet', () => {
  it('assumes in-range (advantage) but flags the caveat + prompt', () => {
    const target = combatantFromSRD('Bandit', { conditions: ['prone'] })!
    const r = adjudicateAttack(sela(), shortsword, target /* within5ft undefined */)
    expect(r.advState).toBe('advantage')
    expect(r.assumedInRange).toBe(true)
    expect(r.needsGeometry).toBe(true)
  })
})

describe('SCENARIO G: full-HP structured monster with a prose rider still adjudicates cleanly', () => {
  it('Goblin Boss Scimitar composes base damage; rider stays in the description', () => {
    // The Boss Scimitar has "+1d4 if the attack had advantage" only in prose.
    const boss = combatantFromSRD('Goblin Boss')!
    const scimitar = boss.attacks.find((a) => a.name === 'Scimitar')!
    const r = adjudicateAttack(boss, scimitar, sela())
    expect(r.onHit?.damage).toBe('1d6 + 2 slashing')
    expect(r.beat).toEqual({ label: 'AC 15', value: 15 })
    // base ruling is clean; the +1d4 rider is not auto-applied (honest limitation)
    expect(r.onHit?.autoCritIfInRange).toBeFalsy()
  })
})
