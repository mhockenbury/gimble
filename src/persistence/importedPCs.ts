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
 *   3 — Val's cantrips moved to structured spells + spellSaveDC
 *   4 — added Rondez (Cleric) + Kekha (Barbarian)
 *   5 — added Kekha's features (Rage toggle, Reckless Attack, Savage Attacker)
 *   6 — added Rondez's Cure Wounds (heal spell)
 *   7 — Reckless Attack made a toggleable advantage feature
 *   8 — Val Breath Weapon (feature-action) + Darkvision/poison-resist reminders
 *   9 — Val poison resistance applied mechanically (damageResistances)
 *   10 — Ervid Sneak Attack + Weapon Mastery; Rondez Channel Divinity (Turn Undead)
 *   11 — Kekha Reckless Attack auto-expires at start of next turn
 */
import type { PartyMember } from '../domain/prep'
import type { Ability } from '../domain/types'

export const IMPORT_VERSION = 11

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
  features: [
    {
      name: 'Sneak Attack',
      reminder: 'Once per turn, +1d6 damage on a hit with a Finesse or Ranged weapon if you have Advantage OR an ally is within 5 ft of the target (and you lack Disadvantage).',
      sneakAttackDice: '1d6',
    },
    { name: 'Weapon Mastery (Vex)', reminder: 'On a hit with a Vex weapon (Shortsword/Shortbow/Dagger), you have Advantage on your next attack against that target this turn.' },
    { name: 'Expertise', reminder: 'Double proficiency on Sleight of Hand and Stealth.' },
  ],
}

/** Val — Dragonborn Druid 1. Verified from PDF page 1. A caster: spell attacks use
 *  WIS +4 (prof +2 + WIS +2); Fire Bolt from Magic Initiate/Wizard uses INT +3.
 *  Spell save DC = 8 + prof +2 + WIS +2 = 12. */
