/**
 * Typed access to the bundled SRD 2024 creature data (src/data/srd2024_creatures.json).
 * Maps the normalized Open5e JSON into engine-ready Combatant/Attack shapes.
 */
import type { Ability, Attack, Combatant, Feature, FeatureSaveAction } from './types'
import creaturesJson from '../data/srd2024_creatures.json'
import customJson from '../data/customCreatures.json'

interface RawAttack {
  action: string
  attack_type: string | null
  to_hit: number | null
  reach: number | null
  range: number | null
  long_range: number | null
  dice: string | null
  dmg_bonus: number | null
  dmg_type: string | null
  desc: string
}

/** An entry under `nonattack_actions` — most are traits/reactions, but some SRD 2024
 *  creatures (Rat, Bat, Spider, …) carry their ONLY attack here as prose in `desc`. */
interface RawAction {
  name: string
  type: string | null
  desc: string
}

interface RawCreature {
  key: string
  name: string
  cr: number | null
  ac: number | null
  hp: number | null
  passive_perception: number | null
  initiative_bonus: number | null
  abilities: Record<string, number> | null
  saves: Record<string, number> | null
  skills: Record<string, number> | null
  attacks: RawAttack[]
  nonattack_actions?: RawAction[]
  damage_resistances: string | null
  damage_immunities: string | null
  damage_vulnerabilities: string | null
  condition_immunities: string | null
}

// The JSON's inferred literal type is structurally noisier than RawCreature
// (optional skill keys infer as `undefined`), so cast through `unknown`.
const SRD = (creaturesJson as unknown as { creatures: RawCreature[] }).creatures
// Hand-rolled custom / adventure-specific creatures (not in any SRD, so not bundled
// from Open5e). Appended after the SRD; a custom creature overrides an SRD one of the
// same name (so you can patch a stat block if needed). See src/data/customCreatures.json.
const CUSTOM = (customJson as unknown as { creatures: RawCreature[] }).creatures
const RAW = [...SRD, ...CUSTOM]
// Build the lookup last-write-wins so CUSTOM shadows a same-named SRD entry.
const BY_NAME = new Map(RAW.map((c) => [c.name.toLowerCase(), c]))

const ABILITY_KEYS: Record<string, Ability> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
}

function mapSaves(raw: Record<string, number> | null): Record<Ability, number> {
  const out: Record<Ability, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }
  if (!raw) return out
  for (const [k, v] of Object.entries(raw)) {
    const ab = ABILITY_KEYS[k.toLowerCase()]
    if (ab) out[ab] = v
  }
  return out
}

