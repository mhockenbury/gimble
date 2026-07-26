/**
 * gimble adjudicator engine — public API.
 * The UI layer consumes the engine only through this barrel.
 */
export { adjudicateAttack } from './adjudicateAttack'
export { netAdvantage } from './netAdvantage'
export { composeDamage } from './damage'
export { actorAttackSources, targetAttackSources } from './sources'
export type { AttackGeometry } from './sources'
