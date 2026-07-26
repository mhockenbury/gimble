/**
 * Turn-boundary condition durations. The reducer (combatReducer.ts) auto-expires
 * conditions whose expiry is start-of-turn / end-of-turn keyed to an owner; this maps
 * the two DM-facing choices onto that model. The owner is the combatant the timer
 * follows — for a save-applied condition that's the target that failed ("until the
 * end of ITS next turn"). Indefinite = no expiry (removed by hand).
 */
import type { ConditionExpiry } from '../domain/combat'

export type DurationChoice = 'indefinite' | 'start-of-turn' | 'end-of-turn'

export const DURATION_OPTIONS: { value: DurationChoice; label: string }[] = [
  { value: 'indefinite', label: 'Until removed' },
  { value: 'end-of-turn', label: 'End of its next turn' },
  { value: 'start-of-turn', label: 'Start of its next turn' },
]

/** Build the expiry for a choice, keyed to the owner whose turn ticks it down.
 *  Returns undefined for 'indefinite' (the condition carries no expiry). */
export function buildExpiry(choice: DurationChoice, ownerInstanceId: string): ConditionExpiry | undefined {
  if (choice === 'indefinite') return undefined
  return { kind: choice, ownerInstanceId }
}

/** Short chip label for a timed condition, e.g. "ends: its next turn". */
export function expiryLabel(expiry: ConditionExpiry | undefined): string | null {
  if (!expiry) return null
  if (expiry.kind === 'start-of-turn') return 'ends: start of its next turn'
  if (expiry.kind === 'end-of-turn') return 'ends: its next turn'
  return null
}
