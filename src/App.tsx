import { useEffect, useState } from 'react'
import './App.css'
import type { ActiveCombat } from './domain/combat'
import { PrepScreen } from './ui/components/PrepScreen'
import { LiveScreen } from './ui/components/LiveScreen'
import { loadActiveCombat, clearActiveCombat } from './persistence/combatRepo'

/** Two-mode shell: build an encounter in prep, then run it in the live loop.
 *  A fight in progress is persisted (session continuation) and offered to resume. */
export default function App() {
  const [combat, setCombat] = useState<ActiveCombat | null>(null)
  /** a saved fight found on load, offered as "resume" on the prep screen. */
  const [resumable, setResumable] = useState<ActiveCombat | null>(null)

  useEffect(() => {
    void loadActiveCombat().then((saved) => {
      if (saved) setResumable(saved)
    })
  }, [])

  const endCombat = () => {
    void clearActiveCombat()
    setResumable(null)
    setCombat(null)
  }

  if (!combat) {
    return (
      <PrepScreen
        onStart={setCombat}
        resumable={resumable}
        onResume={() => {
          setCombat(resumable)
          setResumable(null)
        }}
        onDiscardResume={() => {
          void clearActiveCombat()
          setResumable(null)
        }}
      />
    )
  }
  return <LiveScreen initialCombat={combat} onEndCombat={endCombat} />
}
