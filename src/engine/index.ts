/**
 * gimble adjudicator engine — public API.
 * The UI layer consumes the engine only through this barrel.
 */
export { adjudicateAttack } from './adjudicateAttack'
export type { AttackOptions, Cover } from './adjudicateAttack'
export { netAdvantage } from './netAdvantage'
export { composeDamage } from './damage'
export { buildCoachLines } from './coach'
export { actorAttackSources, targetAttackSources } from './sources'
export type { AttackGeometry } from './sources'

// Combat state (snapshots + event log) and post-roll resolution.
export { deriveState, applyEvent, undoLast } from './combatReducer'
export { validateEvent } from './validateEvent'
export type { ValidationResult } from './validateEvent'
export { classifyAttack, buildDamageEvent } from './resolveAttack'
export type { ReportedRoll, AttackResolution, AttackOutcome } from './resolveAttack'
export { adjudicateSave, classifySave } from './adjudicateSave'
export type { SaveRuling, SaveOutcome } from './adjudicateSave'
export { attackSpellToAttack } from './spellToAttack'
export { concentrationCheckDC, concentrationTag, isConcentrationTag } from './concentration'
export { featureTag, applyActiveFeatures, activeMeleeBonusDamage } from './features'
export { DURATION_OPTIONS, buildExpiry, expiryLabel } from './duration'
export type { DurationChoice } from './duration'
