/**
 * Typed access to the bundled SRD 2024 creature data (src/data/srd2024_creatures.json).
 * Maps the normalized Open5e JSON into engine-ready Combatant/Attack shapes.
 */
import type { Ability, Attack, Combatant } from './types'
import creaturesJson from '../data/srd2024_creatures.json'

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
  damage_resistances: string | null
  damage_immunities: string | null
  damage_vulnerabilities: string | null
  condition_immunities: string | null
}

// The JSON's inferred literal type is structurally noisier than RawCreature
// (optional skill keys infer as `undefined`), so cast through `unknown`.
const RAW = (creaturesJson as unknown as { creatures: RawCreature[] }).creatures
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
    attacks: raw.attacks.map(mapAttack),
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
