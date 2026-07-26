import type { Attack, Spell } from '../../domain/types'
import type { LiveCombatant } from '../../domain/combat'

interface Props {
  actor: LiveCombatant
  attacks: Attack[]
  spells?: Spell[]
  selectedAttackName: string | null
  onSelectAttack: (name: string) => void
  onCastSpell: (spell: Spell) => void
}

/** The active combatant's header + their attacks and spells as tappable buttons. */
export function ActionPicker({ actor, attacks, spells, selectedAttackName, onSelectAttack, onCastSpell }: Props) {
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

        {spells && spells.length > 0 && (
          <>
            <div className="col-label spells-label">Cast a spell</div>
            <div className="action-grid">
              {spells.map((s) => (
                <button type="button" key={s.name} className="action spell" onClick={() => onCastSpell(s)}>
                  <span className="an">
                    {s.name}
                    {s.level > 0 && <span className="lvl"> · L{s.level}</span>}
                    {s.concentration && <span className="conc"> · C</span>}
                  </span>
                  <span className="ad num">{spellSubtitle(s)}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  )
}

function spellSubtitle(s: Spell): string {
  if (s.kind === 'attack') {
    const dmg = s.damageDice ? ` · ${s.damageDice} ${s.damageType ?? ''}` : ''
    return `+${s.toHit} to hit${dmg}`
  }
  const dmg = s.damageDice ? ` · ${s.damageDice} ${s.damageType ?? ''}` : ''
  return `${s.saveAbility.toUpperCase()} save${dmg}`
}
