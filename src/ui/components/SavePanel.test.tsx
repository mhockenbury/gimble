// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SavePanel } from './SavePanel'
import type { CombatantSnapshot, LiveCombatant } from '../../domain/combat'
import type { Ability } from '../../domain/types'

const noSaves: Record<Ability, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }

function snap(id: string, name: string, over: Partial<CombatantSnapshot> = {}): CombatantSnapshot {
  return {
    instanceId: id,
    sourceRef: { kind: 'srd', id },
    name,
    ac: 15,
    hpMax: 10,
    hpInitial: 10,
    tempHPInitial: 0,
    saves: { ...noSaves, dex: 2 },
    passivePerception: 9,
    attacks: [],
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    coaching: false,
    initiative: 10,
    turnOrder: 0,
    isPC: false,
    initialConditions: [],
    ...over,
  }
}

function live(id: string, name: string, conditions: string[] = []): LiveCombatant {
  return {
    instanceId: id,
    name,
    ac: 15,
    hpCurrent: 10,
    hpMax: 10,
    tempHP: 0,
    initiative: 10,
    isPC: false,
    coaching: false,
    conditions: conditions.map((key) => ({ key })),
    isAtZeroHP: false,
    isDead: false,
    isDown: false,
    deathSaves: { successes: 0, failures: 0 },
    isStable: false,
  }
}

