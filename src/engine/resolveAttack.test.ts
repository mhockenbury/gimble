import { describe, it, expect } from 'vitest'
import { classifyAttack, buildDamageEvent } from './resolveAttack'
import type { Ruling } from '../domain/types'

function ruling(over: Partial<Ruling> = {}): Ruling {
  return {
    headline: '1d20 + 7',
    advState: 'normal',
    beat: { label: 'AC 15', value: 15 },
    advSources: [],
    onHit: { damage: '1d6 + 4 piercing', modifiers: [] },
    caveats: [],
    coach: [],
    warnings: [],
    ...over,
  }
}

describe('classifyAttack — hit/miss/crit from a reported d20', () => {
  it('total >= AC is a hit', () => {
    expect(classifyAttack(ruling(), { total: 15 }).outcome).toBe('hit')
    expect(classifyAttack(ruling(), { total: 22 }).outcome).toBe('hit')
  })

  it('total < AC is a miss', () => {
    expect(classifyAttack(ruling(), { total: 14 }).outcome).toBe('miss')
  })

  it('natural 20 is always a hit AND a crit, regardless of AC', () => {
    const r = classifyAttack(ruling({ beat: { label: 'AC 30', value: 30 } }), { total: 8, natural: 20 })
    expect(r.outcome).toBe('hit')
    expect(r.crit).toBe(true)
  })

  it('natural 1 is always a miss, regardless of total', () => {
    const r = classifyAttack(ruling({ beat: { label: 'AC 5', value: 5 } }), { total: 25, natural: 1 })
    expect(r.outcome).toBe('miss')
    expect(r.crit).toBe(false)
  })

  it('flags a natural-1 miss as a fumble (critical miss), a normal miss is not', () => {
    const fumble = classifyAttack(ruling({ beat: { label: 'AC 15', value: 15 } }), { total: 6, natural: 1 })
    expect(fumble.outcome).toBe('miss')
    expect(fumble.fumble).toBe(true)
    const plainMiss = classifyAttack(ruling({ beat: { label: 'AC 15', value: 15 } }), { total: 8 })
    expect(plainMiss.outcome).toBe('miss')
    expect(plainMiss.fumble).toBe(false)
  })

  it('an auto-crit ruling (Unconscious in melee) crits on any hit', () => {
    const r = classifyAttack(ruling({ onHit: { damage: '1d6 + 4 piercing', modifiers: [], autoCritIfInRange: true } }), {
      total: 15,
    })
    expect(r.outcome).toBe('hit')
    expect(r.crit).toBe(true)
  })

  it('a miss never crits even under auto-crit', () => {
    const r = classifyAttack(ruling({ onHit: { damage: '1d6+4', modifiers: [], autoCritIfInRange: true } }), {
      total: 3,
    })
    expect(r.outcome).toBe('miss')
    expect(r.crit).toBe(false)
  })

  it('carries the damage instruction and any resistance modifiers on a hit', () => {
    const r = classifyAttack(
      ruling({
        onHit: {
          damage: '1d6 + 4 fire',
          modifiers: [{ kind: 'resistance', type: 'fire', instruction: 'Goblin RESISTS fire — halve.' }],
        },
      }),
      { total: 18 },
    )
    expect(r.damageInstruction).toBe('1d6 + 4 fire')
    expect(r.modifiers[0].kind).toBe('resistance')
  })

  it('a crit instructs rolling the damage dice twice', () => {
    const r = classifyAttack(ruling(), { total: 8, natural: 20 })
    expect(r.critInstruction).toMatch(/twice/i)
  })
})

describe('buildDamageEvent — reported physical damage -> a CombatEvent', () => {
  it('builds a damage event for the target with the entered total', () => {
    const e = buildDamageEvent('goblin-2', 9, { crit: false, damageType: 'piercing', id: 'x' })
    expect(e).toMatchObject({ t: 'damage', target: 'goblin-2', amount: 9, damageType: 'piercing', crit: false })
    expect(e.id).toBe('x')
  })

  it('flags crit on the event when the hit was a crit', () => {
    const e = buildDamageEvent('goblin-2', 14, { crit: true, id: 'y' })
    expect(e).toMatchObject({ t: 'damage', crit: true })
  })

  it('never applies resistance math itself — amount is exactly what the human entered', () => {
    // gimble states 'halve for resistance'; the DM enters the already-halved number.
    const e = buildDamageEvent('goblin-2', 3, { crit: false, id: 'z' })
    expect(e.amount).toBe(3)
  })
})
