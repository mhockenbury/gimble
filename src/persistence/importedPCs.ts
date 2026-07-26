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
 *
 * IMPORT_VERSION: bump this whenever a bundled PC's stats change so already-seeded
 * records get refreshed in users' IndexedDB (see useParty). History:
 *   1 — initial (Ervid, Val)
 *   2 — added hpMax to PCs
 */
import type { PartyMember } from '../domain/prep'
import type { Ability } from '../domain/types'

export const IMPORT_VERSION = 2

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
  hpMax: 9,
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

/** Val — Dragonborn Druid 1. Verified from PDF page 1. A caster: attacks are cantrips
 *  (Fire Bolt from Magic Initiate/Wizard uses INT +3; WIS cantrips use +4). */
export const VAL: PartyMember = {
  id: 'roll20-val',
  name: 'Val',
  ac: 9,
  saves: saves({ str: 2, dex: -1, con: 2, int: 3, wis: 4, cha: 0 }),
  passivePerception: 14,
  initiativeBonus: -1, // DEX -1
  hpMax: 10,
  coaching: true,
  attacks: [
    {
      name: 'Fire Bolt',
      toHit: 3, // Magic Initiate (Wizard): INT +1 + prof +2
      dice: '1d10',
      damageBonus: 0,
      damageType: 'fire',
      reach: null,
      range: 120,
      canMelee: false,
      canRanged: true,
      desc: 'Cantrip, ranged spell attack (120 ft).',
    },
    {
      name: 'Poison Spray',
      toHit: 4, // WIS +2 + prof +2
      dice: '1d12',
      damageBonus: 0,
      damageType: 'poison',
      reach: null,
      range: 30,
      canMelee: false,
      canRanged: true,
      desc: 'Cantrip, ranged spell attack (30 ft).',
    },
    {
      name: 'Produce Flame',
      toHit: 4, // WIS +2 + prof +2
      dice: '1d8',
      damageBonus: 0,
      damageType: 'fire',
      reach: null,
      range: 30,
      canMelee: false,
      canRanged: true,
      desc: 'Cantrip, ranged spell attack (30 ft).',
    },
    {
      name: 'Shillelagh',
      toHit: 4, // WIS +2 + prof +2 (cantrip makes the club a WIS melee attack)
      dice: '1d8',
      damageBonus: 2, // WIS mod
      damageType: 'bludgeoning',
      reach: 5,
      range: null,
      canMelee: true,
      canRanged: false,
      desc: 'Cantrip: club/quarterstaff melee attack using WIS; 1d8 + WIS.',
    },
  ],
}

/** All transcribed PCs, ready to seed into the persistent store. */
export const IMPORTED_PCS: PartyMember[] = [ERVID_HAINE, VAL]
