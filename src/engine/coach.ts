/**
 * The teaching layer (design.md §8 / adjudicator.md §5) — deliberately small for
 * the MVP, but real, because coaching is the product wedge for new/young players.
 *
 * Trust rule: coach lines are read as rules guidance. State only what the engine has
 * actually decided. Anything the engine can't verify (relational conditions) arrives
 * as a `caveat` and is passed through with conditional "confirm at the table"
 * language — never phrased as a settled ruling.
 *
 * Scope for now: (1) advantage/disadvantage explanation incl. cancellation,
 * (2) damage-modifier instructions, (3) caveats, (4) the geometry nudge.
 * Class-ability opportunities (Sneak Attack etc.) are deferred until PCs carry a
 * known-abilities table.
 */
import type { AdvSource, Ruling } from '../domain/types'

export function buildCoachLines(ruling: Ruling): string[] {
  const lines: string[] = []

  lines.push(...advantageLines(ruling))

  // Damage modifiers (resistance/immunity/vulnerability) as plain guidance.
  for (const m of ruling.onHit?.modifiers ?? []) {
    lines.push(m.instruction)
  }

  // Caveats — relational effects the engine can't verify. Pass through verbatim;
  // they are already written as "confirm at the table".
  lines.push(...ruling.caveats)

  // Geometry nudge.
  if (ruling.needsGeometry) {
    lines.push('One thing to confirm: are you within 5 ft of the target? Tap the answer on the ruling card.')
  }

  return lines
}

function advantageLines(ruling: Ruling): string[] {
  const reasons = (dir: 'adv' | 'dis') =>
    ruling.advSources.filter((s: AdvSource) => s.dir === dir).map((s) => s.reason)
  const advReasons = reasons('adv')
  const disReasons = reasons('dis')

  if (ruling.advState === 'advantage') {
    return [`You have advantage (${advReasons.join('; ')}) — roll two d20s and keep the higher.`]
  }
  if (ruling.advState === 'disadvantage') {
    return [`You have disadvantage (${disReasons.join('; ')}) — roll two d20s and keep the lower.`]
  }
  // Normal: explain cancellation only if both directions were present.
  if (advReasons.length > 0 && disReasons.length > 0) {
    return [
      `You have advantage (${advReasons.join('; ')}) AND disadvantage (${disReasons.join('; ')}) — ` +
        `they cancel, so roll one d20 as normal.`,
    ]
  }
  return []
}
