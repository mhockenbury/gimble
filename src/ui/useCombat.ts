/**
 * useCombat — the single stateful seam between the pure engine and the UI.
 *
 * Owns the ActiveCombat (snapshots + event log), derives live state on every
 * render, and exposes intent-named actions that append validated events. Undo is
 * just dropping the last event. Everything downstream is presentational.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ActiveCombat, CombatEvent, ConditionInstance, LiveState } from '../domain/combat'
import { applyEvent, deriveState, undoLast } from '../engine'
import { saveCombat } from '../persistence/combatRepo'

let eventSeq = 0
/** Monotonic, collision-free event id. Not persisted-stable, but unique per run;
 *  the reducer only needs uniqueness within a combat's log. */
function nextEventId(): string {
  eventSeq += 1
  return `evt-${eventSeq}`
}

/** Distribute Omit over the CombatEvent union so each variant keeps its own fields. */
type EventDraft = CombatEvent extends infer E ? (E extends CombatEvent ? Omit<E, 'id'> : never) : never

export interface CombatActions {
  applyDamage: (target: string, amount: number, opts?: { damageType?: string; crit?: boolean }) => void
  applyHeal: (target: string, amount: number) => void
  applyTempHP: (target: string, amount: number) => void
  addCondition: (target: string, condition: ConditionInstance) => void
  removeCondition: (target: string, key: string) => void
  recordDeathSave: (target: string, result: 'success' | 'fail') => void
  advanceTurn: () => void
  /** rename the fight (switcher label). Not an event — a top-level combat field. */
  rename: (name: string) => void
  undo: () => void
  /** whether there is anything to undo. */
  canUndo: boolean
}

export interface UseCombat {
  combat: ActiveCombat
  live: LiveState
  actions: CombatActions
}

export function useCombat(
  initial: ActiveCombat,
  opts: { persist?: boolean; onChange?: (combat: ActiveCombat) => void } = {},
): UseCombat {
  const [combat, setCombat] = useState<ActiveCombat>(initial)
  const { persist = false, onChange } = opts

  const live = useMemo(() => deriveState(combat), [combat])

  // Session continuation: persist the whole fight on every change so a browser
  // restart can resume it, and report it up so a parent (App's combats list) stays in
  // sync with the live event log. Fire-and-forget; the reducer re-derives on reload.
  useEffect(() => {
    if (persist) void saveCombat(combat)
    onChange?.(combat)
  }, [persist, combat, onChange])

  const dispatch = useCallback((event: EventDraft) => {
    setCombat((prev) => applyEvent(prev, { ...event, id: nextEventId() } as CombatEvent))
  }, [])

  const actions = useMemo<CombatActions>(
    () => ({
      applyDamage: (target, amount, opts) =>
        dispatch({ t: 'damage', target, amount, damageType: opts?.damageType, crit: opts?.crit }),
      applyHeal: (target, amount) => dispatch({ t: 'heal', target, amount }),
      applyTempHP: (target, amount) => dispatch({ t: 'temp-hp', target, amount }),
      addCondition: (target, condition) => dispatch({ t: 'condition-add', target, condition }),
      removeCondition: (target, key) => dispatch({ t: 'condition-remove', target, key }),
      recordDeathSave: (target, result) => dispatch({ t: 'death-save', target, result }),
      advanceTurn: () => dispatch({ t: 'turn-advance' }),
      rename: (name) => setCombat((prev) => ({ ...prev, name: name.trim() || prev.name })),
      undo: () => setCombat((prev) => undoLast(prev)),
      canUndo: combat.events.length > 0,
    }),
    [dispatch, combat.events.length],
  )

  return { combat, live, actions }
}
