/**
 * gimble's local persistence (design.md stack decision): Dexie over IndexedDB.
 * Durable, offline, survives browser restarts — the right home for imported PCs
 * (and later campaigns/encounters/active combat) so nothing is re-entered.
 */
import Dexie, { type EntityTable } from 'dexie'
import type { PartyMember } from '../domain/prep'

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

const db = new Dexie('gimble') as Dexie & {
  party: EntityTable<StoredPC, 'id'>
}

// v1 schema. `id` is the primary key; `name` indexed for lookup/sort.
db.version(1).stores({
  party: 'id, name, updatedAt',
})

export { db }
