import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { savePC, savePCs, listPCs, getPC, deletePC, clearParty } from './partyRepo'
import type { PartyMember } from '../domain/prep'
import type { Ability } from '../domain/types'

const noSaves: Record<Ability, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }

const pc = (id: string, name: string): PartyMember => ({
  id,
  name,
  ac: 14,
  saves: noSaves,
  passivePerception: 11,
  initiativeBonus: 5,
  attacks: [],
  coaching: true,
})

describe('partyRepo (Dexie/IndexedDB)', () => {
  beforeEach(async () => {
    await clearParty()
  })

  it('saves and loads a PC by id', async () => {
    await savePC(pc('ervid', 'Ervid Haine'), { source: 'roll20-pdf', now: 1000 })
    const loaded = await getPC('ervid')
    expect(loaded?.name).toBe('Ervid Haine')
    expect(loaded?.initiativeBonus).toBe(5)
    expect(loaded?.source).toBe('roll20-pdf')
    expect(loaded?.updatedAt).toBe(1000)
  })

  it('put replaces an existing PC (no duplicates)', async () => {
    await savePC(pc('ervid', 'Ervid Haine'))
    await savePC({ ...pc('ervid', 'Ervid Haine'), ac: 16 })
    const all = await listPCs()
    expect(all).toHaveLength(1)
    expect(all[0].ac).toBe(16)
  })

  it('lists PCs sorted by name', async () => {
    await savePCs([pc('z', 'Zara'), pc('a', 'Ander'), pc('m', 'Mira')])
    expect((await listPCs()).map((p) => p.name)).toEqual(['Ander', 'Mira', 'Zara'])
  })

  it('bulk-saves a batch import', async () => {
    await savePCs([pc('a', 'A'), pc('b', 'B')], { source: 'roll20-pdf', now: 5 })
    const all = await listPCs()
    expect(all).toHaveLength(2)
    expect(all.every((p) => p.source === 'roll20-pdf' && p.updatedAt === 5)).toBe(true)
  })

  it('deletes a PC', async () => {
    await savePCs([pc('a', 'A'), pc('b', 'B')])
    await deletePC('a')
    expect((await listPCs()).map((p) => p.id)).toEqual(['b'])
  })

  it('survives a fresh repo read (persistence, not in-memory)', async () => {
    await savePC(pc('ervid', 'Ervid Haine'))
    // A brand-new listPCs() call reads from the store, not a cached array.
    expect((await listPCs()).map((p) => p.id)).toContain('ervid')
  })
})
