/**
 * Concentration check DC when a concentrating creature takes damage (RAW 2024):
 * a Constitution save with DC = the higher of 10 and half the damage taken
 * (rounded down). See the Concentration rules glossary.
 */
export function concentrationCheckDC(damage: number): number {
  return Math.max(10, Math.floor(damage / 2))
}

/** Prefix for the free-form marker gimble puts on a concentrating caster. */
export const CONCENTRATION_TAG_PREFIX = 'Concentrating'

/** The display key for a concentration marker on a given spell. */
export function concentrationTag(spellName: string): string {
  return `${CONCENTRATION_TAG_PREFIX}: ${spellName}`
}

/** Whether a condition key is a concentration marker. */
export function isConcentrationTag(key: string): boolean {
  return key.startsWith(`${CONCENTRATION_TAG_PREFIX}:`)
}
