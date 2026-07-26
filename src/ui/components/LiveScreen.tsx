import { useMemo, useState } from 'react'
import { useCombat } from '../useCombat'
import { adjudicateAttack, attackSpellToAttack } from '../../engine'
import type { Ability, Attack, AttackMode, Combatant, Spell } from '../../domain/types'
import type { ActiveCombat, CombatantSnapshot } from '../../domain/combat'
import { InitiativeRail } from './InitiativeRail'
import { ActionPicker } from './ActionPicker'
import { RulingCard } from './RulingCard'
import { SavePanel } from './SavePanel'

/** Pre-filled values for the save panel when opened by casting a save-spell. */
interface SavePrefill {
  ability: Ability
  dc: number
  effect: string
  onFailCondition?: string
}

/** Rebuild an adjudicator Combatant from a live snapshot + derived conditions. */
function toCombatant(snap: CombatantSnapshot, conditions: string[], hpCurrent: number): Combatant {
  return {
    id: snap.instanceId,
    name: snap.name,
    ac: snap.ac,
    hpCurrent,
    hpMax: snap.hpMax,
    saves: snap.saves,
    passivePerception: snap.passivePerception,
    initiativeBonus: 0, // not needed post-combat-start; adjudication ignores it
    conditions,
    damageResistances: snap.damageResistances,
    damageImmunities: snap.damageImmunities,
    damageVulnerabilities: snap.damageVulnerabilities,
    attacks: snap.attacks,
    isPC: snap.isPC,
    coaching: snap.coaching,
  }
}

interface Props {
  initialCombat: ActiveCombat
  onEndCombat: () => void
}

/** The live-play loop: initiative → target + attack → ruling → record → undo. */
export function LiveScreen({ initialCombat, onEndCombat }: Props) {
  const { combat, live, actions } = useCombat(initialCombat, { persist: true })

  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null)
  const [selectedAttackName, setSelectedAttackName] = useState<string | null>(null)
  /** an attack-spell converted to an Attack (Fire Bolt etc.), when casting one. */
  const [castAttack, setCastAttack] = useState<Attack | null>(null)
  const [within5ft, setWithin5ft] = useState<boolean | undefined>(undefined)
  /** explicit mode override for versatile/thrown weapons; null = use the default. */
  const [modeOverride, setModeOverride] = useState<AttackMode | null>(null)
  const [saveOpen, setSaveOpen] = useState(false)
  /** pre-filled values when a save-spell opens the save panel. */
  const [savePrefill, setSavePrefill] = useState<SavePrefill | null>(null)

  const ordered = live.combatants
  const active = ordered[live.turnIndex]
  const activeSnap = combat.snapshots.find((s) => s.instanceId === active?.instanceId)
  const target = ordered.find((c) => c.instanceId === selectedTargetId) ?? null
  const targetSnap = combat.snapshots.find((s) => s.instanceId === selectedTargetId)

  // The action being adjudicated: a selected weapon attack, or a cast attack-spell.
  const selectedAttack = castAttack ?? activeSnap?.attacks.find((a) => a.name === selectedAttackName) ?? null
  const canPickMode = !!selectedAttack?.canMelee && !!selectedAttack?.canRanged
  // Effective mode: an explicit override wins; else default to melee if capable.
  const attackMode: AttackMode = modeOverride ?? (selectedAttack?.canMelee ? 'melee' : 'ranged')

  const ruling = useMemo(() => {
    if (!activeSnap || !active || !targetSnap || !target || !selectedAttack) return null
    const actorC = toCombatant(
      activeSnap,
      active.conditions.map((c) => c.key),
      active.hpCurrent,
    )
    const targetC = toCombatant(
      targetSnap,
      target.conditions.map((c) => c.key),
      target.hpCurrent,
    )
    return adjudicateAttack(actorC, selectedAttack, targetC, { attackMode, within5ft })
  }, [activeSnap, active, targetSnap, target, selectedAttack, attackMode, within5ft])

  const resetInteraction = () => {
    setSelectedAttackName(null)
    setCastAttack(null)
    setWithin5ft(undefined)
    setModeOverride(null)
  }

  const onAdvanceTurn = () => {
    actions.advanceTurn()
    setSelectedTargetId(null)
    resetInteraction()
    setSavePrefill(null)
    setSaveOpen(false)
  }

  /** Route a spell: attack-spell → the attack path; save-spell → the save panel. */
  const onCastSpell = (spell: Spell) => {
    if (spell.kind === 'attack') {
      setSelectedAttackName(null)
      setModeOverride(null)
      setWithin5ft(undefined)
      setCastAttack(attackSpellToAttack(spell))
    } else {
      setSavePrefill({
        ability: spell.saveAbility,
        dc: activeSnap?.spellSaveDC ?? 10,
        effect: spell.name,
        onFailCondition: spell.onFailCondition,
      })
      setSaveOpen(true)
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <span className="logo display">
          <b>g</b>imble
        </span>
        <span className="round-chip num">
          Round <b>{live.round}</b> · Turn <b>{active?.name ?? '—'}</b>
        </span>
        <div className="topbar-actions">
          <button type="button" className="btn ghost" onClick={() => setSaveOpen(true)}>
            Call save
          </button>
          <button type="button" className="btn ghost" onClick={onEndCombat}>
            End combat
          </button>
          <button type="button" className="btn ghost" onClick={actions.undo} disabled={!actions.canUndo}>
            Undo
          </button>
          <button type="button" className="btn" onClick={onAdvanceTurn}>
            Next turn →
          </button>
        </div>
      </header>

      <main className="layout">
        <InitiativeRail
          combatants={ordered}
          activeInstanceId={active?.instanceId ?? ''}
          selectedTargetId={selectedTargetId}
          onSelectTarget={(id) => {
            setSelectedTargetId(id)
            resetInteraction()
          }}
        />

        {active && activeSnap ? (
          <ActionPicker
            actor={active}
            attacks={activeSnap.attacks}
            spells={activeSnap.spells}
            selectedAttackName={selectedAttackName}
            onSelectAttack={(name) => {
              setCastAttack(null)
              setSelectedAttackName(name)
              setWithin5ft(undefined)
              setModeOverride(null)
            }}
            onCastSpell={onCastSpell}
          />
        ) : (
          <section className="panel action-panel" />
        )}

        <div className="ruling-col">
          {ruling && target && active ? (
            <RulingCard
              ruling={ruling}
              actorName={active.name}
              targetName={target.name}
              within5ft={within5ft}
              damageType={selectedAttack?.damageType ?? undefined}
              damageBonus={selectedAttack?.damageBonus ?? undefined}
              attackMode={attackMode}
              canPickMode={canPickMode}
              onSetMode={setModeOverride}
              onSetWithin5ft={setWithin5ft}
              onRecordDamage={(amount, opts) => {
                actions.applyDamage(target.instanceId, amount, opts)
                resetInteraction()
              }}
            />
          ) : (
            <aside className="ruling-card placeholder">
              <p>
                {!selectedTargetId
                  ? `Whose turn is it? ${active?.name ?? 'This combatant'} is up — tap a target in the initiative list.`
                  : 'Now choose an attack above to get a ruling.'}
              </p>
            </aside>
          )}
        </div>
      </main>

      {saveOpen && (
        <SavePanel
          combatants={ordered}
          snapshots={combat.snapshots}
          prefill={savePrefill ?? undefined}
          onApplyCondition={(target, condition) => actions.addCondition(target, condition)}
          onClose={() => {
            setSaveOpen(false)
            setSavePrefill(null)
          }}
        />
      )}
    </div>
  )
}
