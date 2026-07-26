import { describe, it, expect } from 'vitest'
import { concentrationCheckDC } from './concentration'

describe('concentrationCheckDC', () => {
  it('is 10 for small damage (half rounds below 10)', () => {
    expect(concentrationCheckDC(14)).toBe(10) // half = 7 → floor 10
    expect(concentrationCheckDC(1)).toBe(10)
    expect(concentrationCheckDC(20)).toBe(10) // half = 10
  })

  it('is half the damage when that exceeds 10', () => {
    expect(concentrationCheckDC(24)).toBe(12)
    expect(concentrationCheckDC(30)).toBe(15)
  })

  it('rounds the half down', () => {
    expect(concentrationCheckDC(25)).toBe(12) // 12.5 → 12
    expect(concentrationCheckDC(23)).toBe(11) // 11.5 → 11
  })

  it('treats 0 or negative as DC 10 (no meaningful check)', () => {
    expect(concentrationCheckDC(0)).toBe(10)
    expect(concentrationCheckDC(-5)).toBe(10)
  })
})
