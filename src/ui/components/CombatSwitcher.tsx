import type { ActiveCombat } from '../../domain/combat'
import { deriveState } from '../../engine'

interface Props {
  combats: ActiveCombat[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** go to Prep to build another fight (existing combats stay alive). */
  onNewFight: () => void
}

/** A short live summary for a combat chip: "Round 2 · 3 left" (enemies still standing). */
function summarize(combat: ActiveCombat): string {
  const live = deriveState(combat)
  const enemiesLeft = live.combatants.filter((c) => !c.isPC && !c.isDead).length
  return `Round ${live.round} · ${enemiesLeft} left`
}

/**
 * The combats switcher bar: one chip per active fight (split party), the selected one
 * highlighted, plus "＋ New fight". Only rendered when a fight is running. Mirrors the
 * saved-character chip pattern.
 */
export function CombatSwitcher({ combats, selectedId, onSelect, onNewFight }: Props) {
  return (
    <nav className="combat-switcher" aria-label="Active combats">
      <span className="cs-label">Fights</span>
      <div className="cs-chips">
        {combats.map((c) => (
          <button
            key={c.id}
            type="button"
            className={'cs-chip' + (c.id === selectedId ? ' on' : '')}
            onClick={() => onSelect(c.id)}
            aria-pressed={c.id === selectedId}
          >
            <span className="cs-name">{c.name}</span>
            <span className="cs-sub">{summarize(c)}</span>
          </button>
        ))}
        <button type="button" className="cs-chip new" onClick={onNewFight}>
          ＋ New fight
        </button>
      </div>
    </nav>
  )
}
