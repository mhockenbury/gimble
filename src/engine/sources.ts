import type { AdvSource, AdvState } from '../domain/types'
import { getCondition, expandConditions } from '../domain/conditions'

export interface AttackGeometry {
  /** whether THIS use of the attack is melee (derived from the chosen attackMode). */
  isMelee: boolean
  /** whether the attacker is within 5 ft of the target. */
  within5ft: boolean
}

/**
 * Advantage/disadvantage sources from the ATTACKER's own conditions.
 * See docs/adjudicator.md §3. Free-form tags (no table entry) are ignored.
 */
export function actorAttackSources(conditions: string[]): AdvSource[] {
  const out: AdvSource[] = []
  for (const key of expandConditions(conditions)) {
    const info = getCondition(key)
    if (!info) continue
    const mod = info.effects.attacksBy
    if (mod === 'advantage') out.push({ dir: 'adv', reason: `you are ${info.name}` })
    else if (mod === 'disadvantage') out.push({ dir: 'dis', reason: `you are ${info.name}` })
  }
  return out
}

/**
 * Advantage/disadvantage sources from the TARGET's conditions, given attack geometry.
 *
 * Prone is the special case: advantage from within 5 ft, disadvantage at range.
 *
 * Each condition emits its source HONESTLY; netAdvantage() does the cancelling.
 * That is the RAW behavior for composites: an Unconscious target (which grants Prone)
 * attacked at range yields Unconscious's advantage AND Prone's ranged disadvantage,
 * which cancel to a normal roll. There is no advantage-source precedence in 5e — the
 * cancel rule handles it. (An earlier version wrongly suppressed the ranged
 * disadvantage here; verified against the 2024 glossary that that was incorrect.)
 */
export function targetAttackSources(conditions: string[], geo: AttackGeometry): AdvSource[] {
  const out: AdvSource[] = []
  for (const key of expandConditions(conditions)) {
    const info = getCondition(key)
    if (!info) continue
    const e = info.effects

    // Prone (and anything with a ranged override) forks on the geometry answer.
    if (e.attacksAgainstRangedOverride) {
      const inRange = geo.isMelee && geo.within5ft
      if (inRange) {
        out.push({ dir: advToDir(e.attacksAgainst), reason: `target is ${info.name} and you're within 5 ft` })
      } else {
        out.push({
          dir: advToDir(e.attacksAgainstRangedOverride),
          reason: `target is ${info.name} and you're attacking at range`,
        })
      }
      continue
    }

    if (e.attacksAgainst === 'advantage') out.push({ dir: 'adv', reason: `target is ${info.name}` })
    else if (e.attacksAgainst === 'disadvantage') out.push({ dir: 'dis', reason: `target is ${info.name}` })
  }
  return out
}

function advToDir(v: AdvState | null): 'adv' | 'dis' {
  return v === 'disadvantage' ? 'dis' : 'adv'
}
