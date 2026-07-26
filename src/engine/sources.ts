import type { AdvSource, AdvState } from '../domain/types'
import { getCondition, expandConditions } from '../domain/conditions'

export interface AttackGeometry {
  /** whether THIS use of the attack is melee (derived from the chosen attackMode). */
  isMelee: boolean
  /** whether the attacker is within 5 ft of the target. */
  within5ft: boolean
}

/** Human-facing caveats for relational conditions the engine can't auto-resolve. */
const RELATIONAL_CAVEAT: Record<string, (name: string) => string> = {
  'except-vs-grappler': (name) =>
    `${name}: disadvantage on attacks — EXCEPT against whatever is grappling you. Confirm the target.`,
  'only-if-source-in-sight': (name) =>
    `${name}: disadvantage on attacks only while you can SEE the source of fear. Confirm at the table.`,
}

export interface ActorSources {
  sources: AdvSource[]
  /** relational effects surfaced as "confirm at table", NOT applied as sources. */
  caveats: string[]
}

/**
 * Advantage/disadvantage sources from the ATTACKER's own conditions.
 * See docs/adjudicator.md §3. Free-form tags (no table entry) are ignored.
 *
 * RELATIONAL conditions (Grappled: only vs non-grapplers; Frightened: only if the
 * source is in sight) depend on context the engine can't verify. Per the trust rule,
 * we do NOT apply them as a definitive disadvantage — we surface a caveat so the DM
 * confirms. A confident wrong ruling is worse than an explicit "confirm at table".
 */
export function actorAttackSources(conditions: string[]): ActorSources {
  const sources: AdvSource[] = []
  const caveats: string[] = []
  for (const key of expandConditions(conditions)) {
    const info = getCondition(key)
    if (!info) continue
    const mod = info.effects.attacksBy
    const relational = info.effects.attacksByRelational
    if (mod == null) continue

    if (relational) {
      const build = RELATIONAL_CAVEAT[relational]
      caveats.push(build ? build(info.name) : `${info.name}: this effect depends on the target — confirm at the table.`)
      continue
    }
    if (mod === 'advantage') sources.push({ dir: 'adv', reason: `you are ${info.name}` })
    else sources.push({ dir: 'dis', reason: `you are ${info.name}` })
  }
  return { sources, caveats }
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
