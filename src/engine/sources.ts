import type { AdvSource, AdvState } from '../domain/types'
import { getCondition, expandConditions } from '../domain/conditions'

export interface AttackGeometry {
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
 * Correctness subtlety (surfaced by TDD): composites like Unconscious grant Prone
 * AND grant their own unconditional advantage-against. RAW, attacks against an
 * Unconscious creature always have advantage — the granted Prone's range-fork must
 * not introduce a contradicting disadvantage that cancels it. So when any active
 * condition already gives flat advantage-against, we suppress a granted condition's
 * ranged-override disadvantage. A lone Prone (no flat-adv condition) is unaffected.
 */
export function targetAttackSources(conditions: string[], geo: AttackGeometry): AdvSource[] {
  const expanded = expandConditions(conditions)

  // Does any condition grant flat (geometry-independent) advantage against this target?
  const hasFlatAdvantage = expanded.some((key) => {
    const info = getCondition(key)
    return info?.effects.attacksAgainst === 'advantage' && !info.effects.attacksAgainstRangedOverride
  })

  const out: AdvSource[] = []
  for (const key of expanded) {
    const info = getCondition(key)
    if (!info) continue
    const e = info.effects

    // Prone (and anything with a ranged override) forks on the geometry answer.
    if (e.attacksAgainstRangedOverride) {
      const inRange = geo.isMelee && geo.within5ft
      if (inRange) {
        out.push({ dir: advToDir(e.attacksAgainst), reason: `target is ${info.name} and you're within 5 ft` })
      } else if (!hasFlatAdvantage) {
        // Only apply the ranged disadvantage if nothing else already grants flat advantage.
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