export const VAL: PartyMember = {
  id: 'roll20-val',
  name: 'Val',
  ac: 9,
  saves: saves({ str: 2, dex: -1, con: 2, int: 3, wis: 4, cha: 0 }),
  passivePerception: 14,
  initiativeBonus: -1, // DEX -1
  hpMax: 10,
  coaching: true,
  spellSaveDC: 12,
  attacks: [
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
  spells: [
    // Attack-roll cantrips (route to the attack path).
    { kind: 'attack', name: 'Fire Bolt', level: 0, concentration: false, toHit: 3, ranged: true, range: 120, damageDice: '1d10', damageType: 'fire', desc: 'Ranged spell attack.' },
    { kind: 'attack', name: 'Poison Spray', level: 0, concentration: false, toHit: 4, ranged: true, range: 30, damageDice: '1d12', damageType: 'poison', desc: 'Ranged spell attack (2024: now an attack roll).' },
    { kind: 'attack', name: 'Produce Flame', level: 0, concentration: false, toHit: 4, ranged: true, range: 30, damageDice: '1d8', damageType: 'fire', desc: 'Ranged spell attack.' },
    // Save cantrip/spell (routes to the save panel, pre-filled).
    { kind: 'save', name: 'Thunderwave', level: 1, concentration: false, saveAbility: 'con', range: 0, area: '15 ft cube', damageDice: '2d8', damageType: 'thunder', desc: 'Each creature in a 15-ft cube makes a CON save; 2d8 thunder on a failure (half on success), pushed 10 ft.' },
    { kind: 'save', name: 'Entangle', level: 1, concentration: true, saveAbility: 'str', range: 90, area: '20 ft square', damageDice: null, damageType: null, onFailCondition: 'restrained', desc: 'Creatures in a 20-ft square make a STR save or be Restrained by grasping weeds.' },
  ],
  features: [
    {
      name: 'Breath Weapon (Poison)',
      reminder: 'Replace one attack: each creature in a 15-ft line makes a DEX save vs DC 12 or takes 1d10 poison (half on success). Black Draconic ancestry.',
      action: { saveAbility: 'dex', dc: 12, area: '15 ft line', damageDice: '1d10', damageType: 'poison' },
    },
    { name: 'Darkvision', reminder: 'You can see in dim light within 60 ft as if bright, and in darkness as dim (60 ft).' },
    { name: 'Damage Resistance (Poison)', reminder: 'Resistance to poison (Draconic ancestry) — halve poison damage taken, round down. gimble applies this automatically.' },
  ],
  damageResistances: ['poison'],
}

/** Rondez the Green Mage — Human Cleric 1 (Nature Domain). Verified from PDF page 1.
 *  WIS caster: Thorn Whip (attack, +4), Sacred Flame (DEX save DC 12). DC = 8+2+2 = 12. */
export const RONDEZ: PartyMember = {
  id: 'roll20-rondez',
  name: 'Rondez the Green Mage',
  ac: 9,
  saves: saves({ str: 2, dex: -1, con: 1, int: 0, wis: 4, cha: 2 }),
  passivePerception: 12,
  initiativeBonus: -1,
  hpMax: 9,
  coaching: true,
  spellSaveDC: 12,
  attacks: [],
  spells: [
    { kind: 'attack', name: 'Thorn Whip', level: 0, concentration: false, toHit: 4, ranged: true, range: 30, damageDice: '1d6', damageType: 'piercing', desc: 'Ranged spell attack (30 ft); pulls a Large-or-smaller target 10 ft closer.' },
    { kind: 'save', name: 'Sacred Flame', level: 0, concentration: false, saveAbility: 'dex', range: 60, damageDice: '1d8', damageType: 'radiant', desc: 'Target makes a DEX save (ignores cover) or takes 1d8 radiant.' },
    { kind: 'heal', name: 'Cure Wounds', level: 1, concentration: false, range: 5, damageDice: null, damageType: null, healDice: '2d8', healBonus: 2, desc: 'Touch: restore 2d8 + spellcasting modifier HP (2024: L1 heals 2d8).' },
  ],
  features: [
    {
      name: 'Channel Divinity: Turn Undead',
      reminder: 'Each Undead within 30 ft that can see/hear you makes a WIS save vs DC 12 or is Frightened and must move away for 1 minute (ends if it takes damage).',
      action: { saveAbility: 'wis', dc: 12, area: '30 ft (Undead only)', onFailCondition: 'frightened' },
    },
    { name: 'Divine Order: Protector', reminder: 'Proficiency with Martial weapons and Heavy armor.' },
  ],
}

/** Kekha Stormleaper Kalukigane — Goliath Barbarian 1 (Berserker). Verified from PDF.
 *  Pure martial (no spells); STR attacks at +5. Off-hand handaxe adds no mod to damage. */
export const KEKHA: PartyMember = {
  id: 'roll20-kekha',
  name: 'Kekha Stormleaper',
  ac: 14,
  saves: saves({ str: 5, dex: 1, con: 5, int: -1, wis: 1, cha: 0 }),
  passivePerception: 13,
  initiativeBonus: 1,
  hpMax: 15,
  coaching: true,
  attacks: [
    {
      name: 'Greataxe',
      toHit: 5,
      dice: '1d12',
      damageBonus: 3,
      damageType: 'slashing',
      reach: 5,
      range: null,
      canMelee: true,
      canRanged: false,
      desc: 'Heavy melee weapon (STR). Mastery: Cleave.',
    },
    {
      name: 'Handaxe',
      toHit: 5,
      dice: '1d6',
      damageBonus: 3,
      damageType: 'slashing',
      reach: 5,
      range: 20, // light + thrown 20/60
      canMelee: true,
      canRanged: true,
      desc: 'Light, thrown 20/60. Mastery: Vex.',
    },
    {
      name: 'Handaxe (Off-Hand)',
      toHit: 5,
      dice: '1d6',
      damageBonus: 0, // bonus-action light-weapon attack adds no ability mod to damage
      damageType: 'slashing',
      reach: 5,
      range: null,
      canMelee: true,
      canRanged: false,
      desc: 'Bonus-action off-hand attack (no ability mod to damage).',
    },
  ],
  features: [
    {
      name: 'Rage',
      reminder: 'While Raging: add +2 damage to STR melee attacks; resistance to bludgeoning, piercing, and slashing.',
      toggleable: true,
      whileActive: { resistances: ['bludgeoning', 'piercing', 'slashing'], meleeBonusDamage: 2 },
    },
    {
      name: 'Reckless Attack',
      reminder: 'While on: Advantage on your STR melee attacks — but attacks against you have Advantage until your next turn.',
      toggleable: true,
      expiresStartOfNextTurn: true, // clears automatically at the start of your next turn (RAW)
      whileActive: { advantageOnAttacks: true, advantageAgainst: true },
    },
    { name: 'Savage Attacker (feat)', reminder: 'Once per turn, reroll your weapon damage dice and use either total.' },
  ],
}

/** All transcribed PCs, ready to seed into the persistent store. */
export const IMPORTED_PCS: PartyMember[] = [ERVID_HAINE, VAL, RONDEZ, KEKHA]
