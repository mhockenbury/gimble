import { isConcentrationTag, expiryLabel } from '../../engine'
import type { ConditionInstance, LiveCombatant } from '../../domain/combat'

interface Props {
  combatants: LiveCombatant[]
  activeInstanceId: string
  selectedTargetId: string | null
  onSelectTarget: (id: string) => void
  onRemoveCondition: (target: string, key: string) => void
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
}: Props) {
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
                (c.isDown ? ' downed' : '')
              }
            >
              <button type="button" className="combatant" onClick={() => onSelectTarget(c.instanceId)}
                aria-pressed={isTarget}
              >
                <span className="init num">{c.initiative}</span>
                <span className="who">
                  <span className="name">{c.name}</span>
                  <span className="kind">
                    {c.isDead ? 'Dead' : c.isDown ? 'Down — death saves' : c.isPC ? 'PC' : 'Enemy'}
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
