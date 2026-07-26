// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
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
  }
}

describe('SavePanel', () => {
  it('runs a DEX save vs DC and shows each target the roll', async () => {
    const user = userEvent.setup()
    const combatants = [live('a', 'Goblin 1'), live('b', 'Goblin 2')]
    const snapshots = [snap('a', 'Goblin 1'), snap('b', 'Goblin 2')]
    render(<SavePanel combatants={combatants} snapshots={snapshots} onClose={() => {}} />)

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
    render(<SavePanel combatants={combatants} snapshots={snapshots} onClose={() => {}} />)

    await user.click(screen.getByRole('button', { name: /Ogre/ }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))

    expect(screen.getByText(/Automatic fail/i)).toBeInTheDocument()
  })

  it('applies disadvantage on a DEX save for a Restrained target', async () => {
    const user = userEvent.setup()
    const combatants = [live('a', 'Spider Victim', ['restrained'])]
    const snapshots = [snap('a', 'Spider Victim')]
    render(<SavePanel combatants={combatants} snapshots={snapshots} onClose={() => {}} />)

    await user.click(screen.getByRole('button', { name: /Spider Victim/ }))
    await user.click(screen.getByRole('button', { name: /Show rolls/ }))

    expect(screen.getByText(/disadvantage/i)).toBeInTheDocument()
  })
})
