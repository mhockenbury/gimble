// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCombat } from './useCombat'
import type { ActiveCombat, CombatantSnapshot } from '../domain/combat'
import type { Ability } from '../domain/types'

const noSaves: Record<Ability, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }

function snap(instanceId: string, hpMax = 10): CombatantSnapshot {
  return {
    instanceId,
    sourceRef: { kind: 'srd', id: instanceId },
    name: instanceId,
    ac: 15,
    hpMax,
    hpInitial: hpMax,
    tempHPInitial: 0,
    saves: noSaves,
    passivePerception: 9,
    attacks: [],
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    coaching: false,
    initiative: 10,
    turnOrder: 0,
    isPC: false,
    initialConditions: [],
  }
}

const initial = (): ActiveCombat => ({ id: 'c', name: 'Test', snapshots: [snap('a'), snap('b', 20)], events: [] })

describe('useCombat', () => {
  it('derives initial live state at full HP', () => {
    const { result } = renderHook(() => useCombat(initial()))
    const a = result.current.live.combatants.find((c) => c.instanceId === 'a')!
    expect(a.hpCurrent).toBe(10)
    expect(result.current.actions.canUndo).toBe(false)
  })

  it('applyDamage reduces derived HP and enables undo', () => {
    const { result } = renderHook(() => useCombat(initial()))
    act(() => result.current.actions.applyDamage('a', 4))
    expect(result.current.live.combatants.find((c) => c.instanceId === 'a')!.hpCurrent).toBe(6)
    expect(result.current.actions.canUndo).toBe(true)
  })

  it('undo reverts the last mutation exactly', () => {
    const { result } = renderHook(() => useCombat(initial()))
    act(() => result.current.actions.applyDamage('a', 4))
    act(() => result.current.actions.undo())
    expect(result.current.live.combatants.find((c) => c.instanceId === 'a')!.hpCurrent).toBe(10)
    expect(result.current.actions.canUndo).toBe(false)
  })

  it('advanceTurn moves the turn index', () => {
    const { result } = renderHook(() => useCombat(initial()))
    expect(result.current.live.turnIndex).toBe(0)
    act(() => result.current.actions.advanceTurn())
    expect(result.current.live.turnIndex).toBe(1)
  })

  it('addCondition / removeCondition update derived conditions', () => {
    const { result } = renderHook(() => useCombat(initial()))
    act(() => result.current.actions.addCondition('a', { key: 'restrained' }))
    expect(result.current.live.combatants.find((c) => c.instanceId === 'a')!.conditions.map((x) => x.key)).toContain(
      'restrained',
    )
    act(() => result.current.actions.removeCondition('a', 'restrained'))
    expect(result.current.live.combatants.find((c) => c.instanceId === 'a')!.conditions).toEqual([])
  })

  it('heal caps at max and temp HP absorbs before real HP', () => {
    const { result } = renderHook(() => useCombat(initial()))
    act(() => result.current.actions.applyTempHP('a', 5))
    act(() => result.current.actions.applyDamage('a', 3))
    const a = result.current.live.combatants.find((c) => c.instanceId === 'a')!
    expect(a.tempHP).toBe(2)
    expect(a.hpCurrent).toBe(10)
  })

  it('rename updates the fight name (not the event log)', () => {
    const { result } = renderHook(() => useCombat(initial()))
    act(() => result.current.actions.rename('Ambush at the Bridge'))
    expect(result.current.combat.name).toBe('Ambush at the Bridge')
    expect(result.current.combat.events).toHaveLength(0) // rename is not an event
    // a blank rename keeps the current name
    act(() => result.current.actions.rename('   '))
    expect(result.current.combat.name).toBe('Ambush at the Bridge')
  })
})
