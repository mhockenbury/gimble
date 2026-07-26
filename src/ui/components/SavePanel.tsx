import { useMemo, useState } from 'react'
import type { Ability, Combatant } from '../../domain/types'
import type { CombatantSnapshot, ConditionInstance, LiveCombatant } from '../../domain/combat'
import { adjudicateSave, buildExpiry, DURATION_OPTIONS } from '../../engine'
import type { DurationChoice } from '../../engine'
import { conditionKeys, getCondition } from '../../domain/conditions'

interface Props {
  combatants: LiveCombatant[]
  snapshots: CombatantSnapshot[]
  /** apply a condition to a target (on a failed save). */
  onApplyCondition: (target: string, condition: ConditionInstance) => void
  onClose: () => void
  /** pre-fill from a cast save-spell (ability, DC, effect name, on-fail condition). */
  prefill?: { ability: Ability; dc: number; effect: string; onFailCondition?: string }
}

const ABILITIES: { key: Ability; label: string }[] = [
  { key: 'str', label: 'STR' },
  { key: 'dex', label: 'DEX' },
  { key: 'con', label: 'CON' },
  { key: 'int', label: 'INT' },
  { key: 'wis', label: 'WIS' },
  { key: 'cha', label: 'CHA' },
]

/** Rebuild an adjudicator Combatant from a snapshot + live conditions (saves only need these). */
function toCombatant(snap: CombatantSnapshot, conditions: string[]): Combatant {
  return {
    id: snap.instanceId,
    name: snap.name,
    ac: snap.ac,
    hpCurrent: 0,
    hpMax: snap.hpMax,
    saves: snap.saves,
    passivePerception: snap.passivePerception,
    initiativeBonus: 0,
    conditions,
    damageResistances: snap.damageResistances,
    damageImmunities: snap.damageImmunities,
    damageVulnerabilities: snap.damageVulnerabilities,
    attacks: snap.attacks,
    isPC: snap.isPC,
    coaching: snap.coaching,
  }
}

/**
 * DM-initiated saving throw: "everyone make a DEX save vs DC 15." Pick ability + DC
 * (+ optional condition on failure), choose targets, and gimble shows each what to
 * roll. The DM marks pass/fail from the physical roll; on a failure, if a condition
 * was set, one tap applies it. gimble states; the human confirms the outcome.
 */
