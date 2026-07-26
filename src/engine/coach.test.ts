import { describe, it, expect } from 'vitest'
import { buildCoachLines } from './coach'
import type { AdvSource, Ruling } from '../domain/types'

function ruling(over: Partial<Ruling> = {}): Ruling {
  return {
    headline: '1d20 + 7',
    advState: 'normal',
    beat: { label: 'AC 13', value: 13 },
    advSources: [],
    caveats: [],
    onHit: { damage: '1d6 + 4 piercing', modifiers: [] },
    coach: [],
    warnings: [],
    ...over,
  }
}

const adv = (reason: string): AdvSource => ({ dir: 'adv', reason })
const dis = (reason: string): AdvSource => ({ dir: 'dis', reason })

describe('buildCoachLines — advantage/disadvantage explanation', () => {
  it('explains advantage in plain language with the reason', () => {
    const lines = buildCoachLines(ruling({ advState: 'advantage', advSources: [adv('target is Restrained')] }))
    const text = lines.join(' ')
    expect(text).toMatch(/two d20s/i)
    expect(text).toMatch(/higher/i)
    expect(text).toMatch(/restrained/i)
  })

  it('explains disadvantage (keep the lower)', () => {
    const lines = buildCoachLines(ruling({ advState: 'disadvantage', advSources: [dis('target is Prone at range')] }))
    expect(lines.join(' ')).toMatch(/lower/i)
  })

  it('explains cancellation when both adv and dis are present but net is normal', () => {
    const lines = buildCoachLines(
      ruling({
        advState: 'normal',
        advSources: [adv('target is Restrained'), dis('you are Poisoned')],
      }),
    )
    const text = lines.join(' ')
    expect(text).toMatch(/cancel/i)
    expect(text).toMatch(/restrained/i)
    expect(text).toMatch(/poisoned/i)
    expect(text).toMatch(/one d20|single d20|normal/i)
  })

  it('says nothing about adv/dis when the roll is a plain normal with no sources', () => {
    const lines = buildCoachLines(ruling({ advState: 'normal', advSources: [] }))
    expect(lines.join(' ')).not.toMatch(/two d20s|cancel/i)
  })
})

describe('buildCoachLines — damage modifiers', () => {
  it('surfaces a resistance instruction as a coach line', () => {
    const lines = buildCoachLines(
      ruling({
        onHit: {
          damage: '1d6 + 4 fire',
          modifiers: [{ kind: 'resistance', type: 'fire', instruction: 'Goblin RESISTS fire — halve the total.' }],
        },
      }),
    )
    expect(lines.join(' ')).toMatch(/resist/i)
  })
})

describe('buildCoachLines — caveats & trust language', () => {
  it('passes engine caveats through as coach lines (confirm at table)', () => {
    const lines = buildCoachLines(ruling({ caveats: ['Frightened: only while you can see the source. Confirm.'] }))
    expect(lines.join(' ')).toMatch(/confirm/i)
  })

  it('nudges the geometry question when needed', () => {
    const lines = buildCoachLines(ruling({ needsGeometry: true, assumedInRange: true }))
    expect(lines.join(' ')).toMatch(/within 5 ft/i)
  })

  it('never uses definitive language for unverified relational effects', () => {
    // The whole point of the trust rule: no "you have disadvantage" when it's a caveat.
    const lines = buildCoachLines(ruling({ caveats: ['Grappled: except vs the grappler. Confirm the target.'] }))
    // A caveat line should read as conditional, not as a decided ruling.
    expect(lines.join(' ')).not.toMatch(/you (have|get) disadvantage/i)
  })
})
