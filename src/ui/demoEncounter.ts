/**
 * A hardcoded starter encounter so the MVP loop has something to run before the
 * prep UI exists. Sela (a PC) + two goblins. This is scaffolding — the real
 * encounter/party entry replaces it.
 */
import type { ActiveCombat, CombatantSnapshot } from '../domain/combat'
import type { Combatant } from '../domain/types'
import { combatantFromSRD } from '../domain/creatures'
import { snapshotCombatant } from '../domain/snapshot'

function sela(): Combatant {
  return {
    id: 'sela',
    name: 'Sela Duskwind',
    ac: 15,
    hpCurrent: 28,
    hpMax: 36,
    saves: { str: 0, dex: 5, con: 1, int: 2, wis: 1, cha: 2 },
    passivePerception: 14,
    initiativeBonus: 5,
    conditions: [],
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    attacks: [
      {
        name: 'Shortsword',
        toHit: 7,
        dice: '1d6',
        damageBonus: 4,
        damageType: 'piercing',
        reach: 5,
        range: null,
        canMelee: true,
        canRanged: false,
        desc: 'Melee Attack Roll: +7. Hit: 1d6 + 4 piercing.',
      },
      {
        name: 'Shortbow',
        toHit: 7,
        dice: '1d6',
        damageBonus: 4,
        damageType: 'piercing',
        reach: null,
        range: 80,
        canMelee: false,
        canRanged: true,
        desc: 'Ranged Attack Roll: +7. Hit: 1d6 + 4 piercing.',
      },
    ],
    isPC: true,
    coaching: true,
  }
}

export function demoCombat(): ActiveCombat {
  const snapshots: CombatantSnapshot[] = [
    snapshotCombatant(sela(), { initiative: 19, turnOrder: 0 }),
  ]

  const g1 = combatantFromSRD('Goblin Boss', { id: 'goblin-1', name: 'Goblin 1', coaching: false })
  const g2 = combatantFromSRD('Goblin Boss', { id: 'goblin-2', name: 'Goblin 2', coaching: false })
  if (g1) {
    g1.conditions = ['restrained']
    snapshots.push(snapshotCombatant(g1, { initiative: 14, turnOrder: 1 }))
  }
  if (g2) snapshots.push(snapshotCombatant(g2, { initiative: 12, turnOrder: 2 }))

  return { id: 'demo-combat', name: 'Demo Encounter', snapshots, events: [] }
}
