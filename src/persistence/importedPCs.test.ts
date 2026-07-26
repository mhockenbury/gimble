import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { ERVID_HAINE, IMPORTED_PCS } from './importedPCs'
import { savePCs, listPCs, clearParty } from './partyRepo'

describe('Ervid Haine — verified transcription (guards against silent corruption)', () => {
  it('has the core defensive stats from the sheet', () => {
    expect(ERVID_HAINE.ac).toBe(14)
    expect(ERVID_HAINE.passivePerception).toBe(11)
    expect(ERVID_HAINE.initiativeBonus).toBe(5)
  })

  it('has the correct saving throws (DEX +5 is the standout for a Rogue)', () => {
    expect(ERVID_HAINE.saves).toEqual({ str: 0, dex: 5, con: 1, int: 3, wis: -1, cha: 2 })
  })

  it('has finesse weapons at +5 to hit, DEX-based', () => {
    const ss = ERVID_HAINE.attacks.find((a) => a.name === 'Shortsword')!
    expect(ss.toHit).toBe(5)
    expect(ss.dice).toBe('1d6')
    expect(ss.damageBonus).toBe(3)
    expect(ss.canMelee).toBe(true)
    expect(ss.canRanged).toBe(false)
  })

  it('models the Dagger as both melee and thrown (finesse + thrown)', () => {
    const d = ERVID_HAINE.attacks.find((a) => a.name === 'Dagger')!
    expect(d.canMelee).toBe(true)
    expect(d.canRanged).toBe(true)
  })

  it('has coaching on (new player)', () => {
    expect(ERVID_HAINE.coaching).toBe(true)
  })
})

describe('seeding imported PCs into the store', () => {
  beforeEach(async () => {
    await clearParty()
  })

  it('persists all imported PCs and reloads them', async () => {
    await savePCs(IMPORTED_PCS, { source: 'roll20-pdf', now: 1 })
    const loaded = await listPCs()
    expect(loaded.map((p) => p.name)).toContain('Ervid Haine')
    expect(loaded.find((p) => p.name === 'Ervid Haine')?.attacks.length).toBe(4)
  })
})
