import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { ERVID_HAINE, VAL, RONDEZ, KEKHA, IMPORTED_PCS } from './importedPCs'
import { savePCs, listPCs, clearParty } from './partyRepo'
import { expandRoster } from '../domain/prep'
import { composeDamage } from '../engine/damage'
import type { Attack } from '../domain/types'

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

  it('has the Dagger at +5 to hit, DEX-based finesse (his primary weapon)', () => {
    const d = ERVID_HAINE.attacks.find((a) => a.name === 'Dagger')!
    expect(d.toHit).toBe(5)
    expect(d.dice).toBe('1d4')
    expect(d.damageBonus).toBe(3)
    expect(d.canMelee).toBe(true)
    expect(d.canRanged).toBe(true) // thrown 20/60
  })

  it('carries a second (off-hand) Dagger and NO Shortsword/Shortbow (matches the sheet)', () => {
    expect(ERVID_HAINE.attacks.some((a) => a.name === 'Dagger (Off-Hand)')).toBe(true)
    expect(ERVID_HAINE.attacks.some((a) => /Shortsword|Shortbow/.test(a.name))).toBe(false)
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

  it('models cantrips as attack-spells: Fire Bolt +3 (INT), WIS cantrips +4', () => {
    const firebolt = VAL.spells!.find((s) => s.name === 'Fire Bolt')!
    expect(firebolt.kind).toBe('attack')
    if (firebolt.kind === 'attack') {
      expect(firebolt.toHit).toBe(3)
      expect(firebolt.damageDice).toBe('1d10')
    }
    const spray = VAL.spells!.find((s) => s.name === 'Poison Spray')!
    expect(spray.kind).toBe('attack')
    if (spray.kind === 'attack') expect(spray.toHit).toBe(4)
  })

  it('models save-spells: Thunderwave (CON) and Entangle (STR → Restrained)', () => {
    const tw = VAL.spells!.find((s) => s.name === 'Thunderwave')!
    expect(tw.kind).toBe('save')
    if (tw.kind === 'save') expect(tw.saveAbility).toBe('con')

    const ent = VAL.spells!.find((s) => s.name === 'Entangle')!
    expect(ent.kind).toBe('save')
    if (ent.kind === 'save') {
      expect(ent.saveAbility).toBe('str')
      expect(ent.onFailCondition).toBe('restrained')
    }
  })

  it('has a spell save DC of 12 (8 + prof 2 + WIS 2)', () => {
    expect(VAL.spellSaveDC).toBe(12)
  })

  it('has a Breath Weapon feature-action (DEX save DC 12, 1d10 poison, 15-ft line)', () => {
    const bw = VAL.features!.find((f) => /breath weapon/i.test(f.name))!
    expect(bw.action).toBeDefined()
    expect(bw.action?.saveAbility).toBe('dex')
    expect(bw.action?.dc).toBe(12)
    expect(bw.action?.damageDice).toBe('1d10')
    expect(bw.action?.area).toMatch(/line/i)
  })

  it('applies poison resistance mechanically (damageResistances)', () => {
    expect(VAL.damageResistances).toEqual(['poison'])
  })

  it('flags poison resistance on-hit end to end (record → combatant → composeDamage)', () => {
    const [val] = expandRoster({ name: 'x', enemies: [], party: [VAL] })
    const poisonBite: Attack = {
      name: 'Poison Bite', toHit: 4, dice: '1d6', damageBonus: 0, damageType: 'poison',
      reach: 5, range: null, canMelee: true, canRanged: false, desc: '',
    }
    const onHit = composeDamage(poisonBite, val)
    expect(onHit.modifiers.some((m) => m.kind === 'resistance' && m.type === 'poison')).toBe(true)
    expect(onHit.modifiers[0].instruction).toMatch(/resists poison/i)
  })

  it('keeps Shillelagh as a weapon attack (1d8 + 2, melee)', () => {
    const sh = VAL.attacks.find((a) => a.name === 'Shillelagh')!
    expect(sh.canMelee).toBe(true)
    expect(sh.damageBonus).toBe(2)
  })

  it('has the Sickle from her inventory (1d4 + 2 slashing, STR)', () => {
    const sickle = VAL.attacks.find((a) => a.name === 'Sickle')!
    expect(sickle).toBeDefined()
    expect(sickle.dice).toBe('1d4')
    expect(sickle.damageBonus).toBe(2)
    expect(sickle.damageType).toBe('slashing')
    expect(sickle.toHit).toBe(4)
  })

})

