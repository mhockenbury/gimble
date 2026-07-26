// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

describe('App — prep → live shell', () => {
  it('boots into prep mode', () => {
    render(<App />)
    expect(screen.getByLabelText('Encounter name')).toBeInTheDocument()
    expect(screen.getByText(/Enemies/)).toBeInTheDocument()
    expect(screen.getByText(/Party/)).toBeInTheDocument()
  })

  it('builds an encounter, sets initiative, and starts combat', async () => {
    const user = userEvent.setup()
    render(<App />)

    // add an enemy via autocomplete
    await user.type(screen.getByLabelText('Add a creature by name'), 'Goblin Boss')
    const suggestions = screen.getByRole('list', { name: /Creature suggestions/i })
    await user.click(within(suggestions).getByRole('button', { name: 'Goblin Boss' }))
    // the entry now exists (name + auto-name preview both mention it)
    expect(screen.getByRole('button', { name: /Remove Goblin Boss/ })).toBeInTheDocument()

    // add a PC
    await user.click(screen.getByRole('button', { name: /Add character/ }))

    // proceed to initiative
    await user.click(screen.getByRole('button', { name: /Set initiative/ }))
    expect(screen.getByText('Set initiative')).toBeInTheDocument()

    // enter the PC's initiative + HP (enemy uses SRD HP)
    await user.type(screen.getByLabelText(/Character 1 initiative/), '18')
    await user.type(screen.getByLabelText(/Character 1 current HP/), '20')
    await user.type(screen.getByLabelText(/Character 1 max HP/), '30')
    await user.type(screen.getByLabelText(/Goblin Boss initiative/), '12')

    // start → we land in the live loop
    await user.click(screen.getByRole('button', { name: /Start combat/ }))
    expect(screen.getByText(/Round/)).toBeInTheDocument()
    const rail = screen.getByRole('list', { name: /Initiative/i })
    expect(within(rail).getByText('Character 1')).toBeInTheDocument()
    expect(within(rail).getByText('Goblin Boss')).toBeInTheDocument()
    // PC entered damaged (20/30)
    expect(within(rail).getByText(/20\/30/)).toBeInTheDocument()
  })

  it('auto-names grouped enemies in the initiative step', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.type(screen.getByLabelText('Add a creature by name'), 'Goblin Boss')
    const suggestions = screen.getByRole('list', { name: /Creature suggestions/i })
    await user.click(within(suggestions).getByRole('button', { name: 'Goblin Boss' }))
    // bump count to 2
    await user.click(screen.getByRole('button', { name: /More Goblin Boss/ }))
    await user.click(screen.getByRole('button', { name: /Add character/ }))
    await user.click(screen.getByRole('button', { name: /Set initiative/ }))

    // both goblins appear, numbered
    expect(screen.getByText('Goblin Boss 1', { exact: false })).toBeInTheDocument()
    expect(screen.getByLabelText(/Goblin Boss 2 initiative/)).toBeInTheDocument()
  })
})
