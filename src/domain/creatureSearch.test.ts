import { describe, it, expect } from 'vitest'
import { creatureNames, creatureExists, findCreatureNames } from './creatures'

describe('creature name helpers', () => {
  it('lists all creature names sorted', () => {
    const names = creatureNames()
    expect(names.length).toBe(359)
    const sorted = [...names].sort((a, b) => a.localeCompare(b))
    expect(names).toEqual(sorted)
  })

  it('finds a backfilled 2014 staple (Lizardfolk) via search', () => {
    expect(creatureExists('Lizardfolk')).toBe(true)
    expect(findCreatureNames('lizard')).toContain('Lizardfolk')
  })

  it('creatureExists is case-insensitive', () => {
    expect(creatureExists('Goblin Boss')).toBe(true)
    expect(creatureExists('goblin boss')).toBe(true)
    expect(creatureExists('Nonexistent Beast')).toBe(false)
  })

  describe('findCreatureNames', () => {
    it('returns [] for an empty query', () => {
      expect(findCreatureNames('')).toEqual([])
      expect(findCreatureNames('   ')).toEqual([])
    })

    it('finds by case-insensitive substring', () => {
      const r = findCreatureNames('goblin')
      expect(r.some((n) => /goblin/i.test(n))).toBe(true)
    })

    it('ranks prefix matches before mid-string matches', () => {
      // "Wolf" (prefix) should come before "Dire Wolf" (mid-string) for query "wolf".
      const r = findCreatureNames('wolf')
      const wolf = r.indexOf('Wolf')
      const dire = r.indexOf('Dire Wolf')
      if (wolf !== -1 && dire !== -1) expect(wolf).toBeLessThan(dire)
    })

    it('caps results at the limit', () => {
      expect(findCreatureNames('a', 5).length).toBeLessThanOrEqual(5)
    })
  })
})
