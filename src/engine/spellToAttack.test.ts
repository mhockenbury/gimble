import { describe, it, expect } from 'vitest'
import { attackSpellToAttack } from './spellToAttack'
import type { AttackSpell } from '../domain/types'

const firebolt: AttackSpell = {
  kind: 'attack',
  name: 'Fire Bolt',
  level: 0,
  concentration: false,
  toHit: 4,
  ranged: true,
  range: 120,
  damageDice: '1d10',
  damageType: 'fire',
  desc: 'Ranged spell attack.',
}

describe('attackSpellToAttack', () => {
  it('maps a ranged attack-spell to an Attack the engine can adjudicate', () => {
    const a = attackSpellToAttack(firebolt)
    expect(a.name).toBe('Fire Bolt')
    expect(a.toHit).toBe(4)
    expect(a.dice).toBe('1d10')
    expect(a.damageType).toBe('fire')
    expect(a.canRanged).toBe(true)
    expect(a.canMelee).toBe(false)
    expect(a.range).toBe(120)
  })

  it('has no flat damage bonus (spells add none by default)', () => {
    expect(attackSpellToAttack(firebolt).damageBonus).toBe(0)
  })

  it('maps a touch spell (ranged:false) to a melee attack', () => {
    const shockingGrasp: AttackSpell = { ...firebolt, name: 'Shocking Grasp', ranged: false, range: 0 }
    const a = attackSpellToAttack(shockingGrasp)
    expect(a.canMelee).toBe(true)
    expect(a.canRanged).toBe(false)
    expect(a.reach).toBe(5)
  })
})
