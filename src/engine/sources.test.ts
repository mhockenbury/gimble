import { describe, it, expect } from 'vitest'
import { actorAttackSources, targetAttackSources } from './sources'
import { netAdvantage } from './netAdvantage'

describe('actorAttackSources — conditions on the attacker', () => {
  it('poisoned attacker => disadvantage on its attacks (non-relational)', () => {
    const { sources, caveats } = actorAttackSources(['poisoned'])
    expect(sources).toHaveLength(1)
    expect(sources[0].dir).toBe('dis')
    expect(sources[0].reason).toMatch(/poisoned/i)
    expect(caveats).toEqual([])
  })

  it('invisible attacker => advantage on its attacks', () => {
    const { sources } = actorAttackSources(['invisible'])
    expect(sources[0]).toMatchObject({ dir: 'adv' })
  })

  it('no relevant conditions => no sources', () => {
    expect(actorAttackSources(['charmed', 'deafened']).sources).toEqual([])
  })

  it('ignores free-form tags', () => {
    expect(actorAttackSources(['hidden']).sources).toEqual([])
  })

  describe('relational conditions => caveat, NOT a definitive source', () => {
    it('grappled: no auto-disadvantage; surfaces a "except vs grappler" caveat', () => {
      const { sources, caveats } = actorAttackSources(['grappled'])
      expect(sources).toEqual([]) // NOT applied — depends on the target
      expect(caveats.join(' ')).toMatch(/grappl/i)
    })

    it('frightened: no auto-disadvantage; surfaces a "source in sight" caveat', () => {
      const { sources, caveats } = actorAttackSources(['frightened'])
      expect(sources).toEqual([])
      expect(caveats.join(' ')).toMatch(/see|sight/i)
    })
  })
})

describe('targetAttackSources — conditions on the defender', () => {
  it('restrained target => advantage to attacker', () => {
    const s = targetAttackSources(['restrained'], { isMelee: true, within5ft: true })
    expect(s[0]).toMatchObject({ dir: 'adv' })
    expect(s[0].reason).toMatch(/restrained/i)
  })

  it('invisible target => disadvantage to attacker', () => {
    const s = targetAttackSources(['invisible'], { isMelee: true, within5ft: true })
    expect(s[0]).toMatchObject({ dir: 'dis' })
  })

  describe('prone — the range fork', () => {
    it('melee within 5ft => advantage', () => {
      const s = targetAttackSources(['prone'], { isMelee: true, within5ft: true })
      expect(s[0].dir).toBe('adv')
      expect(s[0].reason).toMatch(/within 5/i)
    })

    it('ranged / not adjacent => disadvantage', () => {
      const s = targetAttackSources(['prone'], { isMelee: true, within5ft: false })
      expect(s[0].dir).toBe('dis')
      expect(s[0].reason).toMatch(/range/i)
    })
  })

  describe('unconscious — grants Prone, so the geometry fork applies (RAW)', () => {
    it('melee within 5ft => advantage (Unconscious adv + Prone adv both point the same way)', () => {
      const s = targetAttackSources(['unconscious'], { isMelee: true, within5ft: true })
      expect(s.every((x) => x.dir === 'adv')).toBe(true)
      expect(netAdvantage(s)).toBe('advantage')
    })

    it('at RANGE => NORMAL: Unconscious advantage + Prone ranged disadvantage CANCEL', () => {
      // RAW (verified vs 2024 glossary): Unconscious grants Prone; Prone gives ranged
      // attackers disadvantage; advantage and disadvantage on one roll cancel.
      const s = targetAttackSources(['unconscious'], { isMelee: false, within5ft: false })
      const dirs = s.map((x) => x.dir)
      expect(dirs).toContain('adv') // from Unconscious
      expect(dirs).toContain('dis') // from Prone at range
      expect(netAdvantage(s)).toBe('normal')
    })
  })

  it('lone Prone at range still gives disadvantage', () => {
    const s = targetAttackSources(['prone'], { isMelee: false, within5ft: false })
    expect(netAdvantage(s)).toBe('disadvantage')
  })
})
