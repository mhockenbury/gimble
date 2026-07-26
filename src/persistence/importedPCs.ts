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
 *   12 — Val Sickle (from Roll20 inventory equipment)
 *   13 — Full equipment audit vs. Combat Reference + Inventory pages: Ervid now 2×
 *        Dagger + Oil (dropped fabricated Shortsword/Shortbow); Val +Quarterstaff,
 *        +Chromatic Orb, +Oil; Rondez Cure Wounds→Healing Word, +Guiding Bolt, +Magic
 *        Absorption; Kekha +Spear, +Shortbow, +Oil, +Storm's Thunder.
 */
import type { PartyMember } from '../domain/prep'
import type { Ability } from '../domain/types'

export const IMPORT_VERSION = 13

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
    // Verified from the Combat Reference (Attacks) + Inventory pages. Ervid carries two
    // Daggers (Nick mastery) — his only weapons — plus an Oil flask and Unarmed Strike.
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
      desc: 'Finesse, light, thrown 20/60. Mastery: Nick. (Carries two.)',
    },
    {
      name: 'Dagger (Off-Hand)',
      toHit: 5, // prof +2 + DEX +3 (finesse)
      dice: '1d4',
      damageBonus: 0, // bonus-action light-weapon attack adds no ability mod to damage
      damageType: 'piercing',
      reach: 5,
      range: 20,
      canMelee: true,
      canRanged: true,
      desc: 'Bonus-action off-hand attack (no ability mod to damage). Mastery: Nick.',
    },
    {
      name: 'Oil (Creature or Object)',
      toHit: null, // a DEX save (DC 13), not an attack roll
      dice: null,
      damageBonus: 5, // 5 fire on a failed save (if later ignited)
      damageType: 'fire',
      reach: null,
      range: 20,
      canMelee: false,
      canRanged: true,
      desc: 'Thrown 20 ft: target makes a DEX save (DC 13) or is covered in oil; takes 5 fire if ignited before it dries.',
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
    { name: 'Weapon Mastery (Nick)', reminder: 'Dagger has the Nick mastery: make the extra Light-weapon attack as part of your Attack action (not a Bonus Action) once per turn.' },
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
    {
      name: 'Sickle',
      toHit: 4, // prof +2 + STR +2 (simple weapon, not finesse → uses STR)
      dice: '1d4',
      damageBonus: 2, // STR mod
      damageType: 'slashing',
      reach: 5,
      range: null,
      canMelee: true,
      canRanged: false,
      desc: 'Simple melee weapon, light. Mastery: Nick. From inventory (Roll20 equipment).',
    },
    {
      name: 'Quarterstaff',
      toHit: 4, // prof +2 + STR +2 (simple; Shillelagh can make it WIS instead)
      dice: '1d6', // 1d8 when wielded two-handed (versatile)
      damageBonus: 2, // STR mod
      damageType: 'bludgeoning',
      reach: 5,
      range: null,
      canMelee: true,
      canRanged: false,
      desc: 'Versatile (1d6/1d8). Mastery: Topple. Druidic focus. From inventory.',
    },
    {
      name: 'Oil (Creature or Object)',
      toHit: null, // DEX save DC 9, not an attack roll
      dice: null,
      damageBonus: 5, // 5 fire if ignited
      damageType: 'fire',
      reach: null,
      range: 20,
      canMelee: false,
      canRanged: true,
      desc: 'Thrown 20 ft: target makes a DEX save (DC 9) or is covered in oil; 5 fire if ignited before it dries.',
    },
  ],
  spells: [
    // Attack-roll cantrips (route to the attack path).
    { kind: 'attack', name: 'Fire Bolt', level: 0, concentration: false, toHit: 3, ranged: true, range: 120, damageDice: '1d10', damageType: 'fire', desc: 'Ranged spell attack.' },
    { kind: 'attack', name: 'Poison Spray', level: 0, concentration: false, toHit: 4, ranged: true, range: 30, damageDice: '1d12', damageType: 'poison', desc: 'Ranged spell attack (2024: now an attack roll).' },
    { kind: 'attack', name: 'Produce Flame', level: 0, concentration: false, toHit: 4, ranged: true, range: 30, damageDice: '1d8', damageType: 'fire', desc: 'Ranged spell attack.' },
    { kind: 'attack', name: 'Chromatic Orb', level: 1, concentration: false, toHit: 3, ranged: true, range: 90, damageDice: '3d8', damageType: 'acid/cold/fire/lightning/poison/thunder', desc: 'Ranged spell attack; choose the damage type when you cast. On a hit, 3d8 of the chosen type (INT-based via Magic Initiate: Wizard).' },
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
    { kind: 'attack', name: 'Guiding Bolt', level: 1, concentration: false, toHit: 4, ranged: true, range: 120, damageDice: '4d6', damageType: 'radiant', desc: 'Ranged spell attack; on a hit, 4d6 radiant and the next attack against the target has Advantage.' },
    // Healing Word (NOT Cure Wounds) is on Rondez's sheet — a bonus-action 60-ft heal.
    { kind: 'heal', name: 'Healing Word', level: 1, concentration: false, range: 60, damageDice: null, damageType: null, healDice: '2d4', healBonus: 2, desc: 'Bonus action, 60 ft: restore 2d4 + spellcasting modifier HP.' },
  ],
  features: [
    {
      name: 'Channel Divinity: Turn Undead',
      reminder: 'Each Undead within 30 ft that can see/hear you makes a WIS save vs DC 12 or is Frightened and must move away for 1 minute (ends if it takes damage).',
      action: { saveAbility: 'wis', dc: 12, area: '30 ft (Undead only)', onFailCondition: 'frightened' },
    },
    { name: 'Divine Order: Protector', reminder: 'Proficiency with Martial weapons and Heavy armor.' },
    { name: 'Magic Absorption', reminder: 'Free action, once per turn: when you take damage from a spell or magical effect, reduce the total damage taken by 1d4 (not while Incapacitated).' },
    { name: 'Spellfire Flame', reminder: 'Bonus action: cast the Sacred Flame cantrip as a Bonus Action (2 uses).' },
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
    {
      name: 'Spear',
      toHit: 5, // prof +2 + STR +3
      dice: '1d6', // 1d8 two-handed (versatile)
      damageBonus: 3,
      damageType: 'piercing',
      reach: 5,
      range: 20, // thrown 20/60
      canMelee: true,
      canRanged: true,
      desc: 'Versatile (1d6/1d8), thrown 20/60. Mastery: Sap. From inventory.',
    },
    {
      name: 'Shortbow',
      toHit: 3, // prof +2 + DEX +1
      dice: '1d6',
      damageBonus: 1, // DEX mod
      damageType: 'piercing',
      reach: null,
      range: 80, // 80/320
      canMelee: false,
      canRanged: true,
      desc: 'Ranged 80/320, two-handed, ammunition. Mastery: Vex. From inventory.',
    },
    {
      name: 'Oil (Creature or Object)',
      toHit: null, // DEX save DC 11
      dice: null,
      damageBonus: 5,
      damageType: 'fire',
      reach: null,
      range: 20,
      canMelee: false,
      canRanged: true,
      desc: 'Thrown 20 ft: target makes a DEX save (DC 11) or is covered in oil; 5 fire if ignited before it dries.',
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
    { name: "Storm's Thunder", reminder: 'Reaction: when you take damage from a creature within 60 ft, deal 1d8 thunder damage to that creature.' },
  ],
}

/** All transcribed PCs, ready to seed into the persistent store. */
export const IMPORTED_PCS: PartyMember[] = [ERVID_HAINE, VAL, RONDEZ, KEKHA]
