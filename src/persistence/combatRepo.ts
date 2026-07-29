/**
 * Persists active combats for session continuation (survive a browser restart
 * mid-fight) and for running multiple simultaneous fights (split party). Each combat
 * is snapshots + events, keyed by its own id; the reducer re-derives live state on load.
 */
import { db } from './db'
import type { ActiveCombat } from '../domain/combat'

/** Save (upsert) a combat by its id. `now` injectable for deterministic tests. */
export async function saveCombat(combat: ActiveCombat, opts: { now?: number } = {}): Promise<void> {
  await db.activeCombat.put({ id: combat.id, combat, updatedAt: opts.now })
}

/** All active combats, most-recently-updated first (for the combats switcher). */
export async function listCombats(): Promise<ActiveCombat[]> {
  const rows = await db.activeCombat.toArray()
  rows.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
  return rows.map((r) => r.combat)
}

/** Load one combat by id, or null if it isn't stored. */
export async function loadCombat(id: string): Promise<ActiveCombat | null> {
  const row = await db.activeCombat.get(id)
  return row?.combat ?? null
}

/** Clear one combat (on End combat / when a fight resolves). */
export async function clearCombat(id: string): Promise<void> {
  await db.activeCombat.delete(id)
}

/** Backward-compatibility helpers for single active combat callers. */
export const saveActiveCombat = saveCombat

export async function loadActiveCombat(): Promise<ActiveCombat | null> {
  const combats = await listCombats()
  return combats[0] ?? null
}

export async function clearActiveCombat(): Promise<void> {
  const combats = await listCombats()
  if (combats[0]) await clearCombat(combats[0].id)
}

