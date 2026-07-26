/**
 * Core domain vocabulary for the gimble adjudicator.
 * Mirrors docs/adjudicator.md §1. These types are the contract the engine and UI
 * share; keeping them precise is how the compiler catches rules bugs.
 */

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'

export type AdvState = 'advantage' | 'disadvantage' | 'normal'

/** A single advantage/disadvantage source, kept for the coach layer's "why". */
export interface AdvSource {
  dir: 'adv' | 'dis'
  reason: string
}

/** Which way an attack is being USED this interaction. Versatile weapons (Javelin,
 *  Spear, Dagger) can do either; the mode is chosen per-attack, not baked in. */
export type AttackMode = 'melee' | 'ranged'

export interface Attack {
  name: string
  /** null => prose-only fallback (the ~10% of creatures without structured attacks). */
  toHit: number | null
  /** e.g. "1d6"; null when the attack deals flat/no dice damage. */
  dice: string | null
  damageBonus: number | null
  damageType: string | null
  /** melee reach in ft (null if it can't be used in melee). */
  reach: number | null
  /** ranged normal range in ft (null if it can't be used at range). */
  range: number | null
  /** capability: can be used in melee (reach present). */
  canMelee: boolean
  /** capability: can be used at range (range present). */
  canRanged: boolean
  /** raw rules text; conditional riders live here. */
  desc: string
}

/**
 * A spell as a castable action. A spell is either an ATTACK-roll spell (routes to
 * the attack path — reuses `Attack`) or a SAVE spell (routes to the save panel,
 * pre-filled with the caster's DC + ability). Damage on a save is human-applied.
 * Data mirrors Open5e's structured spell fields (attack_roll / saving_throw_ability).
 */
interface SpellBase {
  name: string
  /** 0 = cantrip. */
  level: number
  concentration: boolean
  range: number | null
  /** e.g. "2d8"; null for non-damaging spells (Entangle). */
  damageDice: string | null
  damageType: string | null
  /** short area note for the DM, e.g. "15 ft cube". */
  area?: string
  desc?: string
}

export interface AttackSpell extends SpellBase {
  kind: 'attack'
  /** the caster's spell attack bonus (INT/WIS/CHA-based + prof). */
  toHit: number
  /** whether the attack is delivered in melee (touch) or at range. */
  ranged: boolean
}

export interface SaveSpell extends SpellBase {
  kind: 'save'
  /** which save the targets roll. */
  saveAbility: Ability
  /** condition applied to targets who fail (optional). */
  onFailCondition?: string
}

export interface HealSpell extends SpellBase {
  kind: 'heal'
  /** healing dice, e.g. "2d8". */
  healDice: string
  /** flat bonus added to the healing (usually the caster's spell mod). */
  healBonus: number
}

export type Spell = AttackSpell | SaveSpell | HealSpell

/** A feature that is a save-based combat action (Breath Weapon, Turn Undead). Like a
 *  SaveSpell but carries its own DC (e.g. Breath Weapon uses CON, not the spell DC). */
export interface FeatureSaveAction {
  saveAbility: Ability
  dc: number
  /** area note for the DM, e.g. "15 ft line". */
  area?: string
  damageDice?: string
  damageType?: string
  onFailCondition?: string
}

/**
 * A class/race/feat feature (roadmap §2a). Transcribed from the sheet like spells.
 * `toggleable` features (Rage) can be turned on/off during combat and, while on,
 * apply `whileActive` effects. A feature with an `action` is a castable save (Breath
 * Weapon). gimble surfaces reminders + applies modeled effects; it never re-derives
 * the character. Plain features are pure coach reminders.
 */
export interface Feature {
  name: string
  /** plain-language reminder shown in the coach layer. */
  reminder: string
  /** a feature that IS a combat action (e.g. Breath Weapon = a save). Rendered as a
   *  castable action; carries its own DC (not the spell save DC). */
  action?: FeatureSaveAction
  /** Sneak Attack rider (Rogue): coach hint on attacks. dice e.g. "1d6". Applies with
   *  advantage OR an adjacent ally — gimble can verify advantage, not adjacency. */
  sneakAttackDice?: string
  /** true => can be toggled on/off in combat (e.g. Rage). */
  toggleable?: boolean
  /** true => the toggle auto-clears at the START of the user's next turn (Reckless
   *  Attack). Rage lasts a minute, so it omits this and stays manual. */
  expiresStartOfNextTurn?: boolean
  /** effects applied while a toggleable feature is active. */
  whileActive?: {
    /** damage types this creature RESISTS while active (e.g. Rage: b/p/s). */
    resistances?: string[]
    /** flat bonus damage to note on the creature's melee attacks (e.g. Rage +2). */
    meleeBonusDamage?: number
    /** grants ADVANTAGE on this creature's own attacks (e.g. Reckless Attack). */
    advantageOnAttacks?: boolean
    /** grants ADVANTAGE to attacks made AGAINST this creature (e.g. Reckless Attack). */
    advantageAgainst?: boolean
  }
}

export interface Combatant {
  id: string
  name: string
  ac: number
  hpCurrent: number
  hpMax: number
  saves: Record<Ability, number>
  passivePerception: number
  /** DEX-based initiative modifier; added to the d20 at combat start. */
  initiativeBonus: number
  /** keys into conditions_2024.json (or free-form tags). */
  conditions: string[]
  /** lowercased damage-type names. */
  damageResistances: string[]
  damageImmunities: string[]
  damageVulnerabilities: string[]
  attacks: Attack[]
  /** known spells (casters only); optional so non-casters omit it. */
  spells?: Spell[]
  /** spell save DC for this caster's save-spells. */
  spellSaveDC?: number
  /** class/race/feat features (reminders + toggleable effects). */
  features?: Feature[]
  isPC: boolean
  /** per-combatant teaching toggle. */
  coaching: boolean
}

export type DamageModifierKind = 'resistance' | 'immunity' | 'vulnerability'

export interface DamageModifier {
  kind: DamageModifierKind
  type: string
  /** human-facing instruction, e.g. "Goblin RESISTS fire — halve the rolled total". */
  instruction: string
}

export interface OnHit {
  /** e.g. "1d6 + 2 slashing". */
  damage: string
  autoCritIfInRange?: boolean
  modifiers: DamageModifier[]
  /** riders we couldn't structure (surfaced verbatim). */
  proseRiders?: string[]
}

export interface Ruling {
  /** the dice to roll, e.g. "1d20 + 4". */
  headline: string
  advState: AdvState
  beat: { label: string; value: number } | null
  advSources: AdvSource[]
  onHit?: OnHit
  /** true => show the one-tap geometry prompt (target adjacency). */
  needsGeometry?: boolean
  /** true => "assuming within 5 ft" caveat shown. */
  assumedInRange?: boolean
  /** true => show the "enemy within 5 ft of you?" prompt (ranged-in-melee). */
  needsRangedMeleeCheck?: boolean
  /** relational rules the engine can't verify (e.g. Frightened source-in-sight);
   *  shown as "confirm at table" rather than applied as a definitive source. */
  caveats: string[]
  coach: string[]
  warnings: string[]
}

/** MVP scope is attacks only; save/check interactions are post-MVP (a generic manual
 *  DC prompt) and intentionally not modeled yet — see docs/adjudicator.md §6. */
export interface AttackInteraction {
  kind: 'attack'
  actor: Combatant
  attack: Attack
  target: Combatant
  /** how this attack is used this interaction (versatile weapons can be either). */
  attackMode: AttackMode
  within5ft?: boolean
}
