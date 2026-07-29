import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'
import type { ActiveCombat } from './domain/combat'
import { pcsInCombats } from './domain/prep'
import { PrepScreen } from './ui/components/PrepScreen'
import { LiveScreen } from './ui/components/LiveScreen'
import { CombatSwitcher } from './ui/components/CombatSwitcher'
import { listCombats, clearCombat } from './persistence/combatRepo'

/**
 * Shell for multiple simultaneous combats (split party). Owns the set of active
 * fights + which one is selected; each fight persists to IndexedDB (session
 * continuation). Prep builds a new fight without ending the others; the switcher
 * bar moves between them. One fight is shown full-screen at a time.
 */
export default function App() {
  const [combats, setCombats] = useState<ActiveCombat[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  /** true => show Prep to build a new fight, even while other fights are live. */
  const [prepping, setPrepping] = useState(false)

  // On load, resume any persisted fights.
  useEffect(() => {
    void listCombats().then((saved) => {
      setCombats(saved)
      setSelectedId(saved[0]?.id ?? null)
    })
  }, [])

  const selected = combats.find((c) => c.id === selectedId) ?? null
  const combatIds = useMemo(() => new Set(combats.map((c) => c.id)), [combats])
  /** PC ids already in a live fight — so Prep can warn against double-booking. */
  const busyPCs = useMemo(() => pcsInCombats(combats), [combats])

  const startCombat = (combat: ActiveCombat) => {
    setCombats((prev) => [combat, ...prev.filter((c) => c.id !== combat.id)])
    setSelectedId(combat.id)
    setPrepping(false)
  }

  const endCombat = (id: string) => {
    void clearCombat(id)
    setCombats((prev) => {
      const next = prev.filter((c) => c.id !== id)
      setSelectedId(next[0]?.id ?? null)
      return next
    })
  }

  // Keep the combats list in sync with the live fight's event log, so switching away
  // and back preserves each fight's HP/turn/undo (LiveScreen re-mounts from this list).
  // Stable identity so useCombat's effect doesn't re-fire every render.
  const syncCombat = useCallback(
    (updated: ActiveCombat) => setCombats((prev) => prev.map((c) => (c.id === updated.id ? updated : c))),
    [],
  )

  // Prep when explicitly building a new fight, or when no fights exist.
  if (prepping || !selected) {
    return (
      <PrepScreen
        existingIds={combatIds}
        busyPCs={busyPCs}
        canCancel={combats.length > 0}
        onCancel={() => setPrepping(false)}
        onStart={startCombat}
      />
    )
  }

  return (
    <div className="app-shell">
      {combats.length > 0 && (
        <CombatSwitcher
          combats={combats}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onNewFight={() => setPrepping(true)}
        />
      )}
      <LiveScreen
        key={selected.id}
        initialCombat={selected}
        onEndCombat={() => endCombat(selected.id)}
        onChange={syncCombat}
      />
    </div>
  )
}
