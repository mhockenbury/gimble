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
/** The combatant/target button (exclude the condition "Remove …" buttons). */
const goblin1 = () =>
  within(rail())
    .getAllByRole('button', { name: /Goblin 1/ })
    .find((b) => !/^Remove/.test(b.getAttribute('aria-label') ?? ''))!
/** Goblin 1's whole combatant-card <li> (includes the HP editor + condition chips). */
const goblin1Card = () => goblin1().closest('li.combatant-card') as HTMLElement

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

  it('"Apply & next swing" keeps the target + attack for a second hit', async () => {
    const user = userEvent.setup()
    renderLive()

    await user.click(goblin1())
    await user.click(screen.getByRole('button', { name: /Shortsword/ }))
    await user.type(screen.getByPlaceholderText(/e\.g\. 18/), '21')
    await user.click(screen.getByRole('button', { name: /^Resolve$/ }))
    await user.type(screen.getByLabelText('Total damage dealt'), '7')
    // record the first swing but keep the selection
    await user.click(screen.getByRole('button', { name: /Apply & next swing/ }))
    expect(within(goblin1()).getByText(/14\/21/)).toBeInTheDocument()

    // the ruling card is still up for the SAME target+attack — no re-selection needed
    expect(screen.getByText(/1d20 \+ 7/)).toBeInTheDocument()
    await user.type(screen.getByPlaceholderText(/e\.g\. 18/), '21')
    await user.click(screen.getByRole('button', { name: /^Resolve$/ }))
    await user.type(screen.getByLabelText('Total damage dealt'), '7')
    await user.click(screen.getByRole('button', { name: /Apply damage/ }))
    // 14 → 7 after the second swing
    expect(within(goblin1()).getByText(/7\/21/)).toBeInTheDocument()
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

  it('quick HP tweak from the rail applies damage without the attack flow', async () => {
    const user = userEvent.setup()
    renderLive()
    // open Goblin 1's inline HP editor, enter 5, deal damage
    await user.click(within(goblin1Card()).getByRole("button", { name: /Adjust HP for Goblin 1/ }))
    await user.type(within(goblin1Card()).getByLabelText(/HP amount for Goblin 1/), '5')
    await user.click(within(goblin1Card()).getByRole("button", { name: /^Damage$/ }))
    // 21 → 16
    expect(within(goblin1Card()).getByText(/16\/21/)).toBeInTheDocument()
  })

  it('quick heal from the rail restores HP', async () => {
    const user = userEvent.setup()
    renderLive()
    // damage first, then heal
    await user.click(within(goblin1Card()).getByRole("button", { name: /Adjust HP for Goblin 1/ }))
    await user.type(within(goblin1Card()).getByLabelText(/HP amount for Goblin 1/), '10')
    await user.click(within(goblin1Card()).getByRole("button", { name: /^Damage$/ }))
    expect(within(goblin1Card()).getByText(/11\/21/)).toBeInTheDocument()

    await user.click(within(goblin1Card()).getByRole("button", { name: /Adjust HP for Goblin 1/ }))
    await user.type(within(goblin1Card()).getByLabelText(/HP amount for Goblin 1/), '4')
    await user.click(within(goblin1Card()).getByRole("button", { name: /^Heal$/ }))
    expect(within(goblin1Card()).getByText(/15\/21/)).toBeInTheDocument()
  })

  it('advancing the turn moves to the next combatant', async () => {
    const user = userEvent.setup()
    renderLive()
    expect(screen.getByText(/Turn/)).toHaveTextContent('Sela')
    await user.click(screen.getByRole('button', { name: /Next turn/ }))
    expect(screen.getByText(/Turn/)).toHaveTextContent('Goblin 1')
  })

  it('shows the "Other actions" teaching section for a coaching PC and expands it', async () => {
    const user = userEvent.setup()
    renderLive()
    // Sela (coaching PC) is active; the teaching toggle is present, collapsed by default.
    const toggle = screen.getByRole('button', { name: /Other actions/i })
    expect(screen.queryByText(/provoke Opportunity Attacks/i)).not.toBeInTheDocument()
    await user.click(toggle)
    expect(screen.getByText('Disengage')).toBeInTheDocument()
    expect(screen.getByText(/provoke Opportunity Attacks/i)).toBeInTheDocument()
  })

  it('removes a condition via its × button (Goblin 1 starts Restrained)', async () => {
    const user = userEvent.setup()
    renderLive()
    // Goblin 1 shows a Restrained chip in the rail.
    expect(within(rail()).getByText('restrained')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Remove restrained from Goblin 1/ }))
    expect(within(rail()).queryByText('restrained')).not.toBeInTheDocument()
  })
})