/** Split a comma-separated damage-type string ("fire, cold") into lowercased list. */
function splitTypes(s: string | null): string[] {
  if (!s) return []
  return s
    .split(/[,;]/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
}

function mapAttack(a: RawAttack): Attack {
  // Capabilities, not a single mode: versatile weapons (Javelin, Spear, Dagger)
  // have BOTH reach and range. The chosen mode is decided per interaction.
  return {
    name: a.action,
    toHit: a.to_hit,
    dice: a.dice,
    damageBonus: a.dmg_bonus,
    damageType: a.dmg_type,
    reach: a.reach,
    range: a.range,
    canMelee: a.reach !== null,
    canRanged: a.range !== null,
    desc: a.desc,
  }
}

// A nonattack_action is a real attack iff its desc STARTS with the SRD attack-roll
// preamble. Reactions (Parry, Redirect Attack) mention "attack roll" mid-prose but
// begin with "_Trigger:_", so anchoring to the start cleanly excludes them.
const ATTACK_PREAMBLE = /^(Melee or Ranged|Melee|Ranged) Attack Roll:\s*\+?(-?\d+)/i
// First damage clause after the preamble: "10 (2d6 + 3) Slashing damage" or flat
// "1 Piercing damage". A trailing "plus …/, or …" rider stays in desc (surfaced as
// prose), so we only structure the PRIMARY damage.
const DICE_DAMAGE = /\((\d+d\d+)(?:\s*\+\s*(\d+))?\)\s*([A-Za-z]+)\s+damage/i
const FLAT_DAMAGE = /(?:\.\s*|\bft\.\s*|feet\.\s*)(\d+)\s+([A-Za-z]+)\s+damage/i
const REACH_FT = /reach\s+\d+\s*(?:ft|feet)/i
const RANGE_FT = /range\s+(\d+)(?:\/\d+)?\s*(?:ft|feet)/i

/** Parse an attack out of a nonattack_action's prose desc, or null if it isn't one. */
function parseActionAttack(a: RawAction): Attack | null {
  const desc = a.desc.trim()
  const pre = ATTACK_PREAMBLE.exec(desc)
  if (!pre) return null
  const kind = pre[1].toLowerCase()
  const toHit = Number(pre[2])
  const isMelee = kind.includes('melee')
  const isRanged = kind.includes('ranged')

  const reach = isMelee && REACH_FT.test(desc) ? 5 : null
  const rangeMatch = RANGE_FT.exec(desc)
  const range = isRanged && rangeMatch ? Number(rangeMatch[1]) : null

  // Structure only the PRIMARY damage clause — the FIRST damage mention. A secondary
  // rider ("plus 5 (2d4) Poison damage") must not override a flat primary ("1 Piercing
  // damage"), so pick whichever of dice/flat appears earliest in the desc.
  const dm = DICE_DAMAGE.exec(desc)
  const fm = FLAT_DAMAGE.exec(desc)
  const useDice = dm !== null && (fm === null || dm.index <= fm.index)
  const useFlat = fm !== null && !useDice
  const dice = useDice ? dm![1].toLowerCase() : null
  const damageBonus = useDice ? Number(dm![2] ?? 0) : useFlat ? Number(fm![1]) : null
  const damageType = useDice ? dm![3].toLowerCase() : useFlat ? fm![2].toLowerCase() : null

  return {
    name: a.name,
    toHit,
    dice,
    damageBonus,
    damageType,
    reach,
    // capability fallback: if neither reach nor range was stated, treat a melee attack
    // as reach 5 so it's still usable.
    range,
    canMelee: reach !== null || (!isRanged && range === null),
    canRanged: range !== null,
    desc,
  }
}

/** All of a creature's attacks: the structured `attacks[]` plus any attack hiding in
 *  `nonattack_actions` prose (single-attack SRD 2024 beasts keep it only there). */
function creatureAttacks(raw: RawCreature): Attack[] {
  const structured = raw.attacks.map(mapAttack)
  const fromActions = (raw.nonattack_actions ?? [])
    .map(parseActionAttack)
    .filter((a): a is Attack => a !== null)
  return [...structured, ...fromActions]
}

const ABILITY_FROM_SAVE: Record<string, Ability> = {
  strength: 'str', dexterity: 'dex', constitution: 'con',
  intelligence: 'int', wisdom: 'wis', charisma: 'cha',
}
// "<Ability> Saving Throw: DC <N>, <area/target note>. Failure: …"
const SAVE_ACTION = /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw:\s*DC\s*(\d+),\s*([^.]+)\./i
// damage on a failed save: "17 (5d6) Necrotic damage" or "12 (3d6 + 2) Poison damage"
const SAVE_DAMAGE = /\((\d+d\d+)(?:\s*\+\s*\d+)?\)\s*([A-Za-z]+)\s+damage/i
// condition on a failed save: "has the Frightened condition" / "the Prone condition"
const SAVE_CONDITION = /has the (\w+) condition/i

/** Parse a save-based special action's prose into a FeatureSaveAction, or null. */
function parseSaveAction(desc: string): FeatureSaveAction | null {
  const m = SAVE_ACTION.exec(desc.trim())
  if (!m) return null
  const ability = ABILITY_FROM_SAVE[m[1].toLowerCase()]
  if (!ability) return null
  const dmg = SAVE_DAMAGE.exec(desc)
  const cond = SAVE_CONDITION.exec(desc)
  return {
    saveAbility: ability,
    dc: Number(m[2]),
    area: m[3].trim(), // e.g. "each creature in a 60-foot-long, 5-foot-wide Line"
    damageDice: dmg ? dmg[1].toLowerCase() : undefined,
    damageType: dmg ? dmg[2].toLowerCase() : undefined,
    onFailCondition: cond ? cond[1].toLowerCase() : undefined,
  }
}

/**
 * A monster's non-attack special actions (Multiattack, breath weapons, gaze saves,
 * Recharge abilities) mapped to the Feature model — so the same action picker + save
 * panel that serve PC features light up for monsters. A save-shaped action becomes a
 * feature-action (opens the pre-filled save panel); everything else is a reminder.
 * Reactions/traits already parsed as attacks are excluded by creatureAttacks upstream.
 */
function creatureFeatures(raw: RawCreature): Feature[] {
  const out: Feature[] = []
  for (const a of raw.nonattack_actions ?? []) {
    // Skip entries that already became attacks (an attack-preamble desc).
    if (parseActionAttack(a)) continue
    const action = parseSaveAction(a.desc) ?? undefined
    out.push({ name: a.name, reminder: a.desc, action })
  }
  return out
}

/**
 * Build a fresh Combatant instance from an SRD creature by name.
 * `overrides` lets callers set the instance id, display name (e.g. "Goblin 2"),
 * coaching flag, or starting conditions. Returns null if the creature is unknown.
 */
export function combatantFromSRD(
  name: string,
  overrides: Partial<Combatant> = {},
): Combatant | null {
  const raw = BY_NAME.get(name.toLowerCase())
  if (!raw) return null
  const hp = raw.hp ?? 1
  return {
    id: overrides.id ?? raw.key,
    name: overrides.name ?? raw.name,
    ac: raw.ac ?? 10,
    hpCurrent: overrides.hpCurrent ?? hp,
    hpMax: hp,
    saves: mapSaves(raw.saves),
    passivePerception: raw.passive_perception ?? 10,
    initiativeBonus: raw.initiative_bonus ?? 0,
    conditions: overrides.conditions ?? [],
    damageResistances: splitTypes(raw.damage_resistances),
    damageImmunities: splitTypes(raw.damage_immunities),
    damageVulnerabilities: splitTypes(raw.damage_vulnerabilities),
    attacks: creatureAttacks(raw),
    features: creatureFeatures(raw),
    isPC: overrides.isPC ?? false,
    coaching: overrides.coaching ?? false,
  }
}

/** Number of creatures in the bundled library. */
export function creatureCount(): number {
  return RAW.length
}

/** All creature display names, sorted. */
export function creatureNames(): string[] {
  return RAW.map((c) => c.name).sort((a, b) => a.localeCompare(b))
}

/** Whether a creature with this name exists (case-insensitive). */
export function creatureExists(name: string): boolean {
  return BY_NAME.has(name.toLowerCase())
}

/**
 * Name suggestions for a query (case-insensitive substring), for prep autocomplete.
 * Prefix matches rank before mid-string matches; capped at `limit`.
 */
export function findCreatureNames(query: string, limit = 8): string[] {
  const q = query.trim().toLowerCase()
  if (q === '') return []
  const prefix: string[] = []
  const contains: string[] = []
  for (const c of RAW) {
    const lower = c.name.toLowerCase()
    if (lower.startsWith(q)) prefix.push(c.name)
    else if (lower.includes(q)) contains.push(c.name)
  }
  prefix.sort((a, b) => a.localeCompare(b))
  contains.sort((a, b) => a.localeCompare(b))
  return [...prefix, ...contains].slice(0, limit)
}
