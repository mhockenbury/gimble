/**
 * The combat reducer: derives live state from immutable snapshots + an event log.
 * See design.md §8b. Current HP/conditions are never stored — always computed here
 * — so they cannot drift from the event history. Undo = drop the last event and
 * re-derive.
 */
import type {
  ActiveCombat,
  CombatEvent,
  CombatantSnapshot,
  ConditionInstance,
  LiveCombatant,
  LiveState,
} from '../domain/combat'
import { validateEvent } from './validateEvent'

/** Mutable per-combatant accumulator used only while folding events. */
interface Acc {
  snapshot: CombatantSnapshot
  hp: number
  tempHP: number
  conditions: ConditionInstance[]
  isAtZeroHP: boolean
  deathSuccesses: number
  deathFailures: number
}

/** Derive the full live state from an ActiveCombat (snapshots + events). */
export function deriveState(combat: ActiveCombat): LiveState {
  // Initiative order: by initiative desc, then by the explicit turnOrder tiebreak
  // set at initiative entry (NOT by name — renaming must not change turn order).
  const ordered = [...combat.snapshots].sort(
    (a, b) => b.initiative - a.initiative || a.turnOrder - b.turnOrder,
  )

  const accById = new Map<string, Acc>(
    ordered.map((s) => [
      s.instanceId,
      {
        snapshot: s,
        hp: s.hpInitial,
        tempHP: s.tempHPInitial,
        conditions: [...s.initialConditions],
        isAtZeroHP: s.hpInitial === 0,
        deathSuccesses: 0,
        deathFailures: 0,
      },
    ]),
  )

  const count = ordered.length || 1
  const activeAt = (turns: number): CombatantSnapshot | undefined => ordered[turns % count]

  let turnsTaken = 0
  for (const event of combat.events) {
    if (event.t === 'turn-advance') {
      // A turn boundary: the combatant whose turn just ended fires its end-of-turn
      // expiries; then the combatant whose turn now begins fires its start-of-turn
      // ones. Derived here (not stored) so undo re-adds the conditions cleanly.
      expireAtBoundary(accById, activeAt(turnsTaken)?.instanceId, 'end-of-turn')
      turnsTaken++
      expireAtBoundary(accById, activeAt(turnsTaken)?.instanceId, 'start-of-turn')
      continue
    }
    const acc = accById.get(event.target)
    if (!acc) continue
    foldCombatantEvent(acc, event)
  }

  const round = Math.floor(turnsTaken / count) + 1
  const turnIndex = turnsTaken % count

  const combatants: LiveCombatant[] = ordered.map((s) => {
    const acc = accById.get(s.instanceId)!
    const atZero = acc.hp === 0
    // 0-HP handling (derived, so healing reverses it and undo stays clean):
    //  - a non-PC dies at 0 (out of the fight);
    //  - a PC drops Unconscious + Prone and rolls death saves. 3 failures = dead;
    //    3 successes = stable (still down, but no longer rolling).
    const deathSaves = { successes: acc.deathSuccesses, failures: acc.deathFailures }
    const stableOrDown = atZero && s.isPC
    const isStable = stableOrDown && acc.deathSuccesses >= 3
    const diedFromSaves = stableOrDown && acc.deathFailures >= 3
    const isDead = (atZero && !s.isPC) || diedFromSaves
    // "down" = actively dying and rolling saves; stable/dead are terminal states.
    const isDown = stableOrDown && !diedFromSaves && !isStable
    // A downed OR stable PC is Unconscious + Prone (a stable creature is still out).
    const conditions = isDown || isStable ? withDownedConditions(acc.conditions) : acc.conditions
    return {
      instanceId: s.instanceId,
      name: s.name,
      ac: s.ac,
      hpCurrent: acc.hp,
      hpMax: s.hpMax,
      tempHP: acc.tempHP,
      initiative: s.initiative,
      isPC: s.isPC,
      coaching: s.coaching,
      conditions,
      isAtZeroHP: acc.isAtZeroHP,
      isDead,
      isDown,
      deathSaves,
      isStable,
    }
  })

  return { round, turnIndex, combatants }
}

/**
 * Fire duration-based expiry at a turn boundary: drop every condition whose expiry is
 * `kind` and owned by `ownerId` (the combatant whose turn is starting or ending). Only
 * turn-keyed kinds auto-expire — after-n-rounds/until-save/indefinite are removed by
 * explicit player action, not here.
 */
function expireAtBoundary(
  accById: Map<string, Acc>,
  ownerId: string | undefined,
  kind: 'start-of-turn' | 'end-of-turn',
): void {
  if (!ownerId) return
  const acc = accById.get(ownerId)
  if (!acc) return
  acc.conditions = acc.conditions.filter(
    (c) => !(c.expiry?.kind === kind && c.expiry.ownerInstanceId === ownerId),
  )
}

/** A downed PC (0 HP) is Unconscious and Prone; add those if not already present. */
function withDownedConditions(conditions: ConditionInstance[]): ConditionInstance[] {
  const out = [...conditions]
  for (const key of ['unconscious', 'prone']) {
    if (!out.some((c) => c.key === key)) out.push({ key, source: '0 HP' })
  }
  return out
}

/** Apply one non-turn event to a single combatant's accumulator (mutates acc). */
function foldCombatantEvent(acc: Acc, event: CombatEvent): void {
  switch (event.t) {
    case 'damage': {
      // Temp HP absorbs first, then real HP; floor at 0.
      let remaining = event.amount
      if (acc.tempHP > 0) {
        const absorbed = Math.min(acc.tempHP, remaining)
        acc.tempHP -= absorbed
        remaining -= absorbed
      }
      acc.hp = Math.max(0, acc.hp - remaining)
      if (acc.hp === 0) acc.isAtZeroHP = true
      break
    }
    case 'heal': {
      acc.hp = Math.min(acc.snapshot.hpMax, acc.hp + event.amount)
      if (acc.hp > 0) {
        acc.isAtZeroHP = false
        // Any healing above 0 brings a downed PC back up and clears the death-save tally.
        acc.deathSuccesses = 0
        acc.deathFailures = 0
      }
      break
    }
    case 'death-save': {
      if (event.result === 'success') acc.deathSuccesses = Math.min(3, acc.deathSuccesses + 1)
      else acc.deathFailures = Math.min(3, acc.deathFailures + 1)
      break
    }
    case 'temp-hp': {
      // Temp HP replaces rather than stacks — keep the higher (5e rule).
      acc.tempHP = Math.max(acc.tempHP, event.amount)
      break
    }
    case 'condition-add': {
      if (!acc.conditions.some((c) => c.key === event.condition.key)) {
        acc.conditions.push(event.condition)
      }
      break
    }
    case 'condition-remove': {
      acc.conditions = acc.conditions.filter((c) => c.key !== event.key)
      break
    }
  }
}

/**
 * Append an event, returning a new ActiveCombat (does not mutate the input).
 * Validates at the boundary; throws on an invalid event so a bad mutation can never
 * enter the replay log. Callers that want to handle rejection gracefully should call
 * validateEvent() first.
 */
export function applyEvent(combat: ActiveCombat, event: CombatEvent): ActiveCombat {
  const check = validateEvent(combat, event)
  if (!check.ok) throw new Error(`Invalid combat event: ${check.reason}`)
  return { ...combat, events: [...combat.events, event] }
}

/** Drop the last event (undo). No-op on an empty log. Returns a new ActiveCombat. */
export function undoLast(combat: ActiveCombat): ActiveCombat {
  if (combat.events.length === 0) return combat
  return { ...combat, events: combat.events.slice(0, -1) }
}
