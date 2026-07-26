import type { Attack } from '../../domain/types'
import type { LiveCombatant } from '../../domain/combat'

interface Props {
  actor: LiveCombatant
  attacks: Attack[]
  selectedAttackName: string | null
  onSelectAttack: (name: string) => void
}

/** The active combatant's header + their attacks as tappable buttons. */
export function ActionPicker({ actor, attacks, selectedAttackName, onSelectAttack }: Props) {
  return (
    <section className="panel action-panel">
      <header className="active-head">
        <h2 className="display">{actor.name}</h2>
        <div className="statline">
          <div className="stat">
            <div className="k">AC</div>
            <div className="v num">{actor.ac}</div>
          </div>
          <div className="stat">
            <div className="k">HP</div>
            <div className="v num">
              {actor.hpCurrent}/{actor.hpMax}
            </div>
          </div>
        </div>
      </header>

      <div className="actions-wrap">
        <div className="col-label">Choose an attack</div>
        {attacks.length === 0 ? (
          <p className="empty-note">No structured attacks — resolve this creature's actions from its stat block.</p>
        ) : (
          <div className="action-grid">
            {attacks.map((a) => (
              <button
                type="button"
                key={a.name}
                className={'action' + (a.name === selectedAttackName ? ' selected' : '')}
                onClick={() => onSelectAttack(a.name)}
                aria-pressed={a.name === selectedAttackName}
              >
                <span className="an">{a.name}</span>
                <span className="ad num">
                  {a.toHit != null ? `+${a.toHit} to hit` : 'see text'}
                  {a.dice ? ` · ${a.dice}${a.damageBonus ? `+${a.damageBonus}` : ''} ${a.damageType ?? ''}` : ''}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
