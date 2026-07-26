import type { AdvSource, AdvState, Attack, AttackMode, Combatant, Ruling } from '../domain/types'
import { getCondition, expandConditions } from '../domain/conditions'
import { netAdvantage } from './netAdvantage'
import { actorAttackSources, targetAttackSources } from './sources'
import { composeDamage } from './damage'
import { buildCoachLines } from './coach'
import { attackerFeatureAdvSources, targetFeatureAdvSources } from './features'

/**
 * The top-level attack adjudicator. Given actor + attack + target (+ optional
 * geometry answer), produce a Ruling: what to roll, what to beat, why, and the
 * on-hit follow-up. Mirrors docs/adjudicator.md §2.
 * Options:
 *   - `attackMode`: 'melee' | 'ranged' — how this attack is used. Versatile weapons
 *     (Javelin, Spear, Dagger) can be either; the mode drives Prone/auto-crit rulings.
 *     Defaults to 'melee' if the attack can melee, else 'ranged'.
 *   - `within5ft`: true/false = explicit human answer; undefined = not yet answered.
 *     If a ruling needs geometry we DEFAULT to in-range (true) and set assumedInRange
 *     so the UI shows the "assuming within 5 ft" caveat + one-tap prompt.
 */
export type Cover = 'none' | 'half' | 'three-quarters' | 'total'

export interface AttackOptions {
  attackMode?: AttackMode
  within5ft?: boolean
  /** for RANGED attacks: is a hostile creature within 5 ft of the ATTACKER? (2024
   *  RAW → disadvantage). undefined = unanswered; the UI shows a one-tap prompt. */
  enemyWithin5ft?: boolean
  /** target's cover: half = +2 AC, three-quarters = +5 AC, total = can't be targeted. */
  cover?: Cover
  /** DM override: inject a manual advantage/disadvantage source ("DM ruling"), for
   *  situational calls the engine can't know (high ground, Help action, distracted).
   *  Nets with all other sources by the normal cancel rule. */
  forceAdvantage?: boolean
  forceDisadvantage?: boolean
}

const COVER_AC_BONUS: Record<Cover, number> = { none: 0, half: 2, 'three-quarters': 5, total: 0 }
const COVER_LABEL: Record<Cover, string> = {
  none: '',
  half: 'Half cover',
  'three-quarters': 'Three-quarters cover',
  total: 'Total cover',
}

