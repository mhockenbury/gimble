/**
 * Toggleable feature helpers (roadmap §2a). A feature like Rage is "active" when a
 * free-form tag (e.g. "Rage") is present on the combatant's live conditions — same
 * pattern as concentration. While active, its `whileActive` effects are applied to
 * the Combatant the adjudicator sees (e.g. Rage adds b/p/s resistance).
 *
 * gimble applies only the MODELED effects (resistances, a noted damage bonus); it
 * never re-derives the character. Everything else is a coach reminder.
 */
import type { AdvSource, Combatant, Feature } from '../domain/types'

/** The live condition tag that marks a toggleable feature as active. */
export function featureTag(featureName: string): string {
  return featureName
}

/**
 * Given a combatant + which feature-tags are currently active, return a copy with
 * active features' `whileActive` effects applied (extra resistances). Used when
 * building the adjudicator Combatant so incoming damage rulings reflect Rage etc.
 */
export function applyActiveFeatures(combatant: Combatant, activeTags: Set<string>): Combatant {
  const features = combatant.features ?? []
  const active = features.filter((f) => f.toggleable && activeTags.has(featureTag(f.name)))
  if (active.length === 0) return combatant

  const extraResistances = active.flatMap((f) => f.whileActive?.resistances ?? [])
  if (extraResistances.length === 0) return combatant

  return {
    ...combatant,
    damageResistances: dedupeLower([...combatant.damageResistances, ...extraResistances]),
  }
}

/** Advantage sources from the ATTACKER's active features (e.g. Reckless Attack). */
export function attackerFeatureAdvSources(attacker: Combatant): AdvSource[] {
  return activeToggleFeatures(attacker)
    .filter((f) => f.whileActive?.advantageOnAttacks)
    .map((f) => ({ dir: 'adv' as const, reason: `you are using ${f.name}` }))
}

/** Advantage sources from the TARGET's active features (attacks against them). */
export function targetFeatureAdvSources(target: Combatant): AdvSource[] {
  return activeToggleFeatures(target)
    .filter((f) => f.whileActive?.advantageAgainst)
    .map((f) => ({ dir: 'adv' as const, reason: `target is using ${f.name}` }))
}

/** Active toggleable features on a combatant (feature tag present in conditions). */
function activeToggleFeatures(c: Combatant): Feature[] {
  const active = new Set(c.conditions)
  return (c.features ?? []).filter((f) => f.toggleable && active.has(featureTag(f.name)))
}

/** The melee bonus damage from active features (e.g. Rage +2), for coach reminders. */
export function activeMeleeBonusDamage(features: Feature[] | undefined, activeTags: Set<string>): number {
  return (features ?? [])
    .filter((f) => f.toggleable && activeTags.has(featureTag(f.name)))
    .reduce((sum, f) => sum + (f.whileActive?.meleeBonusDamage ?? 0), 0)
}

function dedupeLower(types: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const t of types) {
    const k = t.toLowerCase()
    if (!seen.has(k)) {
      seen.add(k)
      out.push(k)
    }
  }
  return out
}
