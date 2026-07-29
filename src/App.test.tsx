// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import App from './App'
import { db } from './persistence/db'

// The "PC already in another fight" guard uses window.confirm; auto-accept in tests.
vi.spyOn(window, 'confirm').mockReturnValue(true)

// fake-indexeddb persists across tests in a file; a fight saved by one test would make
// App resume it (switcher + live) instead of booting into Prep. Clear it each test.
beforeEach(async () => {
  await db.activeCombat.clear()
})

/** Add a goblin enemy via the autocomplete. */
async function addGoblin(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Add a creature by name'), 'Goblin Boss')
  const suggestions = screen.getByRole('list', { name: /Creature suggestions/i })
  await user.click(within(suggestions).getByRole('button', { name: 'Goblin Boss' }))
}

/** Add Ervid from the seeded saved roster (seeds async via useParty). */
async function addErvid(user: ReturnType<typeof userEvent.setup>) {
  const chip = await screen.findByRole('button', { name: /\+ Ervid Haine/ })
  await user.click(chip)
}

describe('App — prep → live shell', () => {
  it('boots into prep mode', () => {
    render(<App />)
    expect(screen.getByLabelText('Encounter name')).toBeInTheDocument()
    expect(screen.getByText(/Enemies/)).toBeInTheDocument()
    expect(screen.getByText(/Party/)).toBeInTheDocument()
  })

  it('builds an encounter with a saved PC, sets initiative, and starts combat', async () => {
    const user = userEvent.setup()
    render(<App />)

    await addGoblin(user)
    expect(screen.getByRole('button', { name: /Remove Goblin Boss/ })).toBeInTheDocument()
    await addErvid(user)

    await user.click(screen.getByRole('button', { name: /Set initiative/ }))
    expect(screen.getByText('Set initiative')).toBeInTheDocument()

    // Ervid: enter the physical d20 roll; HP pre-fills from his sheet (9/9).
    await user.type(screen.getByLabelText(/Ervid Haine d20 roll/), '15')
    expect((screen.getByLabelText(/Goblin Boss initiative/) as HTMLInputElement).value).not.toBe('')

    await user.click(screen.getByRole('button', { name: /Start combat/ }))
    // the live topbar shows the combat name + round (switcher also says "Round …")
    expect(screen.getAllByText(/Round/).length).toBeGreaterThan(0)
    const rail = screen.getByRole('list', { name: /Initiative/i })
    expect(within(rail).getByText('Ervid Haine')).toBeInTheDocument()
    expect(within(rail).getByText('Goblin Boss')).toBeInTheDocument()
    // Ervid's sheet HP (9/9) carried through
    expect(within(rail).getByText(/9\/9/)).toBeInTheDocument()
  })

  it('auto-names grouped enemies in the initiative step', async () => {
    const user = userEvent.setup()
    render(<App />)

    await addGoblin(user)
    await user.click(screen.getByRole('button', { name: /More Goblin Boss/ })) // count 2
    await addErvid(user)
    await user.click(screen.getByRole('button', { name: /Set initiative/ }))

    expect(screen.getByText('Goblin Boss 1', { exact: false })).toBeInTheDocument()
    expect(screen.getByLabelText(/Goblin Boss 2 initiative/)).toBeInTheDocument()
  })

  it('runs two simultaneous combats with a switcher and ends one independently', async () => {
    const user = userEvent.setup()
    render(<App />)

    // Fight A: Ervid vs a Goblin.
    await screen.getByLabelText('Encounter name')
    await user.clear(screen.getByLabelText('Encounter name'))
    await user.type(screen.getByLabelText('Encounter name'), 'Main Party')
    await addGoblin(user)
    await addErvid(user)
    await user.click(screen.getByRole('button', { name: /Set initiative/ }))
    await user.type(screen.getByLabelText(/Ervid Haine d20 roll/), '15')
    await user.click(screen.getByRole('button', { name: /Start combat/ }))

    // The switcher appears with Fight A.
    const switcher = screen.getByRole('navigation', { name: /Active combats/i })
    expect(within(switcher).getByText('Main Party')).toBeInTheDocument()

    // Start a second fight via "New fight".
    await user.click(within(switcher).getByRole('button', { name: /New fight/ }))
    await user.clear(screen.getByLabelText('Encounter name'))
    await user.type(screen.getByLabelText('Encounter name'), 'Solo Wolf')
    await addGoblin(user) // any enemy
    await addErvid(user) // confirm dialog may fire (Ervid already in a fight) — auto-accepted below
    await user.click(screen.getByRole('button', { name: /Set initiative/ }))
    await user.type(screen.getByLabelText(/Ervid Haine d20 roll/), '9')
    await user.click(screen.getByRole('button', { name: /Start combat/ }))

    // Both fights now in the switcher.
    const sw2 = screen.getByRole('navigation', { name: /Active combats/i })
    expect(within(sw2).getByText('Main Party')).toBeInTheDocument()
    expect(within(sw2).getByText('Solo Wolf')).toBeInTheDocument()

    // Switch back to Fight A — the live topbar reflects the selected combat's name.
    await user.click(within(sw2).getByRole('button', { name: /Main Party/ }))
    expect(screen.getAllByText(/Main Party/).length).toBeGreaterThan(0)

    // End Fight A → Solo Wolf remains.
    await user.click(screen.getByRole('button', { name: /End combat/ }))
    const sw3 = screen.getByRole('navigation', { name: /Active combats/i })
    expect(within(sw3).queryByText('Main Party')).not.toBeInTheDocument()
    expect(within(sw3).getByText('Solo Wolf')).toBeInTheDocument()
  })

  it('auto-rolls enemy initiative and adds the PC bonus to their d20', async () => {
    const user = userEvent.setup()
    render(<App />)

    await addGoblin(user)
    await addErvid(user) // Ervid's initiative bonus is +5
    await user.click(screen.getByRole('button', { name: /Set initiative/ }))

    // enemy initiative is pre-filled (auto-rolled)
    expect((screen.getByLabelText(/Goblin Boss initiative/) as HTMLInputElement).value).not.toBe('')

    // Ervid rolls a 10 → total shows 10 + 5 = 15
    await user.type(screen.getByLabelText(/Ervid Haine d20 roll/), '10')
    await waitFor(() => expect(screen.getByText(/\+ 5 =/)).toHaveTextContent('15'))
  })
})
