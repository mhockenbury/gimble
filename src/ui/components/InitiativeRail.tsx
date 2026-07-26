import { useState } from 'react'
import { isConcentrationTag, expiryLabel } from '../../engine'
import type { ConditionInstance, LiveCombatant } from '../../domain/combat'

interface Props {
  combatants: LiveCombatant[]
  activeInstanceId: string
  selectedTargetId: string | null
  onSelectTarget: (id: string) => void
  onRemoveCondition: (target: string, key: string) => void
  /** quick HP tweaks outside the attack flow (falling, traps, out-of-combat healing). */
  onDamage: (target: string, amount: number) => void
  onHeal: (target: string, amount: number) => void
  onTempHP: (target: string, amount: number) => void
  /** mark a downed PC's death-save success/failure. */
  onDeathSave: (target: string, result: 'success' | 'fail') => void
}

/** A condition can be manually removed unless it's auto-derived (0-HP Unconscious/
 *  Prone, which clear on heal) or a tag with its own toggle (concentration/feature). */
function isRemovable(c: ConditionInstance): boolean {
  if (c.source === '0 HP') return false // auto from 0-HP; clears on heal
  if (isConcentrationTag(c.key)) return false // has its own toggle
  return true
}

/** The initiative roster: order, current turn, HP, conditions (with manual removal). */
export function InitiativeRail({
  combatants,
  activeInstanceId,
  selectedTargetId,
  onSelectTarget,
  onRemoveCondition,
  onDamage,
  onHeal,
  onTempHP,
  onDeathSave,
}: Props) {
  /** which card's inline HP editor is open, and its current entry. */
  const [editing, setEditing] = useState<string | null>(null)
  const [amount, setAmount] = useState('')

  const closeEditor = () => {
    setEditing(null)
    setAmount('')
  }
  const applyHp = (id: string, kind: 'dmg' | 'heal' | 'temp') => {
    const n = Number(amount)
    if (!Number.isInteger(n) || n <= 0) return
    if (kind === 'dmg') onDamage(id, n)
    else if (kind === 'heal') onHeal(id, n)
    else onTempHP(id, n)
    closeEditor()
  }

  return (
    <section className="rail">
      <div className="col-label" id="init-label">
        Initiative
        {!selectedTargetId && <span className="rail-cue">tap a target →</span>}
      </div>
      <ul className="init-list" aria-labelledby="init-label">
        {combatants.map((c) => {
          const bloodied = c.hpCurrent > 0 && c.hpCurrent <= c.hpMax / 2
          const pct = c.hpMax > 0 ? Math.round((c.hpCurrent / c.hpMax) * 100) : 0
          const isActive = c.instanceId === activeInstanceId
          const isTarget = c.instanceId === selectedTargetId
          return (
            <li
              key={c.instanceId}
              className={
                'combatant-card' +
                (c.isPC ? ' pc' : '') +
                (isActive ? ' active' : '') +
                (isTarget ? ' target' : '') +
                (c.isDead ? ' dead' : '') +
                (c.isDown ? ' downed' : '') +
                (c.isStable ? ' stable' : '')
              }
            >
              <button type="button" className="combatant" onClick={() => onSelectTarget(c.instanceId)}
                aria-pressed={isTarget}
              >
                <span className="init num">{c.initiative}</span>
                <span className="who">
                  <span className="name">{c.name}</span>
                  <span className="kind">
                    {c.isDead ? 'DEAD' : c.isStable ? 'Stable' : c.isDown ? 'DOWN' : c.isPC ? 'PC' : 'Enemy'}
                  </span>
                </span>
                <span className={'hp' + (bloodied ? ' bloodied' : '') + (c.isAtZeroHP ? ' down' : '')}>
                  <span className="bar">
                    <i style={{ width: `${pct}%` }} />
                  </span>
                  <span className="val num">
                    {c.hpCurrent}/{c.hpMax}
                    {c.tempHP > 0 ? ` (+${c.tempHP})` : ''}
                  </span>
                </span>
              </button>
              {c.isDown && (
                <div className="death-saves">
                  <div className="ds-head">
                    <span className="ds-title">⚑ DOWN — DEATH SAVES</span>
                  </div>
                  <div className="ds-body">
                    <span className="ds-pips success" aria-label={`${c.deathSaves.successes} of 3 successes`}>
                      {[0, 1, 2].map((i) => (
                        <span key={i} className={'pip' + (i < c.deathSaves.successes ? ' on' : '')}>
                          {i < c.deathSaves.successes ? '✓' : '○'}
                        </span>
                      ))}
                    </span>
                    <span className="ds-pips fail" aria-label={`${c.deathSaves.failures} of 3 failures`}>
                      {[0, 1, 2].map((i) => (
                        <span key={i} className={'pip' + (i < c.deathSaves.failures ? ' on' : '')}>
                          {i < c.deathSaves.failures ? '✕' : '○'}
                        </span>
                      ))}
                    </span>
                  </div>
                  <div className="ds-actions">
                    <button type="button" className="ds-b success" onClick={() => onDeathSave(c.instanceId, 'success')}>
                      + Success
                    </button>
                    <button type="button" className="ds-b fail" onClick={() => onDeathSave(c.instanceId, 'fail')}>
                      + Fail
                    </button>
                    <button type="button" className="ds-b heal" onClick={() => onHeal(c.instanceId, 1)}>
                      Revive (1 HP)
                    </button>
                  </div>
                </div>
              )}
              {c.isStable && (
                <div className="death-saves stable-banner">
                  <span className="ds-title">✓ STABLE — unconscious, no longer rolling</span>
                </div>
              )}
              <button
                type="button"
                className={'hp-edit-toggle' + (editing === c.instanceId ? ' on' : '')}
                onClick={() => (editing === c.instanceId ? closeEditor() : setEditing(c.instanceId))}
                aria-label={`Adjust HP for ${c.name}`}
                aria-expanded={editing === c.instanceId}
              >
                ± HP
              </button>
              {editing === c.instanceId && (
                <div className="hp-edit">
                  <input
                    className="num hp-edit-input"
                    inputMode="numeric"
                    autoFocus
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="amount"
                    aria-label={`HP amount for ${c.name}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyHp(c.instanceId, 'dmg')
                      if (e.key === 'Escape') closeEditor()
                    }}
                  />
                  <button type="button" className="hp-b dmg" onClick={() => applyHp(c.instanceId, 'dmg')}>
                    Damage
                  </button>
                  <button type="button" className="hp-b heal" onClick={() => applyHp(c.instanceId, 'heal')}>
                    Heal
                  </button>
                  <button type="button" className="hp-b temp" onClick={() => applyHp(c.instanceId, 'temp')}>
                    Temp
                  </button>
                </div>
              )}
              {c.conditions.length > 0 && (
                <div className="conds">
                  {c.conditions.map((cond) => {
                    const timer = expiryLabel(cond.expiry)
                    return (
                    <span key={cond.key} className={'cond' + (timer ? ' timed' : '')} title={timer ?? undefined}>
                      {cond.key}
                      {timer && <span className="cond-timer">⏳</span>}
                      {isRemovable(cond) && (
                        <button
                          type="button"
                          className="cond-x"
                          onClick={() => onRemoveCondition(c.instanceId, cond.key)}
                          aria-label={`Remove ${cond.key} from ${c.name}`}
                        >
                          ×
                        </button>
                      )}
                    </span>
                    )
                  })}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
