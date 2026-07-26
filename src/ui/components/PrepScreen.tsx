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
import { CreatureInput } from './CreatureInput'

const noSaves = (): Record<Ability, number> => ({ str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 })

let pcSeq = 0

interface Props {
  onStart: (combat: ActiveCombat) => void
}

/** Minimal prep: add enemies by name + count, roster PCs, set initiative, start. */
export function PrepScreen({ onStart }: Props) {
  const [name, setName] = useState('Encounter')
  const [enemies, setEnemies] = useState<EnemyEntry[]>([])
  const [party, setParty] = useState<PartyMember[]>([])
  const [phase, setPhase] = useState<'build' | 'initiative'>('build')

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
            <button type="button" className="btn ghost add-pc" onClick={addPC}>
              + Add character
            </button>
          </section>
        </div>
      </div>
    )
  }

  return <InitiativeStep spec={spec} combatants={combatants} onBack={() => setPhase('build')} onStart={onStart} />
}

/** Second prep phase: enter initiative (+ PC current/max HP) then start combat. */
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
  const [init, setInit] = useState<Record<string, string>>({})
  const [hpCur, setHpCur] = useState<Record<string, string>>({})
  const [hpMax, setHpMax] = useState<Record<string, string>>({})

  const start = () => {
    const initiative: InitiativeEntry[] = combatants.map((c, i) => ({
      instanceId: c.id,
      initiative: Number(init[c.id]) || 0,
      turnOrder: i, // stable entry order as the tiebreak
    }))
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

  const pcsReady = combatants.filter((c) => c.isPC).every((c) => (Number(hpMax[c.id]) || 0) > 0)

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

      <ul className="init-entry-list">
        {combatants.map((c) => (
          <li key={c.id} className="init-entry">
            <span className="ie-name">
              {c.name} <span className="ie-kind">{c.isPC ? 'PC' : 'Enemy'}</span>
            </span>
            <label className="ie-field">
              Init
              <input
                className="num"
                inputMode="numeric"
                value={init[c.id] ?? ''}
                onChange={(e) => setInit((p) => ({ ...p, [c.id]: e.target.value }))}
                aria-label={`${c.name} initiative`}
              />
            </label>
            {c.isPC ? (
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
            ) : (
              <span className="ie-hp srd">HP {c.hpMax} (SRD)</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
