/**
 * Post-roll resolution (design.md §9) — "done for a turn".
 *
 * The DM reports the physical d20 result; gimble classifies hit/miss/crit and
 * surfaces the damage instruction. It NEVER rolls or applies damage math itself:
 * on a crit it instructs "roll the dice twice"; on resistance it instructs "halve".
 * The human enters the resulting damage total, which becomes a damage event.
 */
import type { CombatEvent } from '../domain/combat'
import type { DamageModifier, Ruling } from '../domain/types'

export interface ReportedRoll {
  /** the final d20 total the DM read out (die + modifiers). */
  total: number
  /** the raw d20 face, if known — enables nat20/nat1 handling. */
  natural?: number
}

export type AttackOutcome = 'hit' | 'miss'

export interface AttackResolution {
  outcome: AttackOutcome
  crit: boolean
  /** true when this miss was a natural 1 (critical miss / fumble) — for display. */
  fumble?: boolean
  /** damage formula to roll on a hit (undefined on a miss). */
  damageInstruction?: string
  /** how to roll crit damage, when crit. */
  critInstruction?: string
  /** resistance/immunity/vulnerability instructions to apply to the entered total. */
  modifiers: DamageModifier[]
}

/**
 * Classify an attack from the reported d20.
 * Rules: natural 20 => hit + crit (ignores AC); natural 1 => miss (ignores total);
 * otherwise total >= AC hits. An auto-crit ruling crits on any hit (not a miss).
 */
export function classifyAttack(ruling: Ruling, roll: ReportedRoll): AttackResolution {
  const ac = ruling.beat?.value ?? Infinity

  let outcome: AttackOutcome
  let crit = false

  if (roll.natural === 1) {
    outcome = 'miss'
  } else if (roll.natural === 20) {
    outcome = 'hit'
    crit = true
  } else {
    outcome = roll.total >= ac ? 'hit' : 'miss'
    if (outcome === 'hit' && ruling.onHit?.autoCritIfInRange) crit = true
  }

  if (outcome === 'miss') {
    return { outcome, crit: false, fumble: roll.natural === 1, modifiers: [] }
  }

  return {
    outcome,
    crit,
    damageInstruction: ruling.onHit?.damage,
    critInstruction: crit ? 'Critical hit — roll the damage dice twice, then add the bonus once.' : undefined,
    modifiers: ruling.onHit?.modifiers ?? [],
  }
}

/**
 * Build a damage event from the physical damage total the DM entered. The amount is
 * exactly what the human entered — gimble never applies resistance/crit math to it.
 */
export function buildDamageEvent(
  target: string,
  amount: number,
  opts: { crit: boolean; damageType?: string; id: string },
): Extract<CombatEvent, { t: 'damage' }> {
  return {
    id: opts.id,
    t: 'damage',
    target,
    amount,
    damageType: opts.damageType,
    crit: opts.crit,
  }
}
