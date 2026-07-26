import { useMemo, useState } from 'react'
import type { Ability, Combatant } from '../../domain/types'
import type { CombatantSnapshot, LiveCombatant } from '../../domain/combat'
import { adjudicateSave } from '../../engine'

interface Props {
  combatants: LiveCombatant[]
  snapshots: CombatantSnapshot[]
  onClose: () => void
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
 * DM-initiated saving throw: "everyone make a DEX save vs DC 15." Pick ability + DC,
 * choose targets, and gimble shows each what to roll (auto-fails/disadvantage
 * factored). The effect itself is human-adjudicated — a save avoids/halves whatever
 * the DM described; gimble states the roll.
 */
export function SavePanel({ combatants, snapshots, onClose }: Props) {
  const [ability, setAbility] = useState<Ability>('dex')
  const [dc, setDc] = useState('15')
  const [effect, setEffect] = useState('')
  const [targetIds, setTargetIds] = useState<Set<string>>(new Set())
  const [rolled, setRolled] = useState(false)

  const toggleTarget = (id: string) =>
    setTargetIds((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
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
                placeholder="Effect (e.g. Dragon's breath — half on save)"
                value={effect}
                onChange={(e) => setEffect(e.target.value)}
                aria-label="Effect description"
              />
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
            </p>
            <ul className="save-list">
              {rulings.map((r) => (
                <li key={r.id} className={'save-result' + (r.ruling.autoFail ? ' autofail' : '')}>
                  <span className="sr-name">{r.name}</span>
                  <span className="sr-roll display num">{r.ruling.headline}</span>
                  {r.ruling.coach.length > 0 && <span className="sr-coach">{r.ruling.coach[0]}</span>}
                </li>
              ))}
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
