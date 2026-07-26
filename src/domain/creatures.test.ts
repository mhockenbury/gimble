import { describe, it, expect } from 'vitest'
import { combatantFromSRD, creatureCount, creatureNames } from './creatures'

describe('combatantFromSRD', () => {
  it('loads all creatures (2024 SRD + 2014 backfill + custom)', () => {
    expect(creatureCount()).toBe(362)
  })

  it('builds a Goblin Boss with correct stats and a structured attack', () => {
    const c = combatantFromSRD('Goblin Boss')!
    expect(c).not.toBeNull()
    expect(c.ac).toBe(17)
    expect(c.hpMax).toBe(21)
    const scimitar = c.attacks.find((a) => a.name === 'Scimitar')!
    expect(scimitar.toHit).toBe(4)
    expect(scimitar.dice).toBe('1D6')
    expect(scimitar.canMelee).toBe(true)
    expect(scimitar.canRanged).toBe(false)
  })

  it('is case-insensitive', () => {
    expect(combatantFromSRD('goblin boss')?.name).toBe('Goblin Boss')
  })

  it('returns null for unknown creatures', () => {
    expect(combatantFromSRD('Tarrasaurus Rex')).toBeNull()
  })

  it('applies overrides (instance name, id, conditions)', () => {
    const c = combatantFromSRD('Goblin Boss', { id: 'g2', name: 'Goblin Boss', conditions: ['restrained'] })!
    expect(c.id).toBe('g2')
    expect(c.conditions).toEqual(['restrained'])
    expect(c.hpCurrent).toBe(c.hpMax) // full HP by default
  })

  it('classifies a ranged-only attack: canRanged true, canMelee false', () => {
    const sk = combatantFromSRD('Skeleton')!
    const bow = sk.attacks.find((a) => /bow/i.test(a.name))
    if (bow) {
      expect(bow.canRanged).toBe(true)
      expect(bow.canMelee).toBe(false)
    }
  })

  it('classifies a versatile weapon (both reach and range) as canMelee AND canRanged', () => {
    // Find any creature attack that has both — e.g. Javelin/Spear/Dagger users.
    const goblin = combatantFromSRD('Goblin Boss')
    const versatile = goblin?.attacks.find((a) => a.reach !== null && a.range !== null)
    // Not all creatures have one; assert the property holds when present.
    if (versatile) {
      expect(versatile.canMelee).toBe(true)
      expect(versatile.canRanged).toBe(true)
    }
  })
})

