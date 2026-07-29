import { describe, it, expect } from 'vitest'
import { deriveState, applyEvent, undoLast } from './combatReducer'
import type { ActiveCombat, CombatantSnapshot, CombatEvent } from '../domain/combat'
import type { Ability } from '../domain/types'

const noSaves: Record<Ability, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }

function snap(over: Partial<CombatantSnapshot> = {}): CombatantSnapshot {
  const hpMax = over.hpMax ?? 10
  return {
    instanceId: over.instanceId ?? 'a',
    sourceRef: { kind: 'srd', id: 'goblin' },
    name: over.name ?? 'Goblin',
    ac: 15,
    hpMax,
    hpInitial: over.hpInitial ?? hpMax, // default: enter combat at full HP
    tempHPInitial: over.tempHPInitial ?? 0,
    saves: noSaves,
    passivePerception: 9,
    attacks: [],
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    coaching: false,
    initiative: over.initiative ?? 10,
    turnOrder: over.turnOrder ?? 0,
    isPC: over.isPC ?? false,
    initialConditions: over.initialConditions ?? [],
    ...over,
  }
}

function combat(snapshots: CombatantSnapshot[], events: CombatEvent[] = []): ActiveCombat {
  return { id: 'c1', name: 'Test Combat', snapshots, events }
}

// Distribute Omit over the union so each variant keeps its own fields (target, etc.).
type EventInput = CombatEvent extends infer E ? (E extends CombatEvent ? Omit<E, 'id'> : never) : never
let n = 0
const ev = (e: EventInput): CombatEvent => ({ id: `e${n++}`, ...e }) as CombatEvent

describe('deriveState — base derivation', () => {
  it('derives full-HP combatants sorted by initiative (desc)', () => {
    const c = combat([
      snap({ instanceId: 'a', name: 'Slow', initiative: 5 }),
      snap({ instanceId: 'b', name: 'Fast', initiative: 20 }),
    ])
    const s = deriveState(c)
    expect(s.combatants.map((x) => x.name)).toEqual(['Fast', 'Slow'])
    expect(s.combatants[0].hpCurrent).toBe(s.combatants[0].hpMax)
    expect(s.round).toBe(1)
    expect(s.turnIndex).toBe(0)
  })

  it('carries initial conditions into the derived state', () => {
    const c = combat([snap({ initialConditions: [{ key: 'restrained' }] })])
    expect(deriveState(c).combatants[0].conditions).toEqual([{ key: 'restrained' }])
  })

  it('breaks equal-initiative ties by turnOrder, not by name', () => {
    // Both at initiative 15; turnOrder decides. "Zeb" (turnOrder 0) must precede
    // "Abe" (turnOrder 1) despite alphabetical order suggesting otherwise.
    const c = combat([
      snap({ instanceId: 'z', name: 'Zeb', initiative: 15, turnOrder: 0 }),
      snap({ instanceId: 'a', name: 'Abe', initiative: 15, turnOrder: 1 }),
    ])
    expect(deriveState(c).combatants.map((x) => x.name)).toEqual(['Zeb', 'Abe'])
  })

  it('starts a combatant at its hpInitial, not always full HP', () => {
    // A PC who entered combat already damaged (23/36).
    const c = combat([snap({ instanceId: 'p', hpMax: 36, hpInitial: 23 })])
    expect(deriveState(c).combatants[0].hpCurrent).toBe(23)
  })

  it('honors tempHPInitial and a starting-at-zero combatant', () => {
    const c = combat([snap({ instanceId: 'a', hpMax: 10, hpInitial: 0, tempHPInitial: 4 })])
    const lc = deriveState(c).combatants[0]
    expect(lc.tempHP).toBe(4)
    expect(lc.isAtZeroHP).toBe(true)
  })
})