export function SavePanel({ combatants, snapshots, onApplyCondition, onClose, prefill }: Props) {
  const [ability, setAbility] = useState<Ability>(prefill?.ability ?? 'dex')
  const [dc, setDc] = useState(prefill ? String(prefill.dc) : '15')
  const [effect, setEffect] = useState(prefill?.effect ?? '')
  const [onFailCondition, setOnFailCondition] = useState<string>(prefill?.onFailCondition ?? '') // '' = none
  const [duration, setDuration] = useState<DurationChoice>('indefinite')
  const [targetIds, setTargetIds] = useState<Set<string>>(new Set())
  const [rolled, setRolled] = useState(false)
  /** per-target outcome the DM marked, and whether the condition was applied. */
  const [outcomes, setOutcomes] = useState<Record<string, 'pass' | 'fail'>>({})
  const [applied, setApplied] = useState<Set<string>>(new Set())

  const toggleTarget = (id: string) =>
    setTargetIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const selectAll = () => setTargetIds(new Set(combatants.map((c) => c.instanceId)))

  const dcNum = Number(dc) || 0
  const rulings = useMemo(() => {
    if (!rolled) return []
    return combatants
      .filter((c) => targetIds.has(c.instanceId))
      .map((c) => {
        const snap = snapshots.find((s) => s.instanceId === c.instanceId)!
        const actor = toCombatant(
          snap,
          c.conditions.map((x) => x.key),
        )
        return { id: c.instanceId, name: c.name, ruling: adjudicateSave(actor, ability, dcNum, effect) }
      })
  }, [rolled, combatants, targetIds, snapshots, ability, dcNum, effect])

  const mark = (id: string, outcome: 'pass' | 'fail') => setOutcomes((p) => ({ ...p, [id]: outcome }))

  const applyCondition = (id: string) => {
    if (!onFailCondition) return
    // The timer follows the target that failed ("until the end of ITS next turn").
    onApplyCondition(id, {
      key: onFailCondition,
      source: effect || undefined,
      expiry: buildExpiry(duration, id),
    })
    setApplied((p) => new Set(p).add(id))
  }

  const condLabel = onFailCondition ? (getCondition(onFailCondition)?.name ?? onFailCondition) : ''

  return (
    <div className="save-overlay" role="dialog" aria-label="Call a saving throw">
      <div className="save-panel">
        <header className="save-head">
          <span className="display">Call a saving throw</span>
          <button type="button" className="btn ghost" onClick={onClose}>
            Close
          </button>
        </header>

        {!rolled ? (
          <div className="save-setup">
            <div className="save-row">
              <span className="save-label">Ability</span>
              <div className="save-abilities">
                {ABILITIES.map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    className={'save-ab' + (a.key === ability ? ' on' : '')}
                    onClick={() => setAbility(a.key)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="save-row">
              <label className="save-label" htmlFor="save-dc">
                DC
              </label>
              <input
                id="save-dc"
                className="num save-dc"
                inputMode="numeric"
                value={dc}
                onChange={(e) => setDc(e.target.value)}
              />
              <input
                className="save-effect"
                placeholder="Effect (e.g. Poison Spray)"
                value={effect}
                onChange={(e) => setEffect(e.target.value)}
                aria-label="Effect description"
              />
            </div>
            <div className="save-row">
              <label className="save-label" htmlFor="save-cond">
                On fail
              </label>
              <select
                id="save-cond"
                className="save-cond"
                value={onFailCondition}
                onChange={(e) => setOnFailCondition(e.target.value)}
                aria-label="Condition to apply on a failed save"
              >
                <option value="">No condition</option>
                {conditionKeys().map((k) => (
                  <option key={k} value={k}>
                    {getCondition(k)?.name ?? k}
                  </option>
                ))}
              </select>
              {onFailCondition && (
                <select
                  className="save-cond save-duration"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value as DurationChoice)}
                  aria-label="How long the condition lasts"
                >
                  {DURATION_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="save-row">
              <span className="save-label">Who saves?</span>
              <button type="button" className="save-all" onClick={selectAll}>
                Select all
              </button>
            </div>
            <div className="save-targets">
              {combatants.map((c) => (
                <button
                  key={c.instanceId}
                  type="button"
                  className={'save-target' + (targetIds.has(c.instanceId) ? ' on' : '')}
                  onClick={() => toggleTarget(c.instanceId)}
                >
                  {targetIds.has(c.instanceId) ? '✓ ' : ''}
                  {c.name}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn"
              disabled={targetIds.size === 0 || dcNum <= 0}
              onClick={() => setRolled(true)}
            >
              Show rolls →
            </button>
          </div>
        ) : (
          <div className="save-results">
            <p className="save-prompt num">
              {ABILITIES.find((a) => a.key === ability)?.label} save · DC {dcNum}
              {effect ? ` · ${effect}` : ''}
              {condLabel ? ` · on fail: ${condLabel}` : ''}
            </p>
            <ul className="save-list">
              {rulings.map((r) => {
                const outcome = r.ruling.autoFail ? 'fail' : outcomes[r.id]
                return (
                  <li key={r.id} className={'save-result' + (r.ruling.autoFail ? ' autofail' : '')}>
                    <span className="sr-name">{r.name}</span>
                    <span className="sr-roll display num">{r.ruling.headline}</span>
                    <span className="sr-actions">
                      {!r.ruling.autoFail && (
                        <>
                          <button
                            type="button"
                            className={'sr-mark pass' + (outcome === 'pass' ? ' on' : '')}
                            onClick={() => mark(r.id, 'pass')}
                          >
                            Passed
                          </button>
                          <button
                            type="button"
                            className={'sr-mark fail' + (outcome === 'fail' ? ' on' : '')}
                            onClick={() => mark(r.id, 'fail')}
                          >
                            Failed
                          </button>
                        </>
                      )}
                      {outcome === 'fail' && onFailCondition && (
                        <button
                          type="button"
                          className="sr-apply"
                          disabled={applied.has(r.id)}
                          onClick={() => applyCondition(r.id)}
                        >
                          {applied.has(r.id) ? `✓ ${condLabel}` : `Apply ${condLabel}`}
                        </button>
                      )}
                    </span>
                    {r.ruling.coach.length > 0 && <span className="sr-coach">{r.ruling.coach[0]}</span>}
                  </li>
                )
              })}
            </ul>
            <button type="button" className="btn ghost" onClick={() => setRolled(false)}>
              ← Change
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
