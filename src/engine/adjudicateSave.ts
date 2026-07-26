/**
 * Saving-throw adjudication (post-MVP feature). Given a target, an ability, and a
 * DM-entered DC, produce what the target rolls and what to beat — factoring
 * condition-driven auto-fails (Paralyzed/Stunned/Unconscious → STR/DEX) and
 * save disadvantage (Restrained → DEX). Like attacks: gimble states the roll; the
 * human rolls physical dice. No spell database — the DM supplies the DC + effect.
 */
import type { AdvSource, AdvState, Ability, Combatant } from '../domain/types'
import { getCondition, expandConditions } from '../domain/conditions'
import { netAdvantage } from './netAdvantage'
import { buildCoachLines } from './coach'

export interface SaveRuling {
  headline: string
  advState: AdvState
  beat: { label: string; value: number } | null
  advSources: AdvSource[]
  /** true => the target automatically fails (a condition forces it). */
  autoFail: boolean
  autoFailReason?: string
  ability: Ability
  effect: string
  caveats: string[]
  coach: string[]
  warnings: string[]
}

const ABILITY_LABEL: Record<Ability, string> = {
  str: 'STR',
  dex: 'DEX',
  con: 'CON',
  int: 'INT',
  wis: 'WIS',
  cha: 'CHA',
}

export function adjudicateSave(target: Combatant, ability: Ability, dc: number, effect: string): SaveRuling {
  const ruling: SaveRuling = {
    headline: '',
    advState: 'normal',
    beat: { label: `DC ${dc}`, value: dc },
    advSources: [],
    autoFail: false,
    ability,
    effect,
    caveats: [],
    coach: [],
    warnings: [],
  }

  const active = expandConditions(target.conditions)

  // Auto-fail: any active condition that auto-fails this ability's saves.
  for (const key of active) {
    const info = getCondition(key)
    if (info?.effects.autoFailSaves.includes(ability)) {
      ruling.autoFail = true
      ruling.autoFailReason = info.name
      ruling.headline = `Automatic fail (${ABILITY_LABEL[ability]} save — ${info.name})`
      if (target.coaching) {
        ruling.coach.push(`${target.name} auto-fails this save because they are ${info.name}.`)
      }
      return ruling
    }
  }

  // Disadvantage sources on this ability's saves (e.g. Restrained → DEX).
  const sources: AdvSource[] = []
  for (const key of active) {
    const info = getCondition(key)
    if (info?.effects.saveDisadvantage.includes(ability)) {
      sources.push({ dir: 'dis', reason: `target is ${info.name}` })
    }
  }
  ruling.advSources = sources
  ruling.advState = netAdvantage(sources)

  const mod = target.saves[ability]
  ruling.headline = rollLabel(mod, ruling.advState)

  if (target.coaching) {
    // Reuse the coach layer's adv/dis explanation by adapting to its Ruling shape.
    ruling.coach = buildCoachLines({
      headline: ruling.headline,
      advState: ruling.advState,
      beat: ruling.beat,
      advSources: ruling.advSources,
      caveats: ruling.caveats,
      coach: [],
      warnings: [],
    })
  }

  return ruling
}

export type SaveOutcome = 'pass' | 'fail'

/** Classify a save from the reported d20 total vs the DC. */
export function classifySave(dc: number, roll: { total: number }): { outcome: SaveOutcome } {
  return { outcome: roll.total >= dc ? 'pass' : 'fail' }
}

function rollLabel(mod: number, adv: AdvState): string {
  const modPart = mod >= 0 ? ` + ${mod}` : ` - ${Math.abs(mod)}`
  const base = `1d20${modPart}`
  if (adv === 'advantage') return `${base} (advantage)`
  if (adv === 'disadvantage') return `${base} (disadvantage)`
  return base
}