describe('Rondez — verified transcription (Cleric, first save-cantrip)', () => {
  it('has the core stats from the sheet', () => {
    expect(RONDEZ.ac).toBe(9)
    expect(RONDEZ.hpMax).toBe(9)
    expect(RONDEZ.saves).toEqual({ str: 2, dex: -1, con: 1, int: 0, wis: 4, cha: 2 })
    expect(RONDEZ.spellSaveDC).toBe(12)
  })

  it('models Sacred Flame as a DEX save-cantrip and Thorn Whip as an attack', () => {
    const sf = RONDEZ.spells!.find((s) => s.name === 'Sacred Flame')!
    expect(sf.kind).toBe('save')
    if (sf.kind === 'save') expect(sf.saveAbility).toBe('dex')
    const tw = RONDEZ.spells!.find((s) => s.name === 'Thorn Whip')!
    expect(tw.kind).toBe('attack')
    if (tw.kind === 'attack') expect(tw.toHit).toBe(4)
  })

  it('has Channel Divinity: Turn Undead as a WIS-save feature-action (DC 12, frightened)', () => {
    const td = RONDEZ.features!.find((f) => /turn undead/i.test(f.name))!
    expect(td.action).toBeDefined()
    expect(td.action?.saveAbility).toBe('wis')
    expect(td.action?.dc).toBe(12)
    expect(td.action?.onFailCondition).toBe('frightened')
    expect(td.action?.area).toMatch(/30 ft/i)
  })

  it('models Healing Word as the heal spell (2d4 + 2), not Cure Wounds (matches the sheet)', () => {
    expect(RONDEZ.spells!.some((s) => s.name === 'Cure Wounds')).toBe(false)
    const hw = RONDEZ.spells!.find((s) => s.name === 'Healing Word')!
    expect(hw.kind).toBe('heal')
    if (hw.kind === 'heal') {
      expect(hw.healDice).toBe('2d4')
      expect(hw.healBonus).toBe(2)
    }
  })
})

describe('Kekha — verified transcription (Barbarian, pure martial)', () => {
  it('has the core stats from the sheet (STR/CON +5 saves)', () => {
    expect(KEKHA.ac).toBe(14)
    expect(KEKHA.hpMax).toBe(15)
    expect(KEKHA.saves).toEqual({ str: 5, dex: 1, con: 5, int: -1, wis: 1, cha: 0 })
    expect(KEKHA.spells).toBeUndefined() // no spells
  })

  it('models the Greataxe (1d12+3) and thrown Handaxe (both modes)', () => {
    const axe = KEKHA.attacks.find((a) => a.name === 'Greataxe')!
    expect(axe.dice).toBe('1d12')
    expect(axe.damageBonus).toBe(3)
    const hand = KEKHA.attacks.find((a) => a.name === 'Handaxe')!
    expect(hand.canMelee).toBe(true)
    expect(hand.canRanged).toBe(true)
  })

  it('off-hand handaxe adds no ability mod to damage', () => {
    const off = KEKHA.attacks.find((a) => a.name === 'Handaxe (Off-Hand)')!
    expect(off.damageBonus).toBe(0)
    expect(off.toHit).toBe(5)
  })

  it('Reckless Attack auto-expires at the start of the barbarian\'s next turn; Rage does not', () => {
    const reckless = KEKHA.features!.find((f) => f.name === 'Reckless Attack')!
    expect(reckless.toggleable).toBe(true)
    expect(reckless.expiresStartOfNextTurn).toBe(true)
    const rage = KEKHA.features!.find((f) => f.name === 'Rage')!
    expect(rage.toggleable).toBe(true)
    expect(rage.expiresStartOfNextTurn).toBeUndefined() // lasts a minute — stays manual
  })
})

describe('seeding imported PCs into the store', () => {
  beforeEach(async () => {
    await clearParty()
  })

  it('persists all imported PCs and reloads them', async () => {
    await savePCs(IMPORTED_PCS, { source: 'roll20-pdf', now: 1 })
    const loaded = await listPCs()
    expect(loaded.map((p) => p.name)).toEqual(
      expect.arrayContaining(['Ervid Haine', 'Val', 'Rondez the Green Mage', 'Kekha Stormleaper']),
    )
    expect(loaded.find((p) => p.name === 'Ervid Haine')?.attacks.length).toBe(4)
    // Val: 4 weapon attacks (Shillelagh, Sickle, Quarterstaff, Oil) + 6 spells.
    const val = loaded.find((p) => p.name === 'Val')!
    expect(val.attacks.length).toBe(4)
    expect(val.spells?.length).toBe(6)
    expect(val.spellSaveDC).toBe(12)
  })
})
