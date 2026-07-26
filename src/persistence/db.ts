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
 * The persisted active combat. Only one fight runs at a time, so it's a singleton
 * row keyed by SAVE_KEY. The whole fight is snapshots + events (both serializable),
 * so restoring is just reloading this record — no derived state is stored.
 */
export interface StoredCombat {
  /** fixed singleton key. */
  key: string
  combat: ActiveCombat
  updatedAt?: number
}

/** The one row that holds the active fight. */
export const ACTIVE_COMBAT_KEY = 'active'

const db = new Dexie('gimble') as Dexie & {
  party: EntityTable<StoredPC, 'id'>
  activeCombat: EntityTable<StoredCombat, 'key'>
}

// v1: party store.
db.version(1).stores({
  party: 'id, name, updatedAt',
})
// v2: add the singleton active-combat store (session continuation).
db.version(2).stores({
  party: 'id, name, updatedAt',
  activeCombat: 'key',
})

export { db }
