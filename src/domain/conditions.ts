/**
 * Typed access to the hand-authored 2024 condition table (src/data/conditions_2024.json).
 * The engine reads condition mechanics through here so the raw JSON shape is
 * isolated in one place. See docs/conditions.md.
 */
import type { Ability, AdvState } from './types'
import conditionsJson from '../data/conditions_2024.json'

/** adv/dis values as stored in the JSON. */
type JsonAdv = 'advantage' | 'disadvantage'

/** Raw effect shape as it appears in the JSON (loose — the accessor narrows it). */
interface RawEffects {
  attacks_by?: JsonAdv
  attacks_by_relational?: string
  attacks_against?: JsonAdv
  attacks_against_ranged_override?: JsonAdv
  ability_check_mod?: JsonAdv
  save_disadvantage?: string[]
  auto_fail_saves?: string[]
  melee_crit_within_5ft?: boolean
  speed_zero?: boolean
  geometry_dependent?: boolean
  grants_conditions?: string[]
  initiative?: JsonAdv
  no_action?: boolean
  d20_penalty_per_level?: number
  speed_reduction_ft_per_level?: number
  [key: string]: unknown
}

interface RawCondition {
  name: string
  effects: RawEffects
  teach: string
  leveled?: boolean
}

const RAW = conditionsJson.conditions as unknown as Record<string, RawCondition>

/** Map the JSON's full ability names to our short Ability codes. */
const ABILITY_ALIAS: Record<string, Ability> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
}

function toAbility(name: string): Ability | null {
  return ABILITY_ALIAS[name.toLowerCase()] ?? null
}

export interface ConditionEffects {
  /** how this creature's own attacks are modified. */
  attacksBy: AdvState | null
  /** if set, attacksBy is RELATIONAL — it depends on WHO/WHAT is being attacked or
   *  visible, which the engine can't verify. Emit a "confirm at table" caveat rather
   *  than a definitive source. Values: 'except-vs-grappler' | 'only-if-source-in-sight'. */
  attacksByRelational: string | null
  /** how attacks against this creature are modified (base case). */
  attacksAgainst: AdvState | null
  /** override for attacks against when the attacker is NOT within 5 ft (Prone). */
  attacksAgainstRangedOverride: AdvState | null
  /** modifier to this creature's ability checks. */
  abilityCheckMod: AdvState | null
  /** saves made at disadvantage. */
  saveDisadvantage: Ability[]
  /** saves this creature auto-fails. */
  autoFailSaves: Ability[]
  /** melee hit from within 5 ft is an auto-crit. */
  meleeCritWithin5ft: boolean
  /** a ruling under this condition needs a "within 5 ft?" answer. */
  geometryDependent: boolean
  /** other conditions this one automatically applies. */
  grantsConditions: string[]
  /** grants the Incapacitated condition (no actions). */
  isIncapacitating: boolean
}

export interface ConditionInfo {
  key: string
  name: string
  teach: string
  effects: ConditionEffects
}

function narrowAdv(v: JsonAdv | undefined): AdvState | null {
  return v === 'advantage' ? 'advantage' : v === 'disadvantage' ? 'disadvantage' : null
}

function build(key: string, raw: RawCondition): ConditionInfo {
  const e = raw.effects
  const grants = e.grants_conditions ?? []
  return {
    key,
    name: raw.name,
    teach: raw.teach,
    effects: {
      attacksBy: narrowAdv(e.attacks_by),
      attacksByRelational: e.attacks_by_relational ?? null,
      attacksAgainst: narrowAdv(e.attacks_against),
      attacksAgainstRangedOverride: narrowAdv(e.attacks_against_ranged_override),
      abilityCheckMod: narrowAdv(e.ability_check_mod),
      saveDisadvantage: (e.save_disadvantage ?? []).map(toAbility).filter((a): a is Ability => a !== null),
      autoFailSaves: (e.auto_fail_saves ?? []).map(toAbility).filter((a): a is Ability => a !== null),
      meleeCritWithin5ft: e.melee_crit_within_5ft === true,
      geometryDependent: e.geometry_dependent === true,
      grantsConditions: grants,
      // A condition incapacitates if it IS incapacitated or grants it.
      isIncapacitating: key === 'incapacitated' || grants.includes('incapacitated'),
    },
  }
}

const TABLE: Record<string, ConditionInfo> = Object.fromEntries(
  Object.entries(RAW).map(([key, raw]) => [key, build(key, raw)]),
)

/** Look up a condition by key. Returns null for unknown/free-form tags. */
export function getCondition(key: string): ConditionInfo | null {
  return TABLE[key.toLowerCase()] ?? null
}

/** All condition keys present in the table. */
export function conditionKeys(): string[] {
  return Object.keys(TABLE)
}

/**
 * Expand a combatant's conditions to include those granted by composites
 * (e.g. unconscious => also incapacitated + prone). Returns known condition keys
 * only; free-form tags are dropped from mechanical expansion. Deduplicated.
 */
export function expandConditions(keys: string[]): string[] {
  const out = new Set<string>()
  const visit = (k: string) => {
    const info = getCondition(k)
    if (!info || out.has(k)) return
    out.add(k)
    for (const g of info.effects.grantsConditions) visit(g)
  }
  for (const k of keys) visit(k)
  return [...out]
}
