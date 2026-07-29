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
// Changing a store's PRIMARY KEY ('key' → 'id') can't be done in place in IndexedDB, and
// Dexie can't migrate rows across a keyPath change — it throws, which aborts the whole
// upgrade and takes the party store down with it. So drop the old singleton store and
// create a fresh id-keyed one. First (v3) delete it; then (v4) create it with the new key.
// The one legacy in-progress fight is transient session state — acceptable to drop.
db.version(3).stores({
  party: 'id, name, updatedAt',
  activeCombat: null, // delete the old 'key'-keyed store
})
db.version(4).stores({
  party: 'id, name, updatedAt',
  activeCombat: 'id, updatedAt', // recreate keyed by the combat's own id
})

export { db }