export function adjudicateAttack(
  actor: Combatant,
  attack: Attack,
  target: Combatant,
  opts: AttackOptions = {},
): Ruling {
  const attackMode: AttackMode = opts.attackMode ?? (attack.canMelee ? 'melee' : 'ranged')
  const isMeleeUse = attackMode === 'melee'
  const within5ft = opts.within5ft

  const ruling: Ruling = {
    headline: '',
    advState: 'normal',
    beat: null,
    advSources: [],
    caveats: [],
    coach: [],
    warnings: [],
  }

  // 2a. Action-economy gate — an incapacitated actor has no roll to make.
  const blocker = incapacitatingCondition(actor.conditions)
  if (blocker) {
    ruling.warnings.push(`${actor.name} is ${blocker} — cannot take actions this turn.`)
    return ruling
  }

  // 2a-ii. Total cover — the target can't be targeted directly; no roll.
  const cover = opts.cover ?? 'none'
  if (cover === 'total') {
    ruling.warnings.push(`${target.name} has total cover — can't be targeted by a direct attack.`)
    return ruling
  }

  // 2c. Geometry: default to in-range (with caveat) only if a ruling needs it.
  const needsGeo = geometryMatters(target.conditions)
  let inRange = within5ft
  let assumedInRange = false
  if (needsGeo && within5ft === undefined) {
    inRange = true
    assumedInRange = true
  }
  if (needsGeo) {
    ruling.needsGeometry = true
    if (assumedInRange) ruling.assumedInRange = true
  }

  // 2b. Gather adv/dis sources from both sides. Relational actor conditions
  // (Grappled/Frightened) surface as caveats, not definitive sources.
  const actorSrc = actorAttackSources(actor.conditions)
  ruling.caveats.push(...actorSrc.caveats)
  const sources: AdvSource[] = [
    ...actorSrc.sources,
    ...targetAttackSources(target.conditions, { isMelee: isMeleeUse, within5ft: inRange ?? true }),
    // Active toggleable features (e.g. Reckless Attack): advantage on the attacker's
    // own attacks and advantage to attacks made against a feature-user.
    ...attackerFeatureAdvSources(actor),
    ...targetFeatureAdvSources(target),
  ]

  // 2b-ii. Ranged-in-melee (2024 RAW): a ranged attack with a hostile creature
  // within 5 ft of the ATTACKER has disadvantage. Prompt for it on ranged attacks.
  if (!isMeleeUse) {
    ruling.needsRangedMeleeCheck = true
    if (opts.enemyWithin5ft === true) {
      sources.push({ dir: 'dis', reason: 'an enemy is within 5 ft of you (ranged in melee)' })
    }
  }

  // 2b-iii. DM manual override (situational adv/dis the engine can't infer). Nets with
  // everything else by the normal cancel rule — a forced adv + an existing dis cancel.
  if (opts.forceAdvantage) sources.push({ dir: 'adv', reason: 'DM ruling' })
  if (opts.forceDisadvantage) sources.push({ dir: 'dis', reason: 'DM ruling' })

  // 2d. Net the sources (the cancel rule).
  ruling.advState = netAdvantage(sources)
  ruling.advSources = sources

  // 2e. Roll instruction + beat (cover raises the effective AC — an AC modifier, not
  // a roll adv/dis source).
  const coverBonus = COVER_AC_BONUS[cover]
  const effectiveAC = target.ac + coverBonus
  ruling.headline = rollLabel(attack.toHit, ruling.advState)
  ruling.beat = { label: `AC ${effectiveAC}`, value: effectiveAC }

  // 2f. On-hit block (+ auto-crit rider).
  // Auto-crit (Paralyzed/Unconscious) needs a MELEE hit from WITHIN 5 FT. A ranged
  // hit, or a reach-weapon hit from 10 ft (within5ft explicitly false), is a normal
  // (advantaged) hit — not a crit.
  ruling.onHit = composeDamage(attack, target)
  if (isMeleeUse && within5ft !== false && targetHasAutoCrit(target.conditions)) {
    ruling.onHit.autoCritIfInRange = true
    ruling.needsGeometry = true // the crit rider depends on the ≤5 ft answer
  }

  // 2g. Prose fallback for unstructured attacks.
  if (attack.toHit === null || attack.dice === null) {
    ruling.onHit.proseRiders = [attack.desc]
    ruling.warnings.push("This attack isn't fully structured — read the description.")
  }

  // 2h. Coach lines — only when the actor or target has coaching enabled.
  if (actor.coaching || target.coaching) {
    ruling.coach = buildCoachLines(ruling)
    if (coverBonus > 0) {
      ruling.coach.push(`${COVER_LABEL[cover]} raises the target's AC by +${coverBonus} (now ${effectiveAC}).`)
    }
    // Sneak Attack hint (Rogue): needs a finesse/ranged weapon + (advantage OR an
    // adjacent ally). gimble can verify advantage, not adjacency — so phrase per the
    // trust rule: state it when advantage is present, offer the ally case otherwise.
    const sneak = (actor.features ?? []).find((f) => f.sneakAttackDice)
    const finesseOrRanged = !isMeleeUse || attack.canRanged // ranged use, or a weapon that can be thrown/finesse
    if (sneak && finesseOrRanged) {
      if (ruling.advState === 'advantage') {
        ruling.coach.push(`Sneak Attack applies — you have advantage. Add ${sneak.sneakAttackDice} once this turn on a hit.`)
      } else {
        ruling.coach.push(
          `Sneak Attack may apply if an ally is within 5 ft of the target — confirm at the table, then add ${sneak.sneakAttackDice} on a hit.`,
        )
      }
    }
  }

  return ruling
}

/** The Incapacitated (or incapacitating) condition on a combatant, if any. */
function incapacitatingCondition(conditions: string[]): string | null {
  for (const key of expandConditions(conditions)) {
    const info = getCondition(key)
    if (info?.effects.isIncapacitating) return info.name
  }
  return null
}

function geometryMatters(targetConditions: string[]): boolean {
  return expandConditions(targetConditions).some((k) => getCondition(k)?.effects.geometryDependent)
}

function targetHasAutoCrit(targetConditions: string[]): boolean {
  return expandConditions(targetConditions).some((k) => getCondition(k)?.effects.meleeCritWithin5ft)
}

/** "1d20 + 7", tagged with the advantage state for display. */
function rollLabel(toHit: number | null, adv: AdvState): string {
  const mod = toHit === null ? '' : toHit >= 0 ? ` + ${toHit}` : ` - ${Math.abs(toHit)}`
  const base = `1d20${mod}`
  if (adv === 'advantage') return `${base} (advantage)`
  if (adv === 'disadvantage') return `${base} (disadvantage)`
  return base
}
