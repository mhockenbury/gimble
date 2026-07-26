import { useState } from 'react'
import type { HealSpell } from '../../domain/types'
import type { LiveCombatant } from '../../domain/combat'

interface Props {
  spell: HealSpell
  casterName: string
  combatants: LiveCombatant[]
  onApplyHeal: (target: string, amount: number) => void
  onClose: () => void
}

/**
 * Cast a healing spell: pick a target and enter the rolled healing (gimble states
 * the formula; the human rolls). Reuses applyHeal, which caps at max HP and clears
 * the down state — so a downed PC healed above 0 stands back up automatically.
 */
export function HealPanel({ spell, casterName, combatants, onApplyHeal, onClose }: Props) {
  const [targetId, setTargetId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')

  const formula = `${spell.healDice}${spell.healBonus ? ` + ${spell.healBonus}` : ''}`

  const apply = () => {
    const n = Number(amount)
    if (!targetId || !Number.isInteger(n) || n < 0) return
    onApplyHeal(targetId, n)
    onClose()
  }

  return (
    <div className="save-overlay" role="dialog" aria-label={`Cast ${spell.name}`}>
      <div className="save-panel">
        <header className="save-head">
          <span className="display">
            {casterName} casts {spell.name}
          </span>
          <button type="button" className="btn ghost" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="save-setup">
          <p className="heal-formula">
            Restore <b className="num">{formula}</b> HP — roll and enter the total.
          </p>
          <div className="save-row">
            <span className="save-label">Target</span>
            <div className="save-targets">
              {combatants.map((c) => (
                <button
                  key={c.instanceId}
                  type="button"
                  className={'save-target' + (targetId === c.instanceId ? ' on' : '')}
                  onClick={() => setTargetId(c.instanceId)}
                >
                  {c.name}
                  {c.isDown ? ' (down)' : ''}
                </button>
              ))}
            </div>
          </div>
          <label className="rec-row">
            <span>HP restored</span>
            <input
              className="num"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`e.g. die + ${spell.healBonus}`}
              aria-label="HP restored"
            />
          </label>
          <button type="button" className="btn" disabled={!targetId || amount === ''} onClick={apply}>
            Apply healing
          </button>
        </div>
      </div>
    </div>
  )
}
