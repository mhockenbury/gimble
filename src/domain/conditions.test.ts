import { describe, it, expect } from 'vitest'
import { getCondition, conditionKeys, expandConditions } from './conditions'

describe('condition table loader', () => {
  it('loads all 15 SRD 2024 conditions', () => {
    expect(conditionKeys()).toHaveLength(15)
  })

  it('is case-insensitive on lookup', () => {
    expect(getCondition('Restrained')?.key).toBe('restrained')
    expect(getCondition('RESTRAINED')?.key).toBe('restrained')
  })

  it('returns null for unknown / free-form tags', () => {
    expect(getCondition('hidden')).toBeNull()
    expect(getCondition('sneaking')).toBeNull()
  })

  it('maps restrained mechanics correctly', () => {
    const r = getCondition('restrained')!.effects
    expect(r.attacksBy).toBe('disadvantage')
    expect(r.attacksAgainst).toBe('advantage')
    expect(r.saveDisadvantage).toEqual(['dex'])
  })

  it('normalizes full ability names to short codes', () => {
    // JSON stores "strength"/"dexterity"; engine wants str/dex.
    const stunned = getCondition('stunned')!.effects
    expect(stunned.autoFailSaves).toEqual(['str', 'dex'])
  })

  it('flags incapacitating conditions (direct and granted)', () => {
    expect(getCondition('incapacitated')!.effects.isIncapacitating).toBe(true)
    expect(getCondition('stunned')!.effects.isIncapacitating).toBe(true) // grants it
    expect(getCondition('poisoned')!.effects.isIncapacitating).toBe(false)
  })

  it('flags geometry-dependent conditions', () => {
    expect(getCondition('prone')!.effects.geometryDependent).toBe(true)
    expect(getCondition('paralyzed')!.effects.geometryDependent).toBe(true)
    expect(getCondition('restrained')!.effects.geometryDependent).toBe(false)
  })

  it('records prone ranged override (adv within 5ft, dis at range)', () => {
    const p = getCondition('prone')!.effects
    expect(p.attacksAgainst).toBe('advantage')
    expect(p.attacksAgainstRangedOverride).toBe('disadvantage')
  })
})

describe('composite condition expansion', () => {
  it('unconscious expands to incapacitated + prone', () => {
    const expanded = expandConditions(['unconscious'])
    expect(expanded).toContain('unconscious')
    expect(expanded).toContain('incapacitated')
    expect(expanded).toContain('prone')
  })

  it('deduplicates when a granted condition is also listed', () => {
    const expanded = expandConditions(['unconscious', 'prone'])
    expect(expanded.filter((c) => c === 'prone')).toHaveLength(1)
  })

  it('drops free-form tags from mechanical expansion', () => {
    expect(expandConditions(['hidden', 'restrained'])).toEqual(['restrained'])
  })
})
