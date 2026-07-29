import { useMemo, useState } from 'react'
import { useCombat } from '../useCombat'
import {
  adjudicateAttack,
  applyActiveFeatures,
  attackSpellToAttack,
  buildExpiry,
  concentrationCheckDC,
  concentrationTag,
  featureTag,
  isConcentrationTag,
} from '../../engine'
import type { Ability, Attack, AttackMode, Combatant, Feature, HealSpell, Spell } from '../../domain/types'
import type { Cover } from '../../engine'
import type { ActiveCombat, CombatantSnapshot, LiveCombatant } from '../../domain/combat'
import { InitiativeRail } from './InitiativeRail'
import { ActionPicker } from './ActionPicker'
import { RulingCard } from './RulingCard'
import { SavePanel } from './SavePanel'
import { HealPanel } from './HealPanel'

/** Pre-filled values for the save panel when opened by casting a save-spell. */
interface SavePrefill {
  ability: Ability
  dc: number
  effect: string
  onFailCondition?: string
  /** the save's damage dice/type, if any (e.g. "2d8" thunder) — enables the rolled-
   *  damage entry + per-target full/half application. */
  damageDice?: string
  damageType?: string
}

/** Rebuild an adjudicator Combatant from a live snapshot + derived conditions, then
 *  apply any active toggleable features (e.g. Rage → b/p/s resistance). Active
 *  features are tracked as tags in the live conditions. */
function toCombatant(snap: CombatantSnapshot, conditions: string[], hpCurrent: number): Combatant {
  const base: Combatant = {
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
    features: snap.features,
    isPC: snap.isPC,
    coaching: snap.coaching,
  }
  return applyActiveFeatures(base, new Set(conditions))
}

interface Props {
  initialCombat: ActiveCombat
  onEndCombat: () => void
  /** report the live combat up so the shell's combats list stays in sync (switcher). */
  onChange?: (combat: ActiveCombat) => void
}

