// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useParty } from './useParty'
import { savePC, listPCs, clearParty } from '../persistence/partyRepo'
import { IMPORTED_PCS } from '../persistence/importedPCs'
import type { PartyMember } from '../domain/prep'
import type { Ability } from '../domain/types'

const noSaves: Record<Ability, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }
const customPC: PartyMember = {
  id: 'custom-1',
  name: 'Homebrew Hero',
  ac: 12,
  saves: noSaves,
  passivePerception: 10,
  initiativeBonus: 1,
  attacks: [],
  coaching: false,
}

describe('useParty', () => {
  beforeEach(async () => {
    await clearParty()
  })

  it('seeds all imported PCs into an empty store', async () => {
    const { result } = renderHook(() => useParty())
    await waitFor(() => expect(result.current.loading).toBe(false))
    const names = result.current.pcs.map((p) => p.name)
    for (const pc of IMPORTED_PCS) expect(names).toContain(pc.name)
  })

  it('adds newly-imported PCs without clobbering existing custom ones', async () => {
    // A user already had a custom PC AND only the first import.
    await savePC(customPC)
    await savePC(IMPORTED_PCS[0])

    const { result } = renderHook(() => useParty())
    await waitFor(() => expect(result.current.loading).toBe(false))

    const ids = (await listPCs()).map((p) => p.id)
    expect(ids).toContain('custom-1') // preserved
    for (const pc of IMPORTED_PCS) expect(ids).toContain(pc.id) // all imports present
  })
})
