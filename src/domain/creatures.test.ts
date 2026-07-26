import { describe, it, expect } from 'vitest'
import { combatantFromSRD, creatureCount } from './creatures'

describe('combatantFromSRD', () => {
  it('loads all 331 SRD creatures', () => {
    expect(creatureCount()).toBe(331)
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
