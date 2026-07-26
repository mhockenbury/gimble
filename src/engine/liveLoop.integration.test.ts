/**
 * Full live-play-loop integration test — the MVP vertical slice end to end.
 *
 * Proves the pieces compose into the loop the design review defined:
 *   snapshot combat → adjudicate an attack → classify the reported d20 →
 *   build the damage event → apply it → derive updated HP → undo.
 *
 * If this scenario breaks, the core product loop is broken.
 */
import { describe, it, expect } from 'vitest'
import { combatantFromSRD } from '../domain/creatures'
import type { Attack, Combatant } from '../domain/types'
import type { ActiveCombat, CombatantSnapshot } from '../domain/combat'
import { adjudicateAttack } from './adjudicateAttack'
import { classifyAttack, buildDamageEvent } from './resolveAttack'
import { applyEvent, deriveState, undoLast } from './combatReducer'

const shortsword: Attack = {
  name: 'Shortsword',
  toHit: 7,
  dice: '1d6',
  damageBonus: 4,
  damageType: 'piercing',
  reach: 5,
  range: null,
  canMelee: true,
  canRanged: false,
  desc: 'Melee Attack Roll: +7. Hit: 1d6 + 4 piercing.',
}

function selaCombatant(): Combatant {
  return {
    id: 'sela',
    name: 'Sela',
    ac: 15,
    hpCurrent: 36,
    hpMax: 36,
    saves: { str: 0, dex: 5, con: 1, int: 2, wis: 1, cha: 2 },
    passivePerception: 14,
    conditions: [],
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    attacks: [shortsword],
    isPC: true,
    coaching: true,
  }
}

/** Snapshot a Combatant into a CombatantSnapshot (what combat-start will do). */
function snapshotOf(c: Combatant, initiative: number): CombatantSnapshot {
  return {
    instanceId: c.id,
    sourceRef: { kind: c.isPC ? 'pc' : 'srd', id: c.id },
    name: c.name,
    ac: c.ac,
    hpMax: c.hpMax,
    hpInitial: c.hpCurrent, // snapshot current HP — a PC may enter already damaged
    tempHPInitial: 0,
    saves: c.saves,
    passivePerception: c.passivePerception,
    attacks: c.attacks,
    damageResistances: c.damageResistances,
    damageImmunities: c.damageImmunities,
    damageVulnerabilities: c.damageVulnerabilities,
    coaching: c.coaching,
    initiative,
    turnOrder: 0,
    isPC: c.isPC,
    initialConditions: c.conditions.map((k) => ({ key: k })),
  }
}

describe('LIVE LOOP: Sela attacks a Restrained Goblin, hit, records damage, then undo', () => {
  it('runs the full loop and undo restores exact prior HP', () => {
    // --- setup: a 2-combatant fight, goblin starts Restrained ---
    const sela = selaCombatant()
    const goblinBase = combatantFromSRD('Goblin Boss', { id: 'goblin-1', name: 'Goblin' })!
    goblinBase.conditions = ['restrained']

    let combat: ActiveCombat = {
      id: 'fight-1',
      snapshots: [snapshotOf(sela, 19), snapshotOf(goblinBase, 12)],
      events: [],
    }

    const goblin = deriveState(combat).combatants.find((c) => c.name === 'Goblin')!
    const startHP = goblin.hpMax
    expect(goblin.conditions.map((c) => c.key)).toContain('restrained')

    // --- step 3-4: adjudicate Sela's shortsword vs the goblin ---
    // Rebuild the goblin as an adjudicator Combatant from its live snapshot conditions.
    const goblinForAdj: Combatant = { ...goblinBase, conditions: ['restrained'] }
    const ruling = adjudicateAttack(sela, shortsword, goblinForAdj)
    expect(ruling.advState).toBe('advantage') // Restrained target
    expect(ruling.beat?.value).toBe(goblinForAdj.ac)

    // --- step 5: DM reports a hit; enters rolled damage ---
    const resolution = classifyAttack(ruling, { total: 21 })
    expect(resolution.outcome).toBe('hit')
    expect(resolution.damageInstruction).toBe('1d6 + 4 piercing')

    const dmgEvent = buildDamageEvent('goblin-1', 7, { crit: false, damageType: 'piercing', id: 'd1' })
    combat = applyEvent(combat, dmgEvent)

    const afterHit = deriveState(combat).combatants.find((c) => c.instanceId === 'goblin-1')!
    expect(afterHit.hpCurrent).toBe(startHP - 7)

    // --- step 6: undo restores exact prior state ---
    combat = undoLast(combat)
    const afterUndo = deriveState(combat).combatants.find((c) => c.instanceId === 'goblin-1')!
    expect(afterUndo.hpCurrent).toBe(startHP)
  })

  it('a natural 20 crits and instructs rolling damage dice twice', () => {
    const sela = selaCombatant()
    const goblin = combatantFromSRD('Goblin Boss', { id: 'g', name: 'Goblin' })!
    const ruling = adjudicateAttack(sela, shortsword, goblin)
    const res = classifyAttack(ruling, { total: 9, natural: 20 })
    expect(res.crit).toBe(true)
    expect(res.critInstruction).toMatch(/twice/i)
  })
})
