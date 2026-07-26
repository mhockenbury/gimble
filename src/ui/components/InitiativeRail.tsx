import type { LiveCombatant } from '../../domain/combat'

interface Props {
  combatants: LiveCombatant[]
  activeInstanceId: string
  selectedTargetId: string | null
  onSelectTarget: (id: string) => void
}

/** The initiative roster: order, current turn, HP, conditions. */
export function InitiativeRail({ combatants, activeInstanceId, selectedTargetId, onSelectTarget }: Props) {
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
            <li key={c.instanceId}>
              <button
                type="button"
                className={
                  'combatant' +
                  (c.isPC ? ' pc' : '') +
                  (isActive ? ' active' : '') +
                  (isTarget ? ' target' : '') +
                  (c.isDead ? ' dead' : '') +
                  (c.isDown ? ' downed' : '')
                }
                onClick={() => onSelectTarget(c.instanceId)}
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
                {c.conditions.length > 0 && (
                  <span className="conds">
                    {c.conditions.map((cond) => (
                      <span key={cond.key} className="cond">
                        {cond.key}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