describe('damage & healing events', () => {
  it('damage reduces current HP', () => {
    const c = combat([snap({ instanceId: 'a', hpMax: 10 })], [ev({ t: 'damage', target: 'a', amount: 4 })])
    expect(deriveState(c).combatants[0].hpCurrent).toBe(6)
  })

  it('HP floors at 0 (never negative) and marks the combatant down', () => {
    const c = combat([snap({ instanceId: 'a', hpMax: 10 })], [ev({ t: 'damage', target: 'a', amount: 99 })])
    const lc = deriveState(c).combatants[0]
    expect(lc.hpCurrent).toBe(0)
    expect(lc.isAtZeroHP).toBe(true)
  })

  it('healing restores HP but not above max', () => {
    const c = combat(
      [snap({ instanceId: 'a', hpMax: 10 })],
      [ev({ t: 'damage', target: 'a', amount: 8 }), ev({ t: 'heal', target: 'a', amount: 20 })],
    )
    expect(deriveState(c).combatants[0].hpCurrent).toBe(10)
  })

  it('healing from 0 clears the down flag', () => {
    const c = combat(
      [snap({ instanceId: 'a', hpMax: 10 })],
      [ev({ t: 'damage', target: 'a', amount: 10 }), ev({ t: 'heal', target: 'a', amount: 5 })],
    )
    const lc = deriveState(c).combatants[0]
    expect(lc.hpCurrent).toBe(5)
    expect(lc.isAtZeroHP).toBe(false)
  })
})

describe('0-HP handling', () => {
  it('a monster at 0 HP is dead (out of the fight), not down', () => {
    const c = combat([snap({ instanceId: 'g', hpMax: 7, isPC: false })], [ev({ t: 'damage', target: 'g', amount: 9 })])
    const lc = deriveState(c).combatants[0]
    expect(lc.isDead).toBe(true)
    expect(lc.isDown).toBe(false)
  })

  it('a PC at 0 HP is down (Unconscious + Prone), not dead', () => {
    const c = combat([snap({ instanceId: 'p', hpMax: 20, isPC: true })], [ev({ t: 'damage', target: 'p', amount: 25 })])
    const lc = deriveState(c).combatants[0]
    expect(lc.isDown).toBe(true)
    expect(lc.isDead).toBe(false)
    expect(lc.conditions.map((x) => x.key)).toEqual(expect.arrayContaining(['unconscious', 'prone']))
  })

  it('healing a downed PC clears the down state and its auto conditions', () => {
    const c = combat(
      [snap({ instanceId: 'p', hpMax: 20, isPC: true })],
      [ev({ t: 'damage', target: 'p', amount: 25 }), ev({ t: 'heal', target: 'p', amount: 4 })],
    )
    const lc = deriveState(c).combatants[0]
    expect(lc.isDown).toBe(false)
    expect(lc.conditions.map((x) => x.key)).not.toContain('unconscious')
  })

  it('does not duplicate Prone if the PC was already Prone', () => {
    const c = combat(
      [snap({ instanceId: 'p', hpMax: 20, isPC: true, initialConditions: [{ key: 'prone' }] })],
      [ev({ t: 'damage', target: 'p', amount: 25 })],
    )
    const lc = deriveState(c).combatants[0]
    expect(lc.conditions.filter((x) => x.key === 'prone')).toHaveLength(1)
  })
})

describe('temporary HP', () => {
  it('absorbs damage before real HP', () => {
    const c = combat(
      [snap({ instanceId: 'a', hpMax: 10 })],
      [ev({ t: 'temp-hp', target: 'a', amount: 5 }), ev({ t: 'damage', target: 'a', amount: 3 })],
    )
    const lc = deriveState(c).combatants[0]
    expect(lc.tempHP).toBe(2)
    expect(lc.hpCurrent).toBe(10) // real HP untouched
  })

  it('overflow damage past temp HP hits real HP', () => {
    const c = combat(
      [snap({ instanceId: 'a', hpMax: 10 })],
      [ev({ t: 'temp-hp', target: 'a', amount: 5 }), ev({ t: 'damage', target: 'a', amount: 8 })],
    )
    const lc = deriveState(c).combatants[0]
    expect(lc.tempHP).toBe(0)
    expect(lc.hpCurrent).toBe(7) // 3 overflow
  })

  it('temp HP replaces rather than stacks (takes the higher)', () => {
    const c = combat(
      [snap({ instanceId: 'a', hpMax: 10 })],
      [ev({ t: 'temp-hp', target: 'a', amount: 5 }), ev({ t: 'temp-hp', target: 'a', amount: 8 })],
    )
    expect(deriveState(c).combatants[0].tempHP).toBe(8)
  })

  it('a lower new temp-HP grant does not replace a higher one', () => {
    const c = combat(
      [snap({ instanceId: 'a', hpMax: 10 })],
      [ev({ t: 'temp-hp', target: 'a', amount: 8 }), ev({ t: 'temp-hp', target: 'a', amount: 5 })],
    )
    expect(deriveState(c).combatants[0].tempHP).toBe(8)
  })
})