describe('SavePanel', () => {
  it('runs a DEX save vs DC and shows each target the roll', async () => {
    const user = userEvent.setup()
    const combatants = [live('a', 'Goblin 1'), live('b', 'Goblin 2')]
    const snapshots = [snap('a', 'Goblin 1'), snap('b', 'Goblin 2')]
    render(<SavePanel combatants={combatants} snapshots={snapshots} onApplyCondition={() => {}} onClose={() => {}} />)

    // DEX is the default ability; DC defaults to 15. Select all + show.
    await user.click(screen.getByRole('button', { name: /Select all/ }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))

    expect(screen.getByText(/DEX save · DC 15/)).toBeInTheDocument()
    // both goblins roll 1d20 + 2
    expect(screen.getAllByText(/1d20 \+ 2/).length).toBe(2)
  })

  it('marks an auto-fail for a Paralyzed target on a DEX save', async () => {
    const user = userEvent.setup()
    const combatants = [live('a', 'Ogre', ['paralyzed'])]
    const snapshots = [snap('a', 'Ogre')]
    render(<SavePanel combatants={combatants} snapshots={snapshots} onApplyCondition={() => {}} onClose={() => {}} />)

    await user.click(screen.getByRole('button', { name: /Ogre/ }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))

    expect(screen.getByText(/Automatic fail/i)).toBeInTheDocument()
  })

  it('applies disadvantage on a DEX save for a Restrained target', async () => {
    const user = userEvent.setup()
    const combatants = [live('a', 'Spider Victim', ['restrained'])]
    const snapshots = [snap('a', 'Spider Victim')]
    render(<SavePanel combatants={combatants} snapshots={snapshots} onApplyCondition={() => {}} onClose={() => {}} />)

    await user.click(screen.getByRole('button', { name: /Spider Victim/ }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))

    expect(screen.getByText(/disadvantage/i)).toBeInTheDocument()
  })

  it('applies the on-fail condition when a target is marked Failed', async () => {
    const user = userEvent.setup()
    const applied: { target: string; key: string }[] = []
    const combatants = [live('a', 'Goblin 1')]
    const snapshots = [snap('a', 'Goblin 1')]
    render(
      <SavePanel
        combatants={combatants}
        snapshots={snapshots}
        onApplyCondition={(target, c) => applied.push({ target, key: c.key })}
        onClose={() => {}}
      />,
    )

    // set on-fail condition = Poisoned, target the goblin, show rolls
    await user.selectOptions(screen.getByLabelText(/Condition to apply on a failed save/), 'poisoned')
    await user.click(screen.getByRole('button', { name: 'Goblin 1' }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))

    // mark Failed → Apply Poisoned
    await user.click(screen.getByRole('button', { name: /Failed/ }))
    await user.click(screen.getByRole('button', { name: /Apply Poisoned/ }))

    expect(applied).toEqual([{ target: 'a', key: 'poisoned' }])
    // the button reflects the applied state
    expect(screen.getByRole('button', { name: /✓ Poisoned/ })).toBeInTheDocument()
  })

  it('attaches a turn-boundary expiry (keyed to the target) when a duration is chosen', async () => {
    const user = userEvent.setup()
    const applied: import('../../domain/combat').ConditionInstance[] = []
    const combatants = [live('a', 'Goblin 1')]
    const snapshots = [snap('a', 'Goblin 1')]
    render(
      <SavePanel
        combatants={combatants}
        snapshots={snapshots}
        onApplyCondition={(_t, c) => applied.push(c)}
        onClose={() => {}}
      />,
    )
    await user.selectOptions(screen.getByLabelText(/Condition to apply on a failed save/), 'restrained')
    // duration selector appears once a condition is chosen
    await user.selectOptions(screen.getByLabelText(/How long the condition lasts/), 'end-of-turn')
    await user.click(screen.getByRole('button', { name: 'Goblin 1' }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))
    await user.click(screen.getByRole('button', { name: /Failed/ }))
    await user.click(screen.getByRole('button', { name: /Apply Restrained/ }))

    expect(applied).toHaveLength(1)
    expect(applied[0].expiry).toEqual({ kind: 'end-of-turn', ownerInstanceId: 'a' })
  })

  it('applies no expiry by default (indefinite until removed)', async () => {
    const user = userEvent.setup()
    const applied: import('../../domain/combat').ConditionInstance[] = []
    render(
      <SavePanel
        combatants={[live('a', 'Goblin 1')]}
        snapshots={[snap('a', 'Goblin 1')]}
        onApplyCondition={(_t, c) => applied.push(c)}
        onClose={() => {}}
      />,
    )
    await user.selectOptions(screen.getByLabelText(/Condition to apply on a failed save/), 'poisoned')
    await user.click(screen.getByRole('button', { name: 'Goblin 1' }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))
    await user.click(screen.getByRole('button', { name: /Failed/ }))
    await user.click(screen.getByRole('button', { name: /Apply Poisoned/ }))

    expect(applied[0].expiry).toBeUndefined()
  })

  it('applies full damage on a fail and half (round down) on a pass', async () => {
    const user = userEvent.setup()
    const dealt: { target: string; amount: number }[] = []
    const combatants = [live('a', 'Goblin 1'), live('b', 'Goblin 2')]
    const snapshots = [snap('a', 'Goblin 1'), snap('b', 'Goblin 2')]
    render(
      <SavePanel
        combatants={combatants}
        snapshots={snapshots}
        onApplyCondition={() => {}}
        onApplyDamage={(target, amount) => dealt.push({ target, amount })}
        onClose={() => {}}
        prefill={{ ability: 'con', dc: 13, effect: 'Thunderwave', damageDice: '2d8', damageType: 'thunder' }}
      />,
    )
    // enter rolled damage 13, target both, show rolls
    await user.type(screen.getByLabelText(/Rolled damage total/), '13')
    await user.click(screen.getByRole('button', { name: /Select all/ }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))

    // mark Goblin 1 failed (full 13), Goblin 2 passed (half → 6)
    const rows = screen.getAllByRole('listitem')
    const g1 = within(rows[0])
    const g2 = within(rows[1])
    await user.click(g1.getByRole('button', { name: /^Failed/ }))
    await user.click(g2.getByRole('button', { name: /^Passed/ }))
    // fail shows full "Deal 13"; pass shows "Deal 6 (½)"
    await user.click(g1.getByRole('button', { name: /Deal 13/ }))
    await user.click(g2.getByRole('button', { name: /Deal 6/ }))

    expect(dealt).toEqual([
      { target: 'a', amount: 13 },
      { target: 'b', amount: 6 },
    ])
  })

  it('deals full damage to an auto-failed (Paralyzed) target', async () => {
    const user = userEvent.setup()
    const dealt: number[] = []
    render(
      <SavePanel
        combatants={[live('a', 'Ogre', ['paralyzed'])]}
        snapshots={[snap('a', 'Ogre')]}
        onApplyCondition={() => {}}
        onApplyDamage={(_t, amt) => dealt.push(amt)}
        onClose={() => {}}
        prefill={{ ability: 'dex', dc: 15, effect: 'Fireball', damageDice: '8d6' }}
      />,
    )
    await user.type(screen.getByLabelText(/Rolled damage total/), '28')
    await user.click(screen.getByRole('button', { name: /Ogre/ }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))
    // auto-fail → full damage, no pass/fail marking needed
    await user.click(screen.getByRole('button', { name: /Deal 28/ }))
    expect(dealt).toEqual([28])
  })

  it('auto-applies nothing but marks a Paralyzed target as auto-failed (still offers the condition)', async () => {
    const user = userEvent.setup()
    const applied: string[] = []
    const combatants = [live('a', 'Ogre', ['paralyzed'])]
    const snapshots = [snap('a', 'Ogre')]
    render(
      <SavePanel
        combatants={combatants}
        snapshots={snapshots}
        onApplyCondition={(_t, c) => applied.push(c.key)}
        onClose={() => {}}
      />,
    )
    await user.selectOptions(screen.getByLabelText(/Condition to apply on a failed save/), 'stunned')
    await user.click(screen.getByRole('button', { name: /Ogre/ }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))

    // auto-fail → the Apply button is offered directly (no Pass/Fail needed)
    await user.click(screen.getByRole('button', { name: /Apply Stunned/ }))
    expect(applied).toEqual(['stunned'])
  })
})
