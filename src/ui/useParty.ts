/**
 * useParty — loads the persisted PC roster (Dexie) for prep. On first run it seeds
 * the hand-imported PCs so the roster isn't empty; thereafter it reflects the store.
 */
import { useCallback, useEffect, useState } from 'react'
import { listPCs, savePCs } from '../persistence/partyRepo'
import type { StoredPC } from '../persistence/db'
import { IMPORTED_PCS, IMPORT_VERSION } from '../persistence/importedPCs'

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
      // Seed/refresh imported PCs: write any that are missing OR whose stored
      // importVersion is older than the bundled one (so improved transcriptions —
      // e.g. adding hpMax — reach users who already have the PC). Only touches
      // roll20-pdf records; user-created PCs are left alone.
      const byId = new Map(loaded.map((p) => [p.id, p]))
      const stale = IMPORTED_PCS.filter((p) => {
        const stored = byId.get(p.id)
        return !stored || (stored.importVersion ?? 0) < IMPORT_VERSION
      })
      if (stale.length > 0) {
        await savePCs(stale, { source: 'roll20-pdf', importVersion: IMPORT_VERSION })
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