describe('condition events', () => {
  it('adds and removes conditions', () => {
    const c = combat(
      [snap({ instanceId: 'a' })],
      [
        ev({ t: 'condition-add', target: 'a', condition: { key: 'poisoned' } }),
        ev({ t: 'condition-add', target: 'a', condition: { key: 'prone' } }),
        ev({ t: 'condition-remove', target: 'a', key: 'poisoned' }),
      ],
    )
    expect(deriveState(c).combatants[0].conditions.map((x) => x.key)).toEqual(['prone'])
  })

  it('does not duplicate an already-present condition', () => {
    const c = combat(
      [snap({ instanceId: 'a', initialConditions: [{ key: 'prone' }] })],
      [ev({ t: 'condition-add', target: 'a', condition: { key: 'prone' } })],
    )
    expect(deriveState(c).combatants[0].conditions.filter((x) => x.key === 'prone')).toHaveLength(1)
  })
})

describe('turn & round advancement', () => {
  it('advances the turn index across combatants', () => {
    const c = combat(
      [snap({ instanceId: 'a', initiative: 20 }), snap({ instanceId: 'b', initiative: 10 })],
      [ev({ t: 'turn-advance' })],
    )
    const s = deriveState(c)
    expect(s.turnIndex).toBe(1)
    expect(s.round).toBe(1)
  })

  it('wraps to the next round after the last combatant', () => {
    const c = combat(
      [snap({ instanceId: 'a', initiative: 20 }), snap({ instanceId: 'b', initiative: 10 })],
      [ev({ t: 'turn-advance' }), ev({ t: 'turn-advance' })],
    )
    const s = deriveState(c)
    expect(s.turnIndex).toBe(0)
    expect(s.round).toBe(2)
  })
})

describe('applyEvent / undoLast — the undo property', () => {
  it('applyEvent appends without mutating the original', () => {
    const c = combat([snap({ instanceId: 'a' })])
    const c2 = applyEvent(c, ev({ t: 'damage', target: 'a', amount: 3 }))
    expect(c.events).toHaveLength(0) // original untouched
    expect(c2.events).toHaveLength(1)
  })

  it('undoLast removes the last event; state matches never-having-applied-it', () => {
    const base = combat([snap({ instanceId: 'a', hpMax: 10 })])
    const damaged = applyEvent(base, ev({ t: 'damage', target: 'a', amount: 4 }))
    const undone = undoLast(damaged)
    expect(deriveState(undone).combatants[0].hpCurrent).toBe(10)
    expect(deriveState(undone)).toEqual(deriveState(base))
  })

  it('undo is exact across a sequence (pop + re-reduce)', () => {
    let c = combat([snap({ instanceId: 'a', hpMax: 20 })])
    c = applyEvent(c, ev({ t: 'damage', target: 'a', amount: 5 }))
    const snapshot = deriveState(c) // HP 15
    c = applyEvent(c, ev({ t: 'damage', target: 'a', amount: 7 })) // HP 8
    c = applyEvent(c, ev({ t: 'heal', target: 'a', amount: 2 })) // HP 10
    c = undoLast(undoLast(c)) // back to HP 15
    expect(deriveState(c)).toEqual(snapshot)
  })

  it('undoLast on an empty log is a no-op', () => {
    const base = combat([snap({ instanceId: 'a' })])
    expect(undoLast(base).events).toHaveLength(0)
  })
})

