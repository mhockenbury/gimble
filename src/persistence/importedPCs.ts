/**
 * Hand-verified PCs transcribed from Roll20 character-sheet PDF exports.
 *
 * The Roll20 "advanced sheet" PDF has a clean visual layout but a scrambled text
 * layer, so these were transcribed by reading the page images — safest for a rules
 * tool where a mis-read save would produce a wrong ruling. To-hit values are computed
 * as proficiency + the relevant ability modifier for proficient weapons (finesse ⇒
 * max(STR,DEX)); damage bonus is that same modifier.
 *
 * Add a kid's character by appending a PartyMember here (or, later, via a UI import).
 */
import type { PartyMember } from '../domain/prep'
import type { Ability } from '../domain/types'

const saves = (o: Partial<Record<Ability, number>>): Record<Ability, number> => ({
  str: 0,
  dex: 0,
  con: 0,
  int: 0,
  wis: 0,
  cha: 0,
  ...o,
})

/** Ervid Haine — Human Rogue 1. Verified from PDF page 1 + combat/inventory pages. */
export const ERVID_HAINE: PartyMember = {
  id: 'roll20-ervid-haine',
  name: 'Ervid Haine',
  ac: 14,
  saves: saves({ str: 0, dex: 5, con: 1, int: 3, wis: -1, cha: 2 }),
  passivePerception: 11,
  initiativeBonus: 5, // sheet shows +5 (DEX +3, +2 prof via Alert feat)
  coaching: true,
  attacks: [
    {
      name: 'Shortsword',
      toHit: 5, // prof +2 + DEX +3 (finesse)
      dice: '1d6',
      damageBonus: 3,
      damageType: 'piercing',
      reach: 5,
      range: null,
      canMelee: true,
      canRanged: false,
      desc: 'Melee, finesse. Mastery: Vex.',
    },
    {
      name: 'Shortbow',
      toHit: 5, // prof +2 + DEX +3
      dice: '1d6',
      damageBonus: 3,
      damageType: 'piercing',
      reach: null,
      range: 80,
      canMelee: false,
      canRanged: true,
      desc: 'Ranged 80/320, two-handed. Mastery: Vex.',
    },
    {
      name: 'Dagger',
      toHit: 5, // prof +2 + DEX +3 (finesse)
      dice: '1d4',
      damageBonus: 3,
      damageType: 'piercing',
      reach: 5,
      range: 20, // finesse + thrown 20/60 → usable either way
      canMelee: true,
      canRanged: true,
      desc: 'Finesse, light, thrown 20/60. Mastery: Nick.',
    },
    {
      name: 'Unarmed Strike',
      toHit: 2, // prof +2 + STR +0
      dice: null,
      damageBonus: 1, // 1 + STR mod
      damageType: 'bludgeoning',
      reach: 5,
      range: null,
      canMelee: true,
      canRanged: false,
      desc: 'On a hit: 1 + STR modifier bludgeoning.',
    },
  ],
}

/** All transcribed PCs, ready to seed into the persistent store. */
export const IMPORTED_PCS: PartyMember[] = [ERVID_HAINE]