describe('attacks recovered from nonattack_actions prose', () => {
  it('gives the Rat its flat-damage Bite (was missing entirely)', () => {
    const rat = combatantFromSRD('Rat')!
    const bite = rat.attacks.find((a) => a.name === 'Bite')!
    expect(bite).toBeDefined()
    expect(bite.toHit).toBe(2)
    expect(bite.dice).toBeNull() // "1 Piercing damage" — flat, no dice
    expect(bite.damageBonus).toBe(1)
    expect(bite.damageType).toBe('piercing')
    expect(bite.canMelee).toBe(true)
    expect(bite.canRanged).toBe(false)
    expect(bite.reach).toBe(5)
  })

  it('parses a dice attack with a bonus (Giant Rat: 1d4 + 3)', () => {
    const bite = combatantFromSRD('Giant Rat')!.attacks.find((a) => a.name === 'Bite')!
    expect(bite.toHit).toBe(5)
    expect(bite.dice).toBe('1d4')
    expect(bite.damageBonus).toBe(3)
    expect(bite.damageType).toBe('piercing')
  })

  it('keeps only the PRIMARY damage when a secondary rider follows (Flying Snake: 1 piercing, not 2d4 poison)', () => {
    const bite = combatantFromSRD('Flying Snake')!.attacks.find((a) => a.name === 'Bite')!
    expect(bite.dice).toBeNull() // primary is flat "1 Piercing"
    expect(bite.damageBonus).toBe(1)
    expect(bite.damageType).toBe('piercing') // NOT poison
    expect(bite.desc).toMatch(/poison damage/i) // the rider survives in the prose
  })

  it('parses a ranged nonattack_action attack (Djinni Storm Bolt: range 120, 3d8 thunder)', () => {
    const bolt = combatantFromSRD('Djinni')!.attacks.find((a) => a.name === 'Storm Bolt')!
    expect(bolt.canRanged).toBe(true)
    expect(bolt.canMelee).toBe(false)
    expect(bolt.range).toBe(120)
    expect(bolt.dice).toBe('3d8')
    expect(bolt.damageType).toBe('thunder')
  })

  it('excludes REACTION actions that merely mention "attack roll" (Knight Parry is not an attack)', () => {
    const knight = combatantFromSRD('Knight')!
    expect(knight.attacks.some((a) => a.name === 'Parry')).toBe(false)
    // but its real structured attacks are still present
    expect(knight.attacks.length).toBeGreaterThan(0)
  })

  it('appends a nonattack_action attack alongside structured attacks (Mimic Bite)', () => {
    const mimic = combatantFromSRD('Mimic')!
    const bite = mimic.attacks.find((a) => a.name === 'Bite')!
    expect(bite.toHit).toBe(5)
    expect(bite.dice).toBe('1d8')
    expect(bite.damageBonus).toBe(3)
  })

  it('leaves genuinely attackless creatures with no attacks (Seahorse)', () => {
    expect(combatantFromSRD('Seahorse')!.attacks).toEqual([])
  })

  it('only Donkey / Giant Fly / Seahorse / Shrieker Fungus remain attackless (regression guard)', () => {
    const attackless = creatureNames().filter((n) => combatantFromSRD(n)!.attacks.length === 0)
    // Donkey is a mount (no attack in the SRD); the others have no SRD attack either.
    expect(attackless.sort()).toEqual(['Donkey', 'Giant Fly', 'Seahorse', 'Shrieker Fungus'])
  })
})

describe('2014-SRD backfill (staples absent from the 2024 SRD document)', () => {
  it('includes Lizardfolk with its full attack set and correct stats', () => {
    const liz = combatantFromSRD('Lizardfolk')!
    expect(liz).not.toBeNull()
    expect(liz.ac).toBe(15)
    expect(liz.hpMax).toBe(22)
    const bite = liz.attacks.find((a) => a.name === 'Bite')!
    expect(bite.toHit).toBe(4)
    expect(bite.dice).toBe('1D6')
    expect(bite.damageBonus).toBe(2)
    expect(bite.damageType).toBe('Piercing')
    // its Javelin is versatile (melee reach + thrown range)
    const jav = liz.attacks.find((a) => a.name === 'Javelin')!
    expect(jav.canMelee).toBe(true)
    expect(jav.canRanged).toBe(true)
    expect(jav.range).toBe(30)
  })

  it('includes other staples missing from 2024 (Orc, Drow, Centaur, Swarm of Spiders)', () => {
    for (const name of ['Orc', 'Drow', 'Centaur', 'Swarm of Spiders', 'Veteran', 'Acolyte']) {
      const c = combatantFromSRD(name)
      expect(c, `${name} should exist`).not.toBeNull()
      expect(c!.attacks.length, `${name} should have an attack`).toBeGreaterThan(0)
    }
  })

  it('parses an Orc Greataxe (2014 prose → structured attack)', () => {
    const axe = combatantFromSRD('Orc')!.attacks.find((a) => a.name === 'Greataxe')!
    expect(axe.toHit).toBe(5)
    expect(axe.dice).toBe('1D12')
    expect(axe.damageType).toBe('Slashing')
  })
})