describe('deriveState — condition duration expiry (turn-boundary)', () => {
  // Two combatants: Fast (init 20) goes first (turnIndex 0), Slow (init 5) second.
  const two = () => [
    snap({ instanceId: 'fast', name: 'Fast', initiative: 20 }),
    snap({ instanceId: 'slow', name: 'Slow', initiative: 5 }),
  ]
  const conds = (c: ReturnType<typeof deriveState>, id: string) =>
    c.combatants.find((x) => x.instanceId === id)!.conditions.map((k) => k.key)

  it('start-of-turn: expires when the owner\'s turn comes back around, not before', () => {
    // Restrained on Fast, ends at the start of Fast's next turn.
    const restrain = ev({
      t: 'condition-add', target: 'fast',
      condition: { key: 'restrained', expiry: { kind: 'start-of-turn', ownerInstanceId: 'fast' } },
    })
    // t=0: Fast's turn (condition applied). Still present.
    let c = combat(two(), [restrain])
    expect(conds(deriveState(c), 'fast')).toContain('restrained')
    // One advance → Slow's turn. Fast's start-of-turn hasn't come around yet.
    c = { ...c, events: [...c.events, ev({ t: 'turn-advance' })] }
    expect(conds(deriveState(c), 'fast')).toContain('restrained')
    // Second advance → back to Fast (start of Fast's turn) → expires.
    c = { ...c, events: [...c.events, ev({ t: 'turn-advance' })] }
    expect(conds(deriveState(c), 'fast')).not.toContain('restrained')
  })

  it('end-of-turn: expires at the end of the owner\'s current turn (next advance)', () => {
    const mark = ev({
      t: 'condition-add', target: 'fast',
      condition: { key: 'blessed', isFreeform: true, expiry: { kind: 'end-of-turn', ownerInstanceId: 'fast' } },
    })
    let c = combat(two(), [mark])
    expect(conds(deriveState(c), 'fast')).toContain('blessed')
    // One advance ends Fast's turn → end-of-turn fires immediately.
    c = { ...c, events: [...c.events, ev({ t: 'turn-advance' })] }
    expect(conds(deriveState(c), 'fast')).not.toContain('blessed')
  })

  it('expiry is derived, so undo re-adds the condition', () => {
    const restrain = ev({
      t: 'condition-add', target: 'fast',
      condition: { key: 'restrained', expiry: { kind: 'end-of-turn', ownerInstanceId: 'fast' } },
    })
    let c = combat(two(), [restrain, ev({ t: 'turn-advance' })])
    expect(conds(deriveState(c), 'fast')).not.toContain('restrained')
    c = undoLast(c) // drop the turn-advance
    expect(conds(deriveState(c), 'fast')).toContain('restrained')
  })

  it('only expires the owner\'s conditions, not another combatant\'s same-kind expiry', () => {
    const c = combat(two(), [
      ev({ t: 'condition-add', target: 'fast', condition: { key: 'restrained', expiry: { kind: 'start-of-turn', ownerInstanceId: 'fast' } } }),
      ev({ t: 'condition-add', target: 'slow', condition: { key: 'restrained', expiry: { kind: 'start-of-turn', ownerInstanceId: 'slow' } } }),
      ev({ t: 'turn-advance' }), // → Slow's turn starts: Slow's restrained expires, Fast's stays
    ])
    const s = deriveState(c)
    expect(conds(s, 'fast')).toContain('restrained')
    expect(conds(s, 'slow')).not.toContain('restrained')
  })

  it('indefinite / no-expiry conditions never auto-expire', () => {
    const c = combat(two(), [
      ev({ t: 'condition-add', target: 'fast', condition: { key: 'prone' } }),
      ev({ t: 'turn-advance' }), ev({ t: 'turn-advance' }), ev({ t: 'turn-advance' }),
    ])
    expect(conds(deriveState(c), 'fast')).toContain('prone')
  })

  it('Reckless Attack (start-of-turn, keyed to the barbarian) survives an intervening enemy turn, then clears when the barbarian comes back up — RAW timing', () => {
    // Turn order: Barb (init 20) → Enemy (init 5). Barb toggles Reckless on its turn.
    const three = [
      snap({ instanceId: 'barb', name: 'Barb', initiative: 20 }),
      snap({ instanceId: 'enemy', name: 'Enemy', initiative: 5 }),
    ]
    const toggle = ev({
      t: 'condition-add', target: 'barb',
      condition: { key: 'Reckless Attack', isFreeform: true, expiry: { kind: 'start-of-turn', ownerInstanceId: 'barb' } },
    })
    // t=0: Barb's turn — reckless on (enemies get advantage this round).
    let c = combat(three, [toggle])
    expect(conds(deriveState(c), 'barb')).toContain('Reckless Attack')
    // advance → Enemy's turn: the tag MUST still be present (advantage against Barb holds).
    c = { ...c, events: [...c.events, ev({ t: 'turn-advance' })] }
    expect(conds(deriveState(c), 'barb')).toContain('Reckless Attack')
    // advance → back to Barb (start of Barb's next turn): now it clears.
    c = { ...c, events: [...c.events, ev({ t: 'turn-advance' })] }
    expect(conds(deriveState(c), 'barb')).not.toContain('Reckless Attack')
  })
})

