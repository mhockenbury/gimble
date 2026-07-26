import type { AdvSource, AdvState } from '../domain/types'

/**
 * The 5e 2024 advantage/disadvantage rule: they do NOT stack.
 *
 * If ANY source grants advantage and ANY grants disadvantage, they cancel and the
 * roll is normal. Otherwise the roll takes whichever direction is present. You
 * never roll more than two d20s. See docs/adjudicator.md §3.
 *
 * The full source list is preserved separately (on the Ruling) so the coach layer
 * can still explain *why* — including why they cancel.
 */
export function netAdvantage(sources: AdvSource[]): AdvState {
  const hasAdv = sources.some((s) => s.dir === 'adv')
  const hasDis = sources.some((s) => s.dir === 'dis')
  if (hasAdv && hasDis) return 'normal'
  if (hasAdv) return 'advantage'
  if (hasDis) return 'disadvantage'
  return 'normal'
}
