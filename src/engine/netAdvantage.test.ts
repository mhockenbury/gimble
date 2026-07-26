import { describe, it, expect } from 'vitest'
import { netAdvantage } from './netAdvantage'
import type { AdvSource } from '../domain/types'

const adv = (reason = 'a'): AdvSource => ({ dir: 'adv', reason })
const dis = (reason = 'd'): AdvSource => ({ dir: 'dis', reason })

describe('netAdvantage — the 5e cancel rule', () => {
  it('no sources => normal', () => {
    expect(netAdvantage([])).toBe('normal')
  })

  it('advantage only => advantage', () => {
    expect(netAdvantage([adv()])).toBe('advantage')
  })

  it('disadvantage only => disadvantage', () => {
    expect(netAdvantage([dis()])).toBe('disadvantage')
  })

  it('any adv + any dis => normal (they cancel, never stack)', () => {
    expect(netAdvantage([adv(), dis()])).toBe('normal')
  })

  it('multiple advantages still just advantage (no stacking to 3 dice)', () => {
    expect(netAdvantage([adv('x'), adv('y'), adv('z')])).toBe('advantage')
  })

  it('multiple disadvantages still just disadvantage', () => {
    expect(netAdvantage([dis('x'), dis('y')])).toBe('disadvantage')
  })

  it('many of each still cancel to normal', () => {
    expect(netAdvantage([adv(), adv(), dis(), dis(), dis()])).toBe('normal')
  })
})
