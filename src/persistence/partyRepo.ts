/**
 * Repository for the persisted party roster. Thin wrapper over the Dexie `party`
 * store so the UI never touches Dexie directly and the storage layer stays swappable.
 */
import { db, type StoredPC } from './db'
import type { PartyMember } from '../domain/prep'

interface SaveOpts {
  source?: string
  now?: number
  importVersion?: number
}

/** Save (insert or replace) a PC. `now` is injectable for deterministic tests. */
export async function savePC(pc: PartyMember, opts: SaveOpts = {}): Promise<void> {
  const record: StoredPC = { ...pc, source: opts.source, updatedAt: opts.now, importVersion: opts.importVersion }
  await db.party.put(record)
}

/** Save many PCs at once (e.g. a batch import). */
export async function savePCs(pcs: PartyMember[], opts: SaveOpts = {}): Promise<void> {
  const records: StoredPC[] = pcs.map((pc) => ({
    ...pc,
    source: opts.source,
    updatedAt: opts.now,
    importVersion: opts.importVersion,
  }))
  await db.party.bulkPut(records)
}

/** All stored PCs, sorted by name. */
export async function listPCs(): Promise<StoredPC[]> {
  const all = await db.party.toArray()
  return all.sort((a, b) => a.name.localeCompare(b.name))
}

/** Load one PC by id, or undefined. */
export async function getPC(id: string): Promise<StoredPC | undefined> {
  return db.party.get(id)
}

/** Delete a PC by id. */
export async function deletePC(id: string): Promise<void> {
  await db.party.delete(id)
}

/** Remove all stored PCs (used by tests and a future "clear roster"). */
export async function clearParty(): Promise<void> {
  await db.party.clear()
}
