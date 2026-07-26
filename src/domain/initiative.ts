/**
 * Initiative rolling — the ONE sanctioned exception to gimble's "no dice rolling"
 * rule (see docs/decisions.md). Initiative is seating order, not a gameplay
 * adjudication roll; hand-rolling a dozen monsters is friction with no table value.
 * Every gameplay roll (attack/save/damage) stays physical.
 *
 * The d20 is injected so tests are deterministic and the randomness is isolated.
 */
import type { InitiativeEntry } from './prep'

/** A d20 in [1,20]. Isolated here so it's the only Math.random in the domain. */
function d20(): number {
  return Math.floor(Math.random() * 20) + 1
}

/** Roll initiative: a d20 (injectable) + the combatant's initiative bonus. */
export function rollInitiative(bonus: number, roll: () => number = d20): number {
  return roll() + bonus
}

/**
 * Sort combatants by descending initiative and assign a stable turnOrder tiebreak
 * from input order (so equal initiatives keep entry order, not alphabetical).
 */
export function resolveInitiativeOrder(
  entries: { instanceId: string; initiative: number }[],
): InitiativeEntry[] {
  return entries
    .map((e, i) => ({ ...e, _i: i }))
    .sort((a, b) => b.initiative - a.initiative || a._i - b._i)
    .map((e, turnOrder) => ({ instanceId: e.instanceId, initiative: e.initiative, turnOrder }))
}
