/**
 * useParty — loads the persisted PC roster (Dexie) for prep. On first run it seeds
 * the hand-imported PCs so the roster isn't empty; thereafter it reflects the store.
 */
import { useCallback, useEffect, useState } from 'react'
import { listPCs, savePCs } from '../persistence/partyRepo'
import type { StoredPC } from '../persistence/db'
import { IMPORTED_PCS } from '../persistence/importedPCs'

export interface UseParty {
  pcs: StoredPC[]
  loading: boolean
  reload: () => Promise<void>
}

export function useParty(): UseParty {
  const [pcs, setPCs] = useState<StoredPC[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    const loaded = await listPCs()
    setPCs(loaded)
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let loaded = await listPCs()
      // Seed any imported PCs not already stored (by id), so adding a PC over time
      // reaches existing users too — without clobbering ones already present.
      const have = new Set(loaded.map((p) => p.id))
      const missing = IMPORTED_PCS.filter((p) => !have.has(p.id))
      if (missing.length > 0) {
        await savePCs(missing, { source: 'roll20-pdf' })
        loaded = await listPCs()
      }
      if (!cancelled) {
        setPCs(loaded)
        setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return { pcs, loading, reload }
}
