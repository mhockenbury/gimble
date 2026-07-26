/**
 * Persists the active combat for session continuation (survive a browser restart
 * mid-fight). The fight is snapshots + events, so this just stores/loads the whole
 * ActiveCombat; the reducer re-derives live state on load.
 */
import { db, ACTIVE_COMBAT_KEY } from './db'
import type { ActiveCombat } from '../domain/combat'

/** Save (replace) the active combat. `now` injectable for deterministic tests. */
export async function saveActiveCombat(combat: ActiveCombat, opts: { now?: number } = {}): Promise<void> {
  await db.activeCombat.put({ key: ACTIVE_COMBAT_KEY, combat, updatedAt: opts.now })
}

/** Load the saved active combat, or null if none. */
export async function loadActiveCombat(): Promise<ActiveCombat | null> {
  const row = await db.activeCombat.get(ACTIVE_COMBAT_KEY)
  return row?.combat ?? null
}

/** Clear the saved active combat (on End combat / when a fight resolves). */
export async function clearActiveCombat(): Promise<void> {
  await db.activeCombat.delete(ACTIVE_COMBAT_KEY)
}
