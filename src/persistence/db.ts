/**
 * gimble's local persistence (design.md stack decision): Dexie over IndexedDB.
 * Durable, offline, survives browser restarts — the right home for imported PCs
 * (and later campaigns/encounters/active combat) so nothing is re-entered.
 */
import Dexie, { type EntityTable } from 'dexie'
import type { PartyMember } from '../domain/prep'
import type { ActiveCombat } from '../domain/combat'

/** A stored PC is a PartyMember plus provenance for display/re-import. */
export interface StoredPC extends PartyMember {
  /** where this record came from, e.g. 'roll20-pdf'. */
  source?: string
  /** ms epoch of import/update; set by the caller (Date is injected for testability). */
  updatedAt?: number
  /** version of the bundled import this record was seeded from; lets us refresh a
   *  stored PC when we improve its transcription. Undefined = pre-versioning. */
  importVersion?: number
}

/**
 * A persisted active combat. Multiple fights can run at once (split party), so each
 * is its own row keyed by the combat's own id. The whole fight is snapshots + events
 * (both serializable), so restoring is just reloading the record — no derived state.
 */
export interface StoredCombat {
  /** the combat's own unique id (ActiveCombat.id). */
  id: string
  combat: ActiveCombat
  updatedAt?: number
}

/** Legacy singleton key (Dexie v2). Migrated to per-id rows in v3. */
export const ACTIVE_COMBAT_KEY = 'active'

const db = new Dexie('gimble') as Dexie & {
  party: EntityTable<StoredPC, 'id'>
  activeCombat: EntityTable<StoredCombat, 'id'>
}

// v1: party store.
db.version(1).stores({
  party: 'id, name, updatedAt',
})
// v2: singleton active-combat store (keyed by a fixed 'key').
db.version(2).stores({
  party: 'id, name, updatedAt',
  activeCombat: 'key',
})
// v3: re-key active combats by the combat's own id (multiple simultaneous combats).
// Migrate the legacy singleton row into an id-keyed row so a fight in progress survives.
db.version(3)
  .stores({
    party: 'id, name, updatedAt',
    activeCombat: 'id, updatedAt',
  })
  .upgrade(async (tx) => {
    const table = tx.table('activeCombat')
    const legacy = await table.get(ACTIVE_COMBAT_KEY)
    if (legacy?.combat?.id) {
      await table.delete(ACTIVE_COMBAT_KEY)
      // older records may lack a name; fall back so the switcher has a label.
      const combat = { name: 'Resumed fight', ...legacy.combat }
      await table.put({ id: combat.id, combat, updatedAt: legacy.updatedAt })
    }
  })

export { db }
