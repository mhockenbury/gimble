import { useState } from 'react'
import type { AttackMode, Ruling } from '../../domain/types'
import { classifyAttack, type AttackResolution, type Cover } from '../../engine'

const COVER_OPTIONS: { value: Cover; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'half', label: '½ (+2)' },
  { value: 'three-quarters', label: '¾ (+5)' },
  { value: 'total', label: 'Total' },
]

interface Props {
  ruling: Ruling
  actorName: string
  targetName: string
  /** current within5ft answer (undefined = not answered / assumed). */
  within5ft: boolean | undefined
  /** damage type of the selected attack, for the recorded event. */
  damageType?: string
  /** the attack's flat damage bonus, shown as a hint so the DM adds it to the die. */
  damageBonus?: number | null
  /** how this attack is currently being used. */
  attackMode?: AttackMode
  /** true when the weapon can be melee OR ranged (thrown/versatile) — show a toggle. */
  canPickMode?: boolean
  onSetMode?: (m: AttackMode) => void
  /** ranged-in-melee answer (undefined = unanswered). */
  enemyWithin5ft?: boolean | undefined
  onSetEnemyWithin5ft?: (v: boolean) => void
  /** target's cover (raises effective AC). */
  cover?: Cover
  onSetCover?: (c: Cover) => void
  onSetWithin5ft: (v: boolean) => void
  /** DM manual advantage/disadvantage override (situational rulings). */
  forceAdv?: boolean
  forceDis?: boolean
  onToggleForceAdv?: () => void
  onToggleForceDis?: () => void
  /** called with the final rolled damage the DM enters. `keepSelection` keeps the
   *  same target + attack ready for the next swing (multiattack / Extra Attack). */
  onRecordDamage: (amount: number, opts: { crit: boolean; damageType?: string; keepSelection?: boolean }) => void
}

