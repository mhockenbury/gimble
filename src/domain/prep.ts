/**
 * Minimal prep model (design.md §7). Enough to build an encounter and roster PCs,
 * then hand off an ActiveCombat to the live loop. Rich prep (search/filter/
 * difficulty/campaigns) is deferred — this is the family-playtest MVP.
 */
import type { ActiveCombat, CombatantSnapshot } from './combat'
import type { Ability, Combatant, Feature, Spell } from './types'
import { combatantFromSRD } from './creatures'
import { snapshotCombatant } from './snapshot'

/** A player character in the roster — only the stats gimble needs to adjudicate. */
export interface PartyMember {
  id: string
  name: string
  ac: number
  saves: Record<Ability, number>
  passivePerception: number
  /** DEX-based initiative modifier; gimble adds it to the player's called-out d20. */
  initiativeBonus: number
  /** max HP from the character sheet; pre-fills the initiative HP field (editable). */
  hpMax?: number
  attacks: Combatant['attacks']
  /** known spells (cantrips + prepared), as castable actions. */
  spells?: Spell[]
  /** spell save DC that targets of this PC's save-spells must beat. */
  spellSaveDC?: number
  /** class/race/feat features (reminders + toggleable effects like Rage). */
  features?: Feature[]
  /** always-on damage resistances (e.g. Draconic ancestry → poison). Lowercased. */
  damageResistances?: string[]
  coaching: boolean
}

/** One line in the encounter: an SRD creature by name, with a count. */
export interface EnemyEntry {
  creatureName: string
  count: number
}

/** Initiative + tiebreak captured at combat start, keyed by combatant instanceId. */
export interface InitiativeEntry {
  instanceId: string
  initiative: number
  turnOrder: number
}

export interface EncounterSpec {
  name: string
  party: PartyMember[]
  enemies: EnemyEntry[]
}

/** Auto-name instances of a creature: singles keep the base name, groups get numbers. */
export function instanceNames(base: string, count: number): string[] {
  if (count <= 1) return [base]
  return Array.from({ length: count }, (_, i) => `${base} ${i + 1}`)
}

function partyToCombatant(pc: PartyMember): Combatant {
  return {
    id: pc.id,
    name: pc.name,
    ac: pc.ac,
    // HP is confirmed at combat start (initiative flow); pre-fill from the sheet's
    // hpMax when we have it so the DM doesn't re-type it. See buildCombat.
    hpCurrent: pc.hpMax ?? 0,
    hpMax: pc.hpMax ?? 0,
    saves: pc.saves,
    passivePerception: pc.passivePerception,
    initiativeBonus: pc.initiativeBonus,
    conditions: [],
    damageResistances: (pc.damageResistances ?? []).map((r) => r.toLowerCase()),
    damageImmunities: [],
    damageVulnerabilities: [],
    attacks: pc.attacks,
    spells: pc.spells,
    spellSaveDC: pc.spellSaveDC,
    features: pc.features,
    isPC: true,
    coaching: pc.coaching,
  }
}

/**
 * Expand an EncounterSpec into the list of Combatants that will enter combat, with
 * stable instance ids and auto-names. PCs first, then enemies in entry order.
 * Unknown creature names are skipped (validate in the UI before calling).
 */
export function expandRoster(spec: EncounterSpec): Combatant[] {
  const out: Combatant[] = spec.party.map(partyToCombatant)

  for (const entry of spec.enemies) {
    const names = instanceNames(entry.creatureName, entry.count)
    names.forEach((displayName, i) => {
      const slug = entry.creatureName.toLowerCase().replace(/\s+/g, '-')
      const c = combatantFromSRD(entry.creatureName, {
        id: `${slug}-${i + 1}`,
        name: displayName,
        coaching: false,
      })
      if (c) out.push(c)
    })
  }
  return out
}

/**
 * Build the ActiveCombat from expanded combatants + initiative entries + PC HP.
 * `hp` maps a PC instanceId to its current/max HP (enemies use their SRD hp).
 * `existingIds` are the ids of other live combats, so a same-named encounter gets a
 * unique id (multiple simultaneous combats must not collide).
 */
export function buildCombat(
  spec: EncounterSpec,
  combatants: Combatant[],
  initiative: InitiativeEntry[],
  hp: Record<string, { current: number; max: number }>,
  existingIds: Set<string> = new Set(),
): ActiveCombat {
  const initById = new Map(initiative.map((e) => [e.instanceId, e]))

  const snapshots: CombatantSnapshot[] = combatants.map((c) => {
    const init = initById.get(c.id) ?? { initiative: 0, turnOrder: 0 }
    const withHp = c.isPC && hp[c.id] ? { ...c, hpCurrent: hp[c.id].current, hpMax: hp[c.id].max } : c
    return snapshotCombatant(withHp, { initiative: init.initiative, turnOrder: init.turnOrder })
  })

  const slug = spec.name.trim().toLowerCase().replace(/\s+/g, '-') || 'encounter'
  return { id: uniqueCombatId(slug, existingIds), name: spec.name.trim() || 'Encounter', snapshots, events: [] }
}

/** A combat id unique against `existingIds`: `combat-<slug>` then `-2`, `-3`, … */
function uniqueCombatId(slug: string, existingIds: Set<string>): string {
  const base = `combat-${slug}`
  if (!existingIds.has(base)) return base
  let n = 2
  while (existingIds.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}

/**
 * The set of PC ids currently in any of these live combats. A PC's snapshot instanceId
 * IS its PartyMember id (see partyToCombatant), so membership is a simple id match. Used
 * to warn when adding a PC already in another fight (each PC is in at most one combat).
 */
export function pcsInCombats(combats: ActiveCombat[]): Set<string> {
  const ids = new Set<string>()
  for (const c of combats) {
    for (const s of c.snapshots) {
      if (s.sourceRef.kind === 'pc') ids.add(s.instanceId)
    }
  }
  return ids
}
