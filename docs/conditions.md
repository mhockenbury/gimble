# gimble — Condition → Rule Reference (D&D 2024 / SRD 5.2)

Hand-authored and verified against the SRD 5.2 Rules Glossary (CC-BY-4.0),
2026-07-25. Open5e serves only the 2014 prose conditions, so gimble owns this.
Machine-readable version: `data/conditions_2024.json`.

**Legend:** ADV = advantage · DIS = disadvantage · — = no effect ·
"vs it" = attacks made *against* the creature · "its atks" = attacks the creature makes.

| Condition | Its attacks | Attacks vs it | Saves / checks | Speed | Other |
|-----------|-------------|---------------|----------------|-------|-------|
| **Blinded** | DIS | ADV | auto-fail sight checks | — | can't see |
| **Charmed** | — | — | — | — | can't attack the charmer; charmer has ADV on social checks |
| **Deafened** | — | — | auto-fail hearing checks | — | can't hear |
| **Exhaustion** | −2×lvl | — | −2×lvl on all d20 tests | −5ft×lvl | 6 levels = death; long rest removes 1 |
| **Frightened** | DIS* | — | DIS on ability checks* | — | *only while source in sight; can't move toward it |
| **Grappled** | DIS† | — | — | **0** | †except vs the grappler; can be moved by grappler |
| **Incapacitated** | (none) | — | — | — | no action/bonus/reaction, no concentration, no speech; **DIS on initiative** |
| **Invisible** | ADV‡ | DIS‡ | — | — | ‡unless attacker can sense you; **ADV on initiative**; unaffected by "seen" effects |
| **Paralyzed** | (none) | **ADV** | auto-fail STR & DEX | **0** | Incapacitated; melee within 5 ft = **auto-crit** |
| **Petrified** | (none) | ADV | auto-fail STR & DEX | **0** | Incapacitated; **resist all damage**; immune to Poisoned; stops aging |
| **Poisoned** | DIS | — | DIS on ability checks | — | — |
| **Prone** | DIS | **ADV if attacker ≤5 ft, else DIS** | — | crawl only | stand up = ½ speed |
| **Restrained** | DIS | ADV | DIS on DEX saves | **0** | — |
| **Stunned** | (none) | ADV | auto-fail STR & DEX | — | Incapacitated |
| **Unconscious** | (none) | **ADV** | auto-fail STR & DEX | **0** | Incapacitated + Prone; drops held items; melee ≤5 ft = **auto-crit** |

## Composite conditions (auto-apply their parts)

- **Paralyzed** → also Incapacitated
- **Petrified** → also Incapacitated
- **Stunned** → also Incapacitated
- **Unconscious** → also Incapacitated **and** Prone

When gimble applies one of these, it must apply the granted conditions too, and
their effects fold into the ruling.

## The netting rule the adjudicator MUST implement

**Advantage and disadvantage do not stack — they cancel.** In 5e 2024:
- Any number of ADV sources + any number of DIS sources → if *both* present,
  the roll is **flat (normal)**. You never roll 3+ dice.
- Only if all sources point the same way does the roll get ADV or DIS.

So the engine collects every ADV and every DIS source (from conditions on
attacker AND target, plus the geometry answer), then reduces:
`hasAdv && hasDis → normal`; `hasAdv only → advantage`; `hasDis only → disadvantage`.
The **coach layer still lists each source** ("advantage: target Restrained;
disadvantage: you're Poisoned → they cancel, roll normally") — showing the *why*,
including why they cancel, is exactly the teaching moment.

## Geometry-dependent rulings (trigger the one-tap prompt)

These need "within 5 ft?" before gimble can finalize the ruling:
- **Prone** — attacker ≤5 ft = ADV, farther = DIS (a real fork, both directions).
- **Paralyzed / Unconscious** — always ADV vs it; the ≤5 ft answer decides the
  **auto-crit** rider on a *hit*.

## Notable 2024 changes baked in

- **Exhaustion** — now a flat −2×level to all d20 tests + −5 ft×level speed
  (was the old 6-tier table). Simpler; the adjudicator just subtracts.
- **Incapacitated** — now also blocks **bonus actions and reactions** and breaks
  concentration (2014 only blocked actions/reactions).
- **Initiative riders** — Incapacitated → DIS on initiative; Invisible → ADV.
- **Grappled** — no longer implies Restrained; speed 0 + DIS on attacks vs
  non-grapplers, but the target can still be moved.
