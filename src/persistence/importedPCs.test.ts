import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { ERVID_HAINE, VAL, IMPORTED_PCS } from './importedPCs'
import { savePCs, listPCs, clearParty } from './partyRepo'

describe('Ervid Haine — verified transcription (guards against silent corruption)', () => {
  it('has the core defensive stats from the sheet', () => {
    expect(ERVID_HAINE.ac).toBe(14)
    expect(ERVID_HAINE.passivePerception).toBe(11)
    expect(ERVID_HAINE.initiativeBonus).toBe(5)
    expect(ERVID_HAINE.hpMax).toBe(9)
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

describe('Val — verified transcription (Dragonborn Druid 1, a caster)', () => {
  it('has the core stats from the sheet', () => {
    expect(VAL.ac).toBe(9)
    expect(VAL.passivePerception).toBe(14)
    expect(VAL.initiativeBonus).toBe(-1)
  })

  it('has the correct saving throws (WIS +4 is the caster standout)', () => {
    expect(VAL.saves).toEqual({ str: 2, dex: -1, con: 2, int: 3, wis: 4, cha: 0 })
  })

  it('models cantrips: Fire Bolt +3 (INT/Magic Initiate), WIS cantrips +4', () => {
    const firebolt = VAL.attacks.find((a) => a.name === 'Fire Bolt')!
    expect(firebolt.toHit).toBe(3)
    expect(firebolt.dice).toBe('1d10')
    expect(firebolt.canRanged).toBe(true)

    const spray = VAL.attacks.find((a) => a.name === 'Poison Spray')!
    expect(spray.toHit).toBe(4)
    expect(spray.damageType).toBe('poison')
  })

  it('models Shillelagh as a WIS melee attack (1d8 + 2)', () => {
    const sh = VAL.attacks.find((a) => a.name === 'Shillelagh')!
    expect(sh.canMelee).toBe(true)
    expect(sh.canRanged).toBe(false)
    expect(sh.damageBonus).toBe(2)
  })
})

describe('seeding imported PCs into the store', () => {
  beforeEach(async () => {
    await clearParty()
  })

  it('persists all imported PCs and reloads them', async () => {
    await savePCs(IMPORTED_PCS, { source: 'roll20-pdf', now: 1 })
    const loaded = await listPCs()
    expect(loaded.map((p) => p.name)).toEqual(expect.arrayContaining(['Ervid Haine', 'Val']))
    expect(loaded.find((p) => p.name === 'Ervid Haine')?.attacks.length).toBe(4)
    expect(loaded.find((p) => p.name === 'Val')?.attacks.length).toBe(4)
  })
})
