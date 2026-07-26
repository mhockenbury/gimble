import { useState } from 'react'
import './App.css'
import type { ActiveCombat } from './domain/combat'
import { PrepScreen } from './ui/components/PrepScreen'
import { LiveScreen } from './ui/components/LiveScreen'

/** Two-mode shell: build an encounter in prep, then run it in the live loop. */
export default function App() {
  const [combat, setCombat] = useState<ActiveCombat | null>(null)

  if (!combat) {
    return <PrepScreen onStart={setCombat} />
  }
  return <LiveScreen initialCombat={combat} onEndCombat={() => setCombat(null)} />
}
