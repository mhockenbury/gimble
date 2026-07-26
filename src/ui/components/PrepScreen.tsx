import { useMemo, useState } from 'react'
import type { ActiveCombat } from '../../domain/combat'
import type { Ability } from '../../domain/types'
import {
  buildCombat,
  expandRoster,
  instanceNames,
  type EnemyEntry,
  type EncounterSpec,
  type InitiativeEntry,
  type PartyMember,
} from '../../domain/prep'
import { creatureExists } from '../../domain/creatures'
import { rollInitiative, resolveInitiativeOrder } from '../../domain/initiative'
import { useParty } from '../useParty'
import { CreatureInput } from './CreatureInput'

const noSaves = (): Record<Ability, number> => ({ str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 })

let pcSeq = 0

interface Props {
  onStart: (combat: ActiveCombat) => void
  /** a persisted fight found on load; when present, offer to resume it. */
  resumable?: ActiveCombat | null
  onResume?: () => void
  onDiscardResume?: () => void
}

/** Minimal prep: add enemies by name + count, roster PCs, set initiative, start. */
export function PrepScreen({ onStart, resumable, onResume, onDiscardResume }: Props) {
  const [name, setName] = useState('Encounter')
  const [enemies, setEnemies] = useState<EnemyEntry[]>([])
  const [party, setParty] = useState<PartyMember[]>([])
  const [phase, setPhase] = useState<'build' | 'initiative'>('build')
  const { pcs: savedPCs } = useParty()

  /** Add a saved PC to this encounter's party (skip if already added). */
  const addSavedPC = (id: string) => {
    const saved = savedPCs.find((p) => p.id === id)
    if (!saved || party.some((p) => p.id === saved.id)) return
    // Strip persistence-only fields; keep the PartyMember shape.
    const { source: _source, updatedAt: _updatedAt, ...member } = saved
    setParty((prev) => [...prev, member])
  }

  const spec: EncounterSpec = useMemo(() => ({ name, party, enemies }), [name, party, enemies])
  const combatants = useMemo(() => (phase === 'initiative' ? expandRoster(spec) : []), [phase, spec])

  const addEnemy = (creatureName: string) => {
    if (!creatureExists(creatureName)) return
    setEnemies((prev) => {
      const existing = prev.find((e) => e.creatureName === creatureName)
      if (existing) return prev.map((e) => (e === existing ? { ...e, count: e.count + 1 } : e))
      return [...prev, { creatureName, count: 1 }]
    })
  }
  const setCount = (creatureName: string, delta: number) =>
    setEnemies((prev) =>
      prev
        .map((e) => (e.creatureName === creatureName ? { ...e, count: e.count + delta } : e))
        .filter((e) => e.count > 0),
    )
  const removeEnemy = (creatureName: string) =>
    setEnemies((prev) => prev.filter((e) => e.creatureName !== creatureName))

  const addPC = () => {
    pcSeq += 1
    setParty((prev) => [
      ...prev,
      {
        id: `pc-${pcSeq}`,
        name: `Character ${prev.length + 1}`,
        ac: 15,
        saves: noSaves(),
        passivePerception: 12,
        initiativeBonus: 0,
        attacks: [],
        coaching: true,
      },
    ])
  }
  const updatePC = (id: string, patch: Partial<PartyMember>) =>
    setParty((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  const removePC = (id: string) => setParty((prev) => prev.filter((p) => p.id !== id))

  const canProceed = party.length > 0 && enemies.length > 0

  if (phase === 'build') {
    return (
      <div className="prep">
        {resumable && onResume && (
          <div className="resume-banner" role="status">
            <span>
              A fight is in progress —{' '}
              <b>{resumable.snapshots.length} combatants</b>, {resumable.events.length} action
              {resumable.events.length === 1 ? '' : 's'} recorded.
            </span>
            <span className="resume-actions">
              <button type="button" className="btn" onClick={onResume}>
                Resume fight →
              </button>
              <button type="button" className="btn ghost" onClick={onDiscardResume}>
                Discard
              </button>
            </span>
          </div>
        )}
        <header className="prep-head">
          <input className="enc-name display" value={name} onChange={(e) => setName(e.target.value)} aria-label="Encounter name" />
          <button type="button" className="btn" disabled={!canProceed} onClick={() => setPhase('initiative')}>
            Set initiative →
          </button>
        </header>

        <div className="prep-cols">
          <section className="prep-panel">
            <div className="col-label">Enemies</div>
            <CreatureInput onAdd={addEnemy} />
            <ul className="entry-list">
              {enemies.map((e) => (
                <li key={e.creatureName} className="entry">
                  <div className="entry-main">
                    <span className="entry-name">{e.creatureName}</span>
                    <span className="entry-preview">{instanceNames(e.creatureName, e.count).join(', ')}</span>
                  </div>
                  <div className="qty">
                    <button type="button" onClick={() => setCount(e.creatureName, -1)} aria-label={`Fewer ${e.creatureName}`}>
                      −
                    </button>
                    <span className="n num">{e.count}</span>
                    <button type="button" onClick={() => setCount(e.creatureName, 1)} aria-label={`More ${e.creatureName}`}>
                      +
                    </button>
                  </div>
                  <button type="button" className="entry-del" onClick={() => removeEnemy(e.creatureName)} aria-label={`Remove ${e.creatureName}`}>
                    ✕
                  </button>
                </li>
              ))}
              {enemies.length === 0 && <li className="entry-empty">No enemies yet — search above.</li>}
            </ul>
          </section>

          <section className="prep-panel">
            <div className="col-label">Party</div>
            <ul className="entry-list">
              {party.map((p) => (
                <li key={p.id} className="pc-entry">
                  <input
                    className="pc-name"
                    value={p.name}
                    onChange={(e) => updatePC(p.id, { name: e.target.value })}
                    aria-label="Character name"
                  />
                  <label className="pc-field">
                    AC
                    <input
                      className="num"
                      inputMode="numeric"
                      value={p.ac}
                      onChange={(e) => updatePC(p.id, { ac: Number(e.target.value) || 0 })}
                      aria-label={`${p.name} AC`}
                    />
                  </label>
                  <label className="pc-field">
                    Init +
                    <input
                      className="num"
                      inputMode="numeric"
                      value={p.initiativeBonus}
                      onChange={(e) => updatePC(p.id, { initiativeBonus: Number(e.target.value) || 0 })}
                      aria-label={`${p.name} initiative bonus`}
                    />
                  </label>
                  <label className="pc-toggle">
                    <input
                      type="checkbox"
                      checked={p.coaching}
                      onChange={(e) => updatePC(p.id, { coaching: e.target.checked })}
                    />
                    coach
                  </label>
                  <button type="button" className="entry-del" onClick={() => removePC(p.id)} aria-label={`Remove ${p.name}`}>
                    ✕
                  </button>
                </li>
              ))}
              {party.length === 0 && <li className="entry-empty">No characters yet.</li>}
            </ul>

            {savedPCs.length > 0 && (
              <div className="saved-pcs">
                <div className="saved-label">Saved characters</div>
                <div className="saved-chips">
                  {savedPCs.map((p) => {
                    const added = party.some((m) => m.id === p.id)
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={'saved-chip' + (added ? ' added' : '')}
                        disabled={added}
                        onClick={() => addSavedPC(p.id)}
                      >
                        {added ? '✓ ' : '+ '}
                        {p.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <button type="button" className="btn ghost add-pc" onClick={addPC}>
              + Add blank character
            </button>
          </section>
        </div>
      </div>
    )
  }

  return <InitiativeStep spec={spec} combatants={combatants} onBack={() => setPhase('build')} onStart={onStart} />
}

/** Seed PC HP fields from each PC combatant's sheet hpMax (0 → left blank). */
function prefillHp(combatants: ReturnType<typeof expandRoster>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const c of combatants) {
    if (c.isPC && c.hpMax > 0) out[c.id] = String(c.hpMax)
  }
  return out
}

/**
 * Second prep phase. Enemy initiative is auto-rolled (d20 + SRD bonus) on entry —
 * the sanctioned dice exception (see decisions.md). PCs enter the raw d20 they
 * physically rolled; gimble adds each PC's initiative bonus. PC HP is entered too.
 */
function InitiativeStep({
  spec,
  combatants,
  onBack,
  onStart,
}: {
  spec: EncounterSpec
  combatants: ReturnType<typeof expandRoster>
  onBack: () => void
  onStart: (combat: ActiveCombat) => void
}) {
  // Enemy initiative: auto-rolled once on mount, editable thereafter (string = final total).
  const [enemyInit, setEnemyInit] = useState<Record<string, string>>(() => {
    const rolled: Record<string, string> = {}
    for (const c of combatants) {
      if (!c.isPC) rolled[c.id] = String(rollInitiative(c.initiativeBonus))
    }
    return rolled
  })
  // PC entry: the raw d20 the player called out (gimble adds their bonus).
  const [pcRoll, setPcRoll] = useState<Record<string, string>>({})
  // Pre-fill HP from the character sheet's hpMax when we have it (still editable).
  const [hpCur, setHpCur] = useState<Record<string, string>>(() => prefillHp(combatants))
  const [hpMax, setHpMax] = useState<Record<string, string>>(() => prefillHp(combatants))

  const rerollEnemies = () =>
    setEnemyInit(() => {
      const rolled: Record<string, string> = {}
      for (const c of combatants) if (!c.isPC) rolled[c.id] = String(rollInitiative(c.initiativeBonus))
      return rolled
    })

  const finalInitiative = (c: (typeof combatants)[number]): number =>
    c.isPC ? (Number(pcRoll[c.id]) || 0) + c.initiativeBonus : Number(enemyInit[c.id]) || 0

  const start = () => {
    const raw = combatants.map((c) => ({ instanceId: c.id, initiative: finalInitiative(c) }))
    const initiative: InitiativeEntry[] = resolveInitiativeOrder(raw)
    const hp: Record<string, { current: number; max: number }> = {}
    for (const c of combatants) {
      if (c.isPC) {
        const max = Number(hpMax[c.id]) || 1
        const current = hpCur[c.id] === undefined || hpCur[c.id] === '' ? max : Number(hpCur[c.id])
        hp[c.id] = { current, max }
      }
    }
    onStart(buildCombat(spec, combatants, initiative, hp))
  }

  const pcs = combatants.filter((c) => c.isPC)
  const pcsReady = pcs.every((c) => (Number(hpMax[c.id]) || 0) > 0 && pcRoll[c.id] !== undefined && pcRoll[c.id] !== '')

  return (
    <div className="prep">
      <header className="prep-head">
        <button type="button" className="btn ghost" onClick={onBack}>
          ← Back
        </button>
        <span className="display init-title">Set initiative</span>
        <button type="button" className="btn" disabled={!pcsReady} onClick={start}>
          Start combat →
        </button>
      </header>

      <p className="init-hint">
        Players roll their own d20 and call it out — enter the raw number, gimble adds their bonus. Enemy initiative is
        rolled for you.
      </p>

      {pcs.length > 0 && (
        <>
          <div className="col-label">Players — enter each d20 roll</div>
          <ul className="init-entry-list">
            {pcs.map((c) => (
              <li key={c.id} className="init-entry">
                <span className="ie-name">
                  {c.name} <span className="ie-kind">PC</span>
                </span>
                <label className="ie-field">
                  d20
                  <input
                    className="num"
                    inputMode="numeric"
                    value={pcRoll[c.id] ?? ''}
                    placeholder="roll"
                    onChange={(e) => setPcRoll((p) => ({ ...p, [c.id]: e.target.value }))}
                    aria-label={`${c.name} d20 roll`}
                  />
                </label>
                <span className="ie-total num">
                  + {c.initiativeBonus} = <b>{finalInitiative(c)}</b>
                </span>
                <span className="ie-hp">
                  <label className="ie-field">
                    HP
                    <input
                      className="num"
                      inputMode="numeric"
                      value={hpCur[c.id] ?? ''}
                      placeholder="cur"
                      onChange={(e) => setHpCur((p) => ({ ...p, [c.id]: e.target.value }))}
                      aria-label={`${c.name} current HP`}
                    />
                  </label>
                  <span className="ie-slash">/</span>
                  <input
                    className="num"
                    inputMode="numeric"
                    value={hpMax[c.id] ?? ''}
                    placeholder="max"
                    onChange={(e) => setHpMax((p) => ({ ...p, [c.id]: e.target.value }))}
                    aria-label={`${c.name} max HP`}
                  />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="col-label init-enemy-label">
        Enemies — rolled by gimble
        <button type="button" className="reroll" onClick={rerollEnemies}>
          ⟳ Reroll
        </button>
      </div>
      <ul className="init-entry-list">
        {combatants
          .filter((c) => !c.isPC)
          .map((c) => (
            <li key={c.id} className="init-entry">
              <span className="ie-name">
                {c.name} <span className="ie-kind">Enemy</span>
              </span>
              <label className="ie-field">
                Init
                <input
                  className="num"
                  inputMode="numeric"
                  value={enemyInit[c.id] ?? ''}
                  onChange={(e) => setEnemyInit((p) => ({ ...p, [c.id]: e.target.value }))}
                  aria-label={`${c.name} initiative`}
                />
              </label>
              <span className="ie-hp srd">HP {c.hpMax} (SRD)</span>
            </li>
          ))}
      </ul>
    </div>
  )
}
