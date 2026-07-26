/**
 * Builds an immutable CombatantSnapshot from a Combatant at combat start (design.md
 * §8a). The snapshot freezes all adjudication-relevant stats + current HP, so a
 * later roster edit or SRD-data change can't alter a fight in progress.
 */
import type { CombatantSnapshot } from './combat'
import type { Combatant } from './types'

export interface SnapshotEntry {
  /** initiative roll result for this combatant. */
  initiative: number
  /** tiebreak among equal initiatives (lower goes first). */
  turnOrder: number
  /** source kind for display/traceability; defaults from isPC. */
  sourceKind?: 'pc' | 'srd' | 'custom'
  /** starting temp HP (usually 0). */
  tempHPInitial?: number
}

export function snapshotCombatant(c: Combatant, entry: SnapshotEntry): CombatantSnapshot {
  const kind = entry.sourceKind ?? (c.isPC ? 'pc' : 'srd')
  return {
    instanceId: c.id,
    sourceRef: { kind, id: c.id },
    name: c.name,
    ac: c.ac,
    hpMax: c.hpMax,
    hpInitial: c.hpCurrent, // snapshot CURRENT hp — a PC may enter already damaged
    tempHPInitial: entry.tempHPInitial ?? 0,
    saves: c.saves,
    passivePerception: c.passivePerception,
    attacks: c.attacks,
    spells: c.spells,
    spellSaveDC: c.spellSaveDC,
    features: c.features,
    damageResistances: c.damageResistances,
    damageImmunities: c.damageImmunities,
    damageVulnerabilities: c.damageVulnerabilities,
    coaching: c.coaching,
    initiative: entry.initiative,
    turnOrder: entry.turnOrder,
    isPC: c.isPC,
    initialConditions: c.conditions.map((key) => ({ key })),
  }
}