describe('deriveState — death saves (downed PC)', () => {
  // A PC at 0 HP is down and rolling death saves.
  const downedPC = () => combat(
    [snap({ instanceId: 'pc', name: 'Hero', isPC: true, hpInitial: 0 })],
    [],
  )
  const pc = (c: ReturnType<typeof deriveState>) => c.combatants.find((x) => x.instanceId === 'pc')!

  it('a PC at 0 HP is down with an empty death-save tally', () => {
    const s = pc(deriveState(downedPC()))
    expect(s.isDown).toBe(true)
    expect(s.isDead).toBe(false)
    expect(s.deathSaves).toEqual({ successes: 0, failures: 0 })
  })

  it('3 failures → dead', () => {
    let c = downedPC()
    for (let i = 0; i < 3; i++) c = { ...c, events: [...c.events, ev({ t: 'death-save', target: 'pc', result: 'fail' })] }
    const s = pc(deriveState(c))
    expect(s.deathSaves.failures).toBe(3)
    expect(s.isDead).toBe(true)
    expect(s.isDown).toBe(false)
  })

  it('3 successes → stable (still down-ish, no longer dying), not dead', () => {
    let c = downedPC()
    for (let i = 0; i < 3; i++) c = { ...c, events: [...c.events, ev({ t: 'death-save', target: 'pc', result: 'success' })] }
    const s = pc(deriveState(c))
    expect(s.deathSaves.successes).toBe(3)
    expect(s.isStable).toBe(true)
    expect(s.isDead).toBe(false)
    expect(s.isDown).toBe(false)
  })

  it('healing above 0 clears the death-save tally and brings the PC back up', () => {
    let c = downedPC()
    c = { ...c, events: [
      ev({ t: 'death-save', target: 'pc', result: 'fail' }),
      ev({ t: 'death-save', target: 'pc', result: 'fail' }),
      ev({ t: 'heal', target: 'pc', amount: 5 }),
    ] }
    const s = pc(deriveState(c))
    expect(s.hpCurrent).toBe(5)
    expect(s.isDown).toBe(false)
    expect(s.deathSaves).toEqual({ successes: 0, failures: 0 })
  })

  it('death saves are derived, so undo removes the last mark', () => {
    let c = downedPC()
    c = { ...c, events: [ev({ t: 'death-save', target: 'pc', result: 'fail' }), ev({ t: 'death-save', target: 'pc', result: 'fail' })] }
    expect(pc(deriveState(c)).deathSaves.failures).toBe(2)
    c = undoLast(c)
    expect(pc(deriveState(c)).deathSaves.failures).toBe(1)
  })
})
