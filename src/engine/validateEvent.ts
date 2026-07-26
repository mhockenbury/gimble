/**
 * Validates a CombatEvent at the append boundary (design review hardening).
 *
 * UI validation is not enough once IndexedDB restores old or malformed state, so
 * the replay log gets a guard: unknown targets, negative/non-integer amounts,
 * duplicate ids, and structurally malformed events are rejected before they can
 * poison the reduction. Call this in applyEvent's caller (or applyEvent) before
 * appending; on failure, surface the reason and drop the event.
 */
import type { ActiveCombat, CombatEvent } from '../domain/combat'

export interface ValidationResult {
  ok: boolean
  reason?: string
}

const OK: ValidationResult = { ok: true }
const fail = (reason: string): ValidationResult => ({ ok: false, reason })

const KNOWN_TYPES = new Set(['damage', 'heal', 'temp-hp', 'condition-add', 'condition-remove', 'turn-advance'])

function isNonNegativeInt(n: unknown): boolean {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0
}

export function validateEvent(combat: ActiveCombat, event: CombatEvent): ValidationResult {
  if (!event || typeof event !== 'object') return fail('event is not an object')
  if (typeof event.id !== 'string' || event.id === '') return fail('event id is missing')
  if (!KNOWN_TYPES.has((event as { t?: string }).t ?? '')) return fail(`unknown event type: ${(event as { t?: string }).t}`)

  // Duplicate id guard — ids must be unique within a combat's log.
  if (combat.events.some((e) => e.id === event.id)) return fail(`duplicate event id: ${event.id}`)

  const knownTarget = (id: string) => combat.snapshots.some((s) => s.instanceId === id)

  switch (event.t) {
    case 'turn-advance':
      return OK

    case 'damage':
    case 'heal':
    case 'temp-hp':
      if (!knownTarget(event.target)) return fail(`unknown target: ${event.target}`)
      if (!isNonNegativeInt(event.amount)) return fail(`amount must be a non-negative integer, got ${event.amount}`)
      return OK

    case 'condition-add':
      if (!knownTarget(event.target)) return fail(`unknown target: ${event.target}`)
      if (!event.condition || typeof event.condition.key !== 'string' || event.condition.key === '') {
        return fail('condition must have a non-empty key')
      }
      return OK

    case 'condition-remove':
      if (!knownTarget(event.target)) return fail(`unknown target: ${event.target}`)
      if (typeof event.key !== 'string' || event.key === '') return fail('condition key is missing')
      return OK

    case 'death-save':
      if (!knownTarget(event.target)) return fail(`unknown target: ${event.target}`)
      if (event.result !== 'success' && event.result !== 'fail') return fail('death-save result must be success|fail')
      return OK

    default:
      return fail('unhandled event type')
  }
}
