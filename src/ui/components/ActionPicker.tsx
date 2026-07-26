import { useState } from 'react'
import type { Attack, Feature, Spell } from '../../domain/types'
import type { LiveCombatant } from '../../domain/combat'

/** The standard combat actions beyond Attack — one-line teaching reminders (2024). */
const OTHER_ACTIONS: { name: string; desc: string }[] = [
  { name: 'Dodge', desc: 'Attacks against you have Disadvantage, and you make DEX saves with Advantage, until your next turn.' },
  { name: 'Disengage', desc: "Your movement doesn't provoke Opportunity Attacks for the rest of the turn." },
  { name: 'Dash', desc: 'Gain extra movement equal to your Speed this turn.' },
  { name: 'Help', desc: "Give an ally Advantage on their next attack against a creature within 5 ft, or on their next ability check." },
  { name: 'Hide', desc: 'Make a DEX (Stealth) check (DC 15) while unseen to gain the Invisible condition until you attack or are found.' },
]

interface Props {
  actor: LiveCombatant
  attacks: Attack[]
  spells?: Spell[]
  features?: Feature[]
  /** keys of currently-active feature tags (and other conditions) on the actor. */
  activeFeatureNames?: Set<string>
  selectedAttackName: string | null
  onSelectAttack: (name: string) => void
  onCastSpell: (spell: Spell) => void
  onToggleFeature?: (featureName: string) => void
  onUseFeatureAction?: (feature: Feature) => void
}

/** The active combatant's header + their attacks, spells, and features. */
export function ActionPicker({
  actor,
  attacks,
  spells,
  features,
  activeFeatureNames,
  selectedAttackName,
  onSelectAttack,
  onCastSpell,
  onToggleFeature,
  onUseFeatureAction,
}: Props) {
  const active = activeFeatureNames ?? new Set<string>()
  const [showOther, setShowOther] = useState(false)
  // Multiattack is the DM's "how many swings" instruction — surface it as a banner
  // above the attacks, not buried in the special-actions list.
  const multiattack = features?.find((f) => /^multiattack/i.test(f.name))
  const otherFeatures = features?.filter((f) => f !== multiattack)
  // A monster's special actions read better as "Special Actions"; a PC's as "Features".
  const featureLabel = actor.isPC ? 'Features' : 'Special Actions'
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
        {multiattack && (
          <div className="multiattack-banner">
            <span className="ma-label">Multiattack</span>
            <span className="ma-text">{multiattack.reminder}</span>
          </div>
        )}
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

        {otherFeatures && otherFeatures.length > 0 && (
          <>
            <div className="col-label features-label">{featureLabel}</div>
            <ul className="feature-list">
              {otherFeatures.map((f) => {
                const on = active.has(f.name)
                return (
                  <li key={f.name} className={'feature' + (on ? ' on' : '')}>
                    <div className="feat-main">
                      <span className="feat-name">{f.name}</span>
                      <span className="feat-reminder">{f.reminder}</span>
                    </div>
                    {f.action && onUseFeatureAction && (
                      <button type="button" className="feat-use" onClick={() => onUseFeatureAction(f)}>
                        Use →
                      </button>
                    )}
                    {f.toggleable && onToggleFeature && (
                      <button
                        type="button"
                        className={'feat-toggle' + (on ? ' on' : '')}
                        onClick={() => onToggleFeature(f.name)}
                        aria-pressed={on}
                      >
                        {on ? 'Active — turn off' : 'Activate'}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}

        {actor.coaching && (
          <div className="other-actions">
            <button
              type="button"
              className="other-toggle"
              onClick={() => setShowOther((v) => !v)}
              aria-expanded={showOther}
            >
              {showOther ? '▾' : '▸'} Other actions — what else can I do?
            </button>
            {showOther && (
              <ul className="other-list">
                {OTHER_ACTIONS.map((a) => (
                  <li key={a.name} className="other-item">
                    <span className="other-name">{a.name}</span>
                    <span className="other-desc">{a.desc}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function spellSubtitle(s: Spell): string {
  // area (for AoE) or range, so the DM knows the shape/reach when choosing targets.
  const shape = s.area ? ` · ${s.area}` : s.range ? ` · ${s.range} ft` : ''
  if (s.kind === 'attack') {
    const dmg = s.damageDice ? ` · ${s.damageDice} ${s.damageType ?? ''}` : ''
    return `+${s.toHit} to hit${dmg}${shape}`
  }
  if (s.kind === 'heal') {
    return `heal ${s.healDice}${s.healBonus ? `+${s.healBonus}` : ''}${shape}`
  }
  const dmg = s.damageDice ? ` · ${s.damageDice} ${s.damageType ?? ''}` : ''
  return `${s.saveAbility.toUpperCase()} save${dmg}${shape}`
}