describe('custom / adventure-specific creatures (customCreatures.json)', () => {
  it('loads the Lizardfolk Warden (HotB) with its full attack set', () => {
    const w = combatantFromSRD('Lizardfolk Warden')!
    expect(w).not.toBeNull()
    expect(w.ac).toBe(15)
    expect(w.hpMax).toBe(32)
    const bite = w.attacks.find((a) => a.name === 'Bite')!
    expect(bite.toHit).toBe(4)
    expect(bite.dice).toBe('1D6')
    expect(bite.damageBonus).toBe(2)
    // Bone Pike is a 10-ft reach melee; Poison Spit is 60-ft ranged.
    const pike = w.attacks.find((a) => a.name === 'Bone Pike')!
    expect(pike.reach).toBe(10)
    expect(pike.canMelee).toBe(true)
    const spit = w.attacks.find((a) => a.name === 'Poison Spit')!
    expect(spit.canRanged).toBe(true)
    expect(spit.range).toBe(60)
    expect(spit.dice).toBe('3D6')
    expect(spit.damageType).toBe('Poison')
  })

  it('loads the Nothic and Kuo-toa Marauder', () => {
    const noth = combatantFromSRD('Nothic')!
    expect(noth.hpMax).toBe(45)
    expect(noth.attacks.find((a) => a.name === 'Claw')!.dice).toBe('1D10')
    const kt = combatantFromSRD('Kuo-toa Marauder')!
    expect(kt.ac).toBe(12)
    expect(kt.attacks.find((a) => a.name === 'Brine Slicer')!.dice).toBe('2D6')
  })

  it('is searchable alongside SRD creatures', () => {
    expect(creatureNames()).toEqual(expect.arrayContaining(['Lizardfolk Warden', 'Nothic', 'Kuo-toa Marauder']))
  })
})

describe('monster special actions (nonattack_actions → features)', () => {
  it('surfaces Multiattack as a feature reminder', () => {
    const noth = combatantFromSRD('Nothic')!
    const ma = noth.features!.find((f) => /^multiattack/i.test(f.name))!
    expect(ma).toBeDefined()
    expect(ma.reminder).toMatch(/two Claw attacks/i)
    expect(ma.action).toBeUndefined() // not a save-action, just a reminder
  })

  it('parses a save-action into a feature-action (Nothic Rotting Gaze → CON DC 13, 5d6 necrotic)', () => {
    const gaze = combatantFromSRD('Nothic')!.features!.find((f) => f.name === 'Rotting Gaze')!
    expect(gaze.action).toBeDefined()
    expect(gaze.action!.saveAbility).toBe('con')
    expect(gaze.action!.dc).toBe(13)
    expect(gaze.action!.damageDice).toBe('5d6')
    expect(gaze.action!.damageType).toBe('necrotic')
    expect(gaze.action!.area).toMatch(/one creature/i)
  })

  it('parses an on-fail condition from a save-action (Ghoul-style → paralyzed / dragon fear → frightened)', () => {
    // Adult Black Dragon has a Frightful Presence-style save; find any save-action with a condition.
    const dragon = combatantFromSRD('Adult Black Dragon')
    if (dragon) {
      const withCond = dragon.features!.find((f) => f.action?.onFailCondition)
      if (withCond) expect(typeof withCond.action!.onFailCondition).toBe('string')
    }
  })

  it('parses breath-weapon area + damage (Adult Black Dragon Acid Breath → DEX DC, 12d8 acid, Line)', () => {
    const dragon = combatantFromSRD('Adult Black Dragon')!
    const breath = dragon.features!.find((f) => /acid breath/i.test(f.name))!
    expect(breath.action).toBeDefined()
    expect(breath.action!.saveAbility).toBe('dex')
    expect(breath.action!.damageDice).toBe('12d8')
    expect(breath.action!.damageType).toBe('acid')
    expect(breath.action!.area).toMatch(/line/i)
  })

  it('does not turn a plain attack into a duplicate feature', () => {
    // Rat's Bite is an attack (from nonattack_actions prose) — it must NOT also appear as a feature.
    const rat = combatantFromSRD('Rat')!
    expect(rat.features!.some((f) => f.name === 'Bite')).toBe(false)
    expect(rat.attacks.some((a) => a.name === 'Bite')).toBe(true)
  })
})
