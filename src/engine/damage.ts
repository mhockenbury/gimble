import type { Attack, Combatant, DamageModifier, OnHit } from '../domain/types'

/**
 * Compose the on-hit damage instruction and flag any resistance/immunity/
 * vulnerability the target has to the damage type. See docs/adjudicator.md §4.
 *
 * gimble states the modifier as an instruction; the HUMAN applies it to the number
 * they physically rolled (the engine never sees the roll). Precedence follows 5e:
 * immunity > resistance, and vulnerability is independent (a type is never both
 * resisted and vulnerable in practice).
 */
export function composeDamage(attack: Attack, target: Combatant): OnHit {
  const damage = formatDamage(attack)
  const modifiers: DamageModifier[] = []
  const type = (attack.damageType ?? '').toLowerCase()

  if (type) {
    const has = (list: string[]) => list.map((x) => x.toLowerCase()).includes(type)
    if (has(target.damageImmunities)) {
      modifiers.push({ kind: 'immunity', type, instruction: `${target.name} is IMMUNE to ${type} — deals 0.` })
    } else if (has(target.damageResistances)) {
      modifiers.push({
        kind: 'resistance',
        type,
        instruction: `${target.name} RESISTS ${type} — halve the rolled total (round down).`,
      })
    } else if (has(target.damageVulnerabilities)) {
      modifiers.push({
        kind: 'vulnerability',
        type,
        instruction: `${target.name} is VULNERABLE to ${type} — double the rolled total.`,
      })
    }
  }

  return { damage, modifiers }
}

function formatDamage(attack: Attack): string {
  const typeSuffix = attack.damageType ? ` ${attack.damageType.toLowerCase()}` : ''
  const bonus = attack.damageBonus ?? 0

  if (attack.dice) {
    const bonusPart = bonus > 0 ? ` + ${bonus}` : bonus < 0 ? ` - ${Math.abs(bonus)}` : ''
    return `${normalizeDice(attack.dice)}${bonusPart}${typeSuffix}`
  }
  // Flat damage (no dice), e.g. Octopus deals 1.
  return `${bonus}${typeSuffix}`
}

/** SRD data uses "1D6"; present as "1d6". */
function normalizeDice(dice: string): string {
  return dice.replace(/D/g, 'd')
}
