// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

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
    expect(screen.getByText(/Round/)).toBeInTheDocument()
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
