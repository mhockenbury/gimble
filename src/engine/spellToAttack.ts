/**
 * Converts an attack-roll spell into an Attack so the existing attack adjudicator
 * handles it unchanged — "a spell attack IS an attack" (roadmap §4). Save-spells do
 * NOT use this; they route to the save panel instead.
 */
import type { Attack, AttackSpell } from '../domain/types'

export function attackSpellToAttack(spell: AttackSpell): Attack {
  return {
    name: spell.name,
    toHit: spell.toHit,
    dice: spell.damageDice,
    damageBonus: 0, // spells don't add an ability modifier to damage by default
    damageType: spell.damageType,
    // A touch spell (ranged:false) is delivered in melee; otherwise it's ranged.
    reach: spell.ranged ? null : 5,
    range: spell.ranged ? (spell.range ?? 120) : null,
    canMelee: !spell.ranged,
    canRanged: spell.ranged,
    desc: spell.desc ?? '',
  }
}
