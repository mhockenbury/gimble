// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LiveScreen } from './LiveScreen'
import { demoCombat } from '../demoEncounter'

const renderLive = () => render(<LiveScreen initialCombat={demoCombat()} onEndCombat={() => {}} />)

/** The initiative rail is a <ul>; scope target lookups to it to avoid matching the
 *  same name in the action header or ruling card. */
const rail = () => screen.getByRole('list', { name: /Initiative/i })
const railButton = (name: RegExp) => within(rail()).getByRole('button', { name })
const goblin1 = () => railButton(/Goblin 1/)

/** Drives the whole MVP loop through the DOM. */
describe('LiveScreen — the live-play loop', () => {
  it('renders the demo encounter with initiative and the active PC', () => {
    renderLive()
    expect(within(rail()).getByText('Sela Duskwind')).toBeInTheDocument()
    expect(within(rail()).getByText('Goblin 1')).toBeInTheDocument()
    // Sela has initiative 19, so she's the active turn.
    expect(screen.getByText(/Turn/)).toHaveTextContent('Sela')
  })

  it('runs pick-target → pick-attack → ruling → resolve hit → apply damage', async () => {
    const user = userEvent.setup()
    renderLive()

    await user.click(goblin1()) // target Goblin 1 (Restrained)
    await user.click(screen.getByRole('button', { name: /Shortsword/ }))

    // ruling shows the roll formula and explains the advantage (Restrained appears
    // in the rail chip, the source list, and the coach line — all correct)
    expect(screen.getByText(/1d20 \+ 7/)).toBeInTheDocument()
    expect(screen.getAllByText(/Restrained/i).length).toBeGreaterThan(1)

    // enter a hitting d20 total and resolve
    await user.type(screen.getByPlaceholderText(/e\.g\. 18/), '21')
    await user.click(screen.getByRole('button', { name: /^Resolve$/ }))
    expect(screen.getByText(/Hit/)).toBeInTheDocument()

    // the entry reminds the DM to roll the full formula and enter the TOTAL
    expect(screen.getByText(/enter the/i)).toHaveTextContent(/1d6 \+ 4/)

    // enter the FULL total (die 3 + bonus 4 = 7); gimble applies exactly that
    await user.type(screen.getByLabelText('Total damage dealt'), '7')
    await user.click(screen.getByRole('button', { name: /Apply damage/ }))

    // Goblin 1 started at 21 HP → now 14 (7 applied, not just the die)
    expect(within(goblin1()).getByText(/14\/21/)).toBeInTheDocument()
  })

  it('undo reverts an applied damage', async () => {
    const user = userEvent.setup()
    renderLive()

    await user.click(goblin1())
    await user.click(screen.getByRole('button', { name: /Shortsword/ }))
    await user.type(screen.getByPlaceholderText(/e\.g\. 18/), '21')
    await user.click(screen.getByRole('button', { name: /^Resolve$/ }))
    await user.type(screen.getByLabelText('Total damage dealt'), '7')
    await user.click(screen.getByRole('button', { name: /Apply damage/ }))
    expect(within(goblin1()).getByText(/14\/21/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Undo$/ }))
    expect(within(goblin1()).getByText(/21\/21/)).toBeInTheDocument()
  })

  it('advancing the turn moves to the next combatant', async () => {
    const user = userEvent.setup()
    renderLive()
    expect(screen.getByText(/Turn/)).toHaveTextContent('Sela')
    await user.click(screen.getByRole('button', { name: /Next turn/ }))
    expect(screen.getByText(/Turn/)).toHaveTextContent('Goblin 1')
  })
})