/** The live-play loop: initiative → target + attack → ruling → record → undo. */
export function LiveScreen({ initialCombat, onEndCombat, onChange }: Props) {
  const { combat, live, actions } = useCombat(initialCombat, { persist: true, onChange })

  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null)
  const [selectedAttackName, setSelectedAttackName] = useState<string | null>(null)
  /** an attack-spell converted to an Attack (Fire Bolt etc.), when casting one. */
  const [castAttack, setCastAttack] = useState<Attack | null>(null)
  const [within5ft, setWithin5ft] = useState<boolean | undefined>(undefined)
  /** for ranged attacks: is an enemy within 5 ft of the attacker? */
  const [enemyWithin5ft, setEnemyWithin5ft] = useState<boolean | undefined>(undefined)
  /** target's cover for this attack. */
  const [cover, setCover] = useState<Cover>('none')
  /** explicit mode override for versatile/thrown weapons; null = use the default. */
  const [modeOverride, setModeOverride] = useState<AttackMode | null>(null)
  /** DM manual advantage/disadvantage override for this attack (situational rulings). */
  const [forceAdv, setForceAdv] = useState(false)
  const [forceDis, setForceDis] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  /** pre-filled values when a save-spell opens the save panel. */
  const [savePrefill, setSavePrefill] = useState<SavePrefill | null>(null)
  /** a pending concentration check after a concentrating combatant took damage. */
  const [concPrompt, setConcPrompt] = useState<{ id: string; name: string; dc: number; spell: string } | null>(null)
  /** a heal spell being cast (opens the heal panel). */
  const [healSpell, setHealSpell] = useState<HealSpell | null>(null)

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
    return adjudicateAttack(actorC, selectedAttack, targetC, {
      attackMode,
      within5ft,
      enemyWithin5ft,
      cover,
      forceAdvantage: forceAdv,
      forceDisadvantage: forceDis,
    })
  }, [activeSnap, active, targetSnap, target, selectedAttack, attackMode, within5ft, enemyWithin5ft, cover, forceAdv, forceDis])

  const resetInteraction = () => {
    setSelectedAttackName(null)
    setCastAttack(null)
    setWithin5ft(undefined)
    setEnemyWithin5ft(undefined)
    setCover('none')
    setModeOverride(null)
    setForceAdv(false)
    setForceDis(false)
  }

  const onAdvanceTurn = () => {
    actions.advanceTurn()
    setSelectedTargetId(null)
    resetInteraction()
    setSavePrefill(null)
    setSaveOpen(false)
  }

  /** Toggle a feature (e.g. Rage) on the active combatant: add/remove its tag.
   *  A feature flagged expiresStartOfNextTurn (Reckless Attack) carries a start-of-turn
   *  expiry keyed to the user, so it auto-clears when their next turn begins (RAW:
   *  "until the start of your next turn" — the user's turn, not the round rollover). */
  const onToggleFeature = (featureName: string) => {
    if (!active) return
    const tag = featureTag(featureName)
    if (active.conditions.some((c) => c.key === tag)) {
      actions.removeCondition(active.instanceId, tag)
      return
    }
    const feature = activeSnap?.features?.find((f) => f.name === featureName)
    const expiry = feature?.expiresStartOfNextTurn
      ? buildExpiry('start-of-turn', active.instanceId)
      : undefined
    actions.addCondition(active.instanceId, { key: tag, isFreeform: true, expiry })
  }

  /** Use a feature-action (Breath Weapon): open the save panel pre-filled from it. */
  const onUseFeatureAction = (feature: Feature) => {
    if (!feature.action) return
    const a = feature.action
    const parts = [feature.name]
    if (a.area) parts.push(a.area)
    if (a.damageDice) parts.push(`${a.damageDice} ${a.damageType ?? ''}`.trim())
    setSavePrefill({
      ability: a.saveAbility,
      dc: a.dc,
      effect: parts.join(' · '),
      onFailCondition: a.onFailCondition,
      damageDice: a.damageDice,
      damageType: a.damageType,
    })
    setSaveOpen(true)
  }

  /** If a combatant that's concentrating just took damage, queue a CON check banner. */
  const maybePromptConcentration = (t: LiveCombatant, damage: number) => {
    const conc = t.conditions.find((c) => isConcentrationTag(c.key))
    if (!conc || damage <= 0) return
    const spell = conc.key.split(': ')[1] ?? 'a spell'
    setConcPrompt({ id: t.instanceId, name: t.name, dc: concentrationCheckDC(damage), spell })
  }

  /** Open the save flow for a pending concentration check (CON save vs the DC). */
  const rollConcentration = () => {
    if (!concPrompt) return
    setSavePrefill({ ability: 'con', dc: concPrompt.dc, effect: `Concentration (${concPrompt.spell})` })
    setSaveOpen(true)
    setConcPrompt(null)
  }

  /** Route a spell: attack-spell → the attack path; save-spell → the save panel.
   *  Concentration spells mark the caster so damage later triggers a CON check. */
  const onCastSpell = (spell: Spell) => {
    if (spell.concentration && active) {
      // Only one concentration effect at a time — drop any prior marker first.
      for (const c of active.conditions) {
        if (isConcentrationTag(c.key)) actions.removeCondition(active.instanceId, c.key)
      }
      actions.addCondition(active.instanceId, { key: concentrationTag(spell.name), isFreeform: true })
    }
    if (spell.kind === 'attack') {
      setSelectedAttackName(null)
      setModeOverride(null)
      setWithin5ft(undefined)
      setCastAttack(attackSpellToAttack(spell))
    } else if (spell.kind === 'save') {
      // include the area/damage in the effect label so the DM sees the shape.
      const parts = [spell.name]
      if (spell.area) parts.push(spell.area)
      if (spell.damageDice) parts.push(`${spell.damageDice} ${spell.damageType ?? ''}`.trim())
      setSavePrefill({
        ability: spell.saveAbility,
        dc: activeSnap?.spellSaveDC ?? 10,
        effect: parts.join(' · '),
        onFailCondition: spell.onFailCondition,
        damageDice: spell.damageDice ?? undefined,
        damageType: spell.damageType ?? undefined,
      })
      setSaveOpen(true)
    } else {
      // heal spell → open the heal panel (pick target + enter rolled HP)
      setHealSpell(spell)
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <span className="logo display">
          <b>g</b>imble
        </span>
        <span className="round-chip num">
          <input
            className="combat-name-edit"
            value={combat.name}
            onChange={(e) => actions.rename(e.target.value)}
            aria-label="Fight name"
            title="Rename this fight"
          />{' '}
          · Round <b>{live.round}</b> · Turn <b>{active?.name ?? '—'}</b>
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
          onRemoveCondition={(target, key) => actions.removeCondition(target, key)}
          onDamage={(target, amount) => {
            actions.applyDamage(target, amount)
            const t = ordered.find((c) => c.instanceId === target)
            if (t) maybePromptConcentration(t, amount)
          }}
          onHeal={(target, amount) => actions.applyHeal(target, amount)}
          onTempHP={(target, amount) => actions.applyTempHP(target, amount)}
          onDeathSave={(target, result) => actions.recordDeathSave(target, result)}
        />

        {active && activeSnap ? (
          <ActionPicker
            actor={active}
            attacks={activeSnap.attacks}
            spells={activeSnap.spells}
            features={activeSnap.features}
            activeFeatureNames={new Set(active.conditions.map((c) => c.key))}
            selectedAttackName={selectedAttackName}
            onSelectAttack={(name) => {
              setCastAttack(null)
              setSelectedAttackName(name)
              setWithin5ft(undefined)
              setModeOverride(null)
            }}
            onCastSpell={onCastSpell}
            onToggleFeature={onToggleFeature}
            onUseFeatureAction={onUseFeatureAction}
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
              enemyWithin5ft={enemyWithin5ft}
              onSetEnemyWithin5ft={setEnemyWithin5ft}
              cover={cover}
              onSetCover={setCover}
              onSetWithin5ft={setWithin5ft}
              forceAdv={forceAdv}
              forceDis={forceDis}
              onToggleForceAdv={() => {
                setForceAdv((v) => !v)
                setForceDis(false)
              }}
              onToggleForceDis={() => {
                setForceDis((v) => !v)
                setForceAdv(false)
              }}
              onRecordDamage={(amount, opts) => {
                actions.applyDamage(target.instanceId, amount, opts)
                maybePromptConcentration(target, amount)
                // "next swing" keeps the same target + attack + geometry so the DM can
                // immediately roll the next multiattack/Extra Attack hit.
                if (!opts.keepSelection) resetInteraction()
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

      {concPrompt && (
        <div className="conc-banner" role="alert">
          <span>
            <b>{concPrompt.name}</b> took damage while concentrating on <b>{concPrompt.spell}</b> — Concentration check:{' '}
            <b className="num">CON save DC {concPrompt.dc}</b>.
          </span>
          <span className="conc-actions">
            <button type="button" className="btn" onClick={rollConcentration}>
              Roll the save →
            </button>
            <button type="button" className="btn ghost" onClick={() => setConcPrompt(null)}>
              Dismiss
            </button>
          </span>
        </div>
      )}

      {saveOpen && (
        <SavePanel
          combatants={ordered}
          snapshots={combat.snapshots}
          prefill={savePrefill ?? undefined}
          onApplyCondition={(target, condition) => actions.addCondition(target, condition)}
          onApplyDamage={(target, amount) =>
            actions.applyDamage(target, amount, { damageType: savePrefill?.damageType })
          }
          onClose={() => {
            setSaveOpen(false)
            setSavePrefill(null)
          }}
        />
      )}

      {healSpell && active && (
        <HealPanel
          spell={healSpell}
          casterName={active.name}
          combatants={ordered}
          onApplyHeal={(target, amountHealed) => actions.applyHeal(target, amountHealed)}
          onClose={() => setHealSpell(null)}
        />
      )}
    </div>
  )
}
