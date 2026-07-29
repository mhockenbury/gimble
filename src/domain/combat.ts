/**
 * Live combat state model (design.md §8).
 *
 * Two coupled decisions from the design review:
 *  - Combatants are SNAPSHOTS taken at combat start (§8a): a roster/SRD edit can't
 *    alter a fight in progress. The snapshot holds all adjudication-relevant stats.
 *  - Mutations are an EVENT LOG (§8b): current HP/conditions are a *reduction* of
 *    the initial snapshots + the event sequence. Nothing derived is stored, so it
 *    can never drift. "Undo last" = drop the last event and re-reduce.
 */
import type { Ability, Attack, Feature, Spell } from './types'

export interface ConditionInstance {
  /** key into conditions_2024.json, or a free-form display-only tag. */
  key: string
  /** e.g. "Cloudkill". */
  source?: string
  expiry?: ConditionExpiry
  requiresConcentration?: boolean
  /** instanceId of the combatant concentrating (for removal on concentration loss). */
  concentrationSourceId?: string
  /** true => display-only tag ("Hidden"/"Sneaking"), no auto-mechanics. */
  isFreeform?: boolean
}

export interface ConditionExpiry {
  kind: 'start-of-turn' | 'end-of-turn' | 'after-n-rounds' | 'until-save' | 'indefinite'
  /** whose turn triggers expiry — explicit, so initiative reorders don't confuse it. */
  ownerInstanceId?: string
  rounds?: number
  save?: { ability: Ability; dc: number }
}

/** Immutable-to-the-fight snapshot of a combatant's adjudication stats (§8a). */
export interface CombatantSnapshot {
  instanceId: string
  /** display/traceability only — never read for adjudication. */
  sourceRef: { kind: 'pc' | 'srd' | 'custom'; id: string }
  name: string
  ac: number
  hpMax: number
  /** HP at the moment combat starts — a PC may enter already damaged. */
  hpInitial: number
  /** temp HP at the moment combat starts (usually 0). */
  tempHPInitial: number
  saves: Record<Ability, number>
  passivePerception: number
  attacks: Attack[]
  /** known spells (casters); carried so the live action picker can offer them. */
  spells?: Spell[]
  spellSaveDC?: number
  /** class/race/feat features (reminders + toggleable effects like Rage). */
  features?: Feature[]
  damageResistances: string[]
  damageImmunities: string[]
  damageVulnerabilities: string[]
  coaching: boolean
  initiative: number
  /** explicit tiebreak for equal initiative, set during initiative entry.
   *  Lower goes first. Keeps turn order stable regardless of name/renames. */
  turnOrder: number
  isPC: boolean
  /** conditions present at combat start. */
  initialConditions: ConditionInstance[]
}

/** Every mutation to live combat is one of these, appended to the log (§8b). */
export type CombatEvent =
  | { id: string; t: 'damage'; target: string; amount: number; damageType?: string; crit?: boolean }
  | { id: string; t: 'heal'; target: string; amount: number }
  | { id: string; t: 'temp-hp'; target: string; amount: number }
  | { id: string; t: 'condition-add'; target: string; condition: ConditionInstance }
  | { id: string; t: 'condition-remove'; target: string; key: string }
  | { id: string; t: 'turn-advance' }
  /** a downed PC's death save: one success or failure marked by the DM. */
  | { id: string; t: 'death-save'; target: string; result: 'success' | 'fail' }

export interface ActiveCombat {
  /** unique across concurrent fights (multiple simultaneous combats). */
  id: string
  /** display label for the combats switcher (the encounter name). */
  name: string
  encounterId?: string
  snapshots: CombatantSnapshot[]
  events: CombatEvent[]
}

/** Live, DERIVED view of a combatant — computed from snapshot + events, never stored. */
export interface LiveCombatant {
  instanceId: string
  name: string
  ac: number
  hpCurrent: number
  hpMax: number
  tempHP: number
  initiative: number
  isPC: boolean
  coaching: boolean
  conditions: ConditionInstance[]
  /** true iff hpCurrent is currently 0 (reflects present state; healing clears it). */
  isAtZeroHP: boolean
  /** a non-PC at 0 HP: dead/out of the fight (5e non-boss monsters die at 0). */
  isDead: boolean
  /** a PC at 0 HP: down and making death saves (auto Unconscious + Prone). */
  isDown: boolean
  /** death-save tally for a downed PC (0–3 each). Stable at 3 successes, dead at 3 fails. */
  deathSaves: { successes: number; failures: number }
  /** true once a downed PC has 3 death-save successes (stable, no longer rolling). */
  isStable: boolean
}

/** Derived whole-combat view. */
export interface LiveState {
  round: number
  /** index into initiative-sorted combatants; whose turn it is. */
  turnIndex: number
  combatants: LiveCombatant[]
}