/** The ruling card: what to roll, why, caveats, coaching, and the record flow. */
export function RulingCard({
  ruling,
  actorName,
  targetName,
  within5ft,
  damageType,
  damageBonus,
  attackMode,
  canPickMode,
  onSetMode,
  enemyWithin5ft,
  onSetEnemyWithin5ft,
  cover,
  onSetCover,
  onSetWithin5ft,
  forceAdv,
  forceDis,
  onToggleForceAdv,
  onToggleForceDis,
  onRecordDamage,
}: Props) {
  const [rollTotal, setRollTotal] = useState('')
  const [natural, setNatural] = useState<'' | '20' | '1'>('')
  const [resolution, setResolution] = useState<AttackResolution | null>(null)
  const [damage, setDamage] = useState('')

  // The to-hit modifier from the roll formula (e.g. "1d20 + 4" → "+ 4"), so the entry
  // label can spell out "add your +4" — the DM enters the TOTAL, not the raw die.
  const modMatch = /1d20\s*([+-]\s*\d+)/.exec(ruling.headline)
  const modHint = modMatch ? modMatch[1].replace(/\s+/g, ' ') : null

  if (ruling.warnings.length > 0 && ruling.beat === null) {
    // total cover reaches here — keep the cover toggle so the DM can dial it back.
    const coverIsTotal = (cover ?? 'none') === 'total'
    return (
      <aside className="ruling-card warn">
        <div className="rc-head">No roll</div>
        <div className="rc-body">
          {ruling.warnings.map((w, i) => (
            <p key={i} className="warn-line">
              {w}
            </p>
          ))}
          {coverIsTotal && onSetCover && (
            <div className="cover-row">
              <span className="cover-label">Cover</span>
              <span className="cover-btns">
                {COVER_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={'cover-b' + (o.value === 'total' ? ' on' : '')}
                    onClick={() => onSetCover(o.value)}
                  >
                    {o.label}
                  </button>
                ))}
              </span>
            </div>
          )}
        </div>
      </aside>
    )
  }

  const classify = () => {
    const total = Number(rollTotal)
    if (!Number.isFinite(total)) return
    const nat = natural === '20' ? 20 : natural === '1' ? 1 : undefined
    setResolution(classifyAttack(ruling, { total, natural: nat }))
  }

  const record = (keepSelection = false) => {
    if (!resolution) return
    const amount = Number(damage)
    if (!Number.isInteger(amount) || amount < 0) return
    onRecordDamage(amount, { crit: resolution.crit, damageType, keepSelection })
    // reset the roll entry for the next attack (LiveScreen keeps the target+attack
    // when keepSelection is set, so the DM can immediately roll the next swing).
    setRollTotal('')
    setNatural('')
    setResolution(null)
    setDamage('')
  }

  return (
    <aside className="ruling-card">
      <div className="rc-head">
        <Die /> Attack roll
      </div>
      <div className="rc-body">
        <p className="rc-intent">
          <b>{actorName}</b> attacks <b>{targetName}</b>.
        </p>

        {canPickMode && onSetMode && (
          <div className="mode-toggle" role="group" aria-label="Attack mode">
            <span className="mode-label">This weapon can be used either way:</span>
            <span className="mode-btns">
              <button
                type="button"
                className={'mode-b' + (attackMode === 'melee' ? ' on' : '')}
                onClick={() => onSetMode('melee')}
              >
                Melee
              </button>
              <button
                type="button"
                className={'mode-b' + (attackMode === 'ranged' ? ' on' : '')}
                onClick={() => onSetMode('ranged')}
              >
                Thrown / ranged
              </button>
            </span>
          </div>
        )}

        {ruling.needsGeometry && (
          <div className={'geo' + (ruling.assumedInRange && within5ft === undefined ? ' assumed' : '')}>
            <span className="geo-q">
              {within5ft === undefined ? 'Assuming within 5 ft (melee).' : 'Range confirmed.'}
            </span>
            <span className="geo-btns">
              <button
                type="button"
                className={'geo-b' + (within5ft === true ? ' on' : '')}
                onClick={() => onSetWithin5ft(true)}
              >
                In range
              </button>
              <button
                type="button"
                className={'geo-b' + (within5ft === false ? ' on' : '')}
                onClick={() => onSetWithin5ft(false)}
              >
                Not adjacent
              </button>
            </span>
          </div>
        )}

        {ruling.needsRangedMeleeCheck && onSetEnemyWithin5ft && (
          <div className={'geo' + (enemyWithin5ft === undefined ? ' assumed' : '')}>
            <span className="geo-q">Is an enemy within 5 ft of you? (ranged in melee)</span>
            <span className="geo-btns">
              <button
                type="button"
                className={'geo-b' + (enemyWithin5ft === true ? ' on' : '')}
                onClick={() => onSetEnemyWithin5ft(true)}
              >
                Yes
              </button>
              <button
                type="button"
                className={'geo-b' + (enemyWithin5ft === false ? ' on' : '')}
                onClick={() => onSetEnemyWithin5ft(false)}
              >
                No
              </button>
            </span>
          </div>
        )}

        <div className="roll-hero">
          <div className="formula display num">{ruling.headline}</div>
          {ruling.beat && (
            <div className="beat">
              must beat <b className="num">{ruling.beat.label}</b>
            </div>
          )}
        </div>

        {onSetCover && (
          <div className="cover-row">
            <span className="cover-label">Cover</span>
            <span className="cover-btns">
              {COVER_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  className={'cover-b' + ((cover ?? 'none') === o.value ? ' on' : '')}
                  onClick={() => onSetCover(o.value)}
                >
                  {o.label}
                </button>
              ))}
            </span>
          </div>
        )}

        {(onToggleForceAdv || onToggleForceDis) && (
          <div className="cover-row dm-adv-row">
            <span className="cover-label">DM call</span>
            <span className="cover-btns">
              <button
                type="button"
                className={'cover-b adv' + (forceAdv ? ' on' : '')}
                onClick={onToggleForceAdv}
                aria-pressed={forceAdv}
              >
                ▲ Advantage
              </button>
              <button
                type="button"
                className={'cover-b dis' + (forceDis ? ' on' : '')}
                onClick={onToggleForceDis}
                aria-pressed={forceDis}
              >
                ▼ Disadvantage
              </button>
            </span>
          </div>
        )}

        {ruling.advSources.length > 0 && (
          <ul className="sources">
            {ruling.advSources.map((s, i) => (
              <li key={i} className={s.dir}>
                {s.dir === 'adv' ? '▲' : '▼'} {s.reason}
              </li>
            ))}
          </ul>
        )}

        {ruling.onHit && (
          <div className="onhit">
            <div className="lbl">On hit</div>
            <div className="dmg display num">{ruling.onHit.damage}</div>
            {ruling.onHit.modifiers.map((m, i) => (
              <p key={i} className="flag">
                {m.instruction}
              </p>
            ))}
          </div>
        )}

        {ruling.caveats.length > 0 && (
          <div className="caveats">
            {ruling.caveats.map((c, i) => (
              <p key={i} className="caveat">
                ⚠ {c}
              </p>
            ))}
          </div>
        )}

        {ruling.coach.length > 0 && (
          <ul className="coach">
            {ruling.coach.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        )}

        {/* record flow */}
        {!resolution ? (
          <div className="record">
            <label className="rec-row">
              <span>Total{modHint ? ` (die ${modHint})` : ''}</span>
              <input
                className="num"
                inputMode="numeric"
                value={rollTotal}
                onChange={(e) => setRollTotal(e.target.value)}
                placeholder={modHint ? `die ${modHint}` : 'die + mod'}
                aria-label="d20 total (die plus modifier)"
              />
            </label>
            <p className="rec-hint">
              Enter the <b>total</b> — the number on the die {modHint ? <b>{modHint}</b> : 'plus your modifier'}, not
              the raw die.
            </p>
            <div className="nat-prompt">
              <span className="nat-q">Natural 20 or 1 on the die?</span>
              <div className="nat-btns">
                <button
                  type="button"
                  className={'nat-b crit' + (natural === '20' ? ' on' : '')}
                  onClick={() => setNatural(natural === '20' ? '' : '20')}
                  aria-pressed={natural === '20'}
                >
                  ★ Nat 20 — crit
                </button>
                <button
                  type="button"
                  className={'nat-b fumble' + (natural === '1' ? ' on' : '')}
                  onClick={() => setNatural(natural === '1' ? '' : '1')}
                  aria-pressed={natural === '1'}
                >
                  ✕ Nat 1 — miss
                </button>
              </div>
            </div>
            <button type="button" className="btn" onClick={classify} disabled={rollTotal === '' && natural === ''}>
              Resolve
            </button>
          </div>
        ) : resolution.outcome === 'miss' ? (
          <div className={'outcome miss' + (resolution.fumble ? ' fumble' : '')}>
            <p className="miss-label">{resolution.fumble ? '✕ Critical miss!' : 'Miss.'}</p>
            <button type="button" className="btn ghost" onClick={() => setResolution(null)}>
              New attack
            </button>
          </div>
        ) : (
          <div className={'outcome hit' + (resolution.crit ? ' crit' : '')}>
            <p className="hit-label">
              {resolution.crit ? '★ CRITICAL HIT!' : 'Hit!'}
            </p>
            {resolution.crit && resolution.critInstruction && <p className="crit-instr">{resolution.critInstruction}</p>}
            {resolution.modifiers.map((m, i) => (
              <p key={i} className="flag">
                {m.instruction}
              </p>
            ))}
            <div className="dmg-entry">
              <div className="dmg-formula-reminder">
                Roll <b>{ruling.onHit?.damage ?? 'damage'}</b> and enter the <b>total</b>
                {resolution.crit ? ' (dice twice)' : ''}.
              </div>
              <label className="rec-row">
                <span>Total damage</span>
                <input
                  className="num"
                  inputMode="numeric"
                  value={damage}
                  onChange={(e) => setDamage(e.target.value)}
                  placeholder={`e.g. die + ${damageBonus ?? '?'}`}
                  aria-label="Total damage dealt"
                />
              </label>
            </div>
            <div className="rec-actions">
              <button type="button" className="btn" onClick={() => record(false)} disabled={damage === ''}>
                Apply damage
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => record(true)}
                disabled={damage === ''}
                title="Apply, then keep this target + attack for the next swing (multiattack / Extra Attack)"
              >
                Apply & next swing →
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}

function Die() {
  return (
    <svg className="die" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 2 3 7.5v9L12 22l9-5.5v-9L12 2Z" />
      <path d="M12 2v20M3 7.5 12 12l9-4.5M3 16.5 12 12l9 4.5" />
    </svg>
  )
}
