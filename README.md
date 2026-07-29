# gimble

A tabletop **DM adjudication aid & teaching engine** for D&D 2024 (SRD 5.2). 

gimble does **not** replace the physical tabletop game — it does not roll dice, simulate combatants, or track a virtual tabletop map. Instead, it sits beside the DM and answers the one question that slows down play: **"What do we physically roll, what number do we beat, and why?"** — then gets out of the way.

Built specifically for running fast, transparent games with new and young players, gimble acts as a **teaching layer**: it explains *why* advantage or disadvantage applies, when Sneak Attack or auto-crits trigger, and how damage resistances apply, turning every DM ruling into a natural learning moment.

---

## Visual Overview

### Live Combat Dashboard
The core table interface: initiative order on the left, the active combatant's attacks, features, and spells in the center, and the instant adjudication card on the right (here: *"Roll 1d20 + 5, beat AC 17"* with cover chips, DM advantage/disadvantage overrides, and a Sneak Attack coach line).

![gimble Live Combat Dashboard](docs/images/live_dashboard.jpg)

### Saving Throw & AoE Panel
Call a saving throw for any number of targets: pick the ability and DC, choose the on-fail condition and damage handling (full on a fail, half on a pass), then resolve each target's roll. Save-spells (*Thunderwave*, *Entangle*) open this panel pre-filled with the caster's DC, ability, and on-fail condition.

![gimble Call Saving Throw Panel](docs/images/save_panel.jpg)

### Encounter Prep & Roster Setup
Build an encounter: search 360+ SRD & custom monsters by name, set counts, and add saved Roll20 PCs from the party roster. The next step auto-rolls monster initiative and collects each player's d20 roll.

![gimble Encounter Prep Screen](docs/images/prep_screen.jpg)

---

## Key Features

### ⚔️ Instant Adjudication Engine
* **Net Advantage / Disadvantage:** Automatically collects all advantage and disadvantage sources across actor conditions (Poisoned, Blinded), target conditions (Restrained, Prone), tactical cover (+2 / +5 AC), and ranged-attack enemy proximity.
* **Auto-Crit & Geometry Cues:** Cues 5 ft melee auto-crits against Paralyzed or Unconscious targets while prompting for quick 1-tap distance verification.
* **Damage Math & Resistances:** Flags target damage resistances, immunities, and vulnerabilities automatically on hit ("RESISTS poison — halve the total").

### 🎓 Built-In Teaching Layer (Coaching)
* **Rule Explanations:** Shows the exact reasons behind every roll modifier ("▲ advantage: target is Restrained", "▼ disadvantage: attacker is Poisoned $\rightarrow$ cancels to flat roll").
* **Conditional Ability Hints:** Surfaces coach lines for complex rules without making false assumptions (e.g. "Sneak Attack may apply if an ally is within 5 ft — confirm at table").

### 🪄 Spells, Features & Class Depth
* **Full Caster Support:** Action picker categorizes attack-spells (*Fire Bolt*, *Guiding Bolt*), save-spells (*Thunderwave*, *Entangle*, *Sacred Flame*), and heal-spells (*Healing Word*).
* **Concentration Tracking:** Casting a concentration spell flags the caster; taking damage automatically queues a CON save check banner (DC $\max(10, \lfloor\text{damage}/2\rfloor)$).
* **Feature Toggles & Auto-Expiry:** Track character features like *Rage* and *Reckless Attack* with RAW turn-timing auto-expiry (e.g. clearing at the start of the barbarian's next turn).

### 🐉 Complete Creature & Party Foundation
* **SRD 2024 & 2014 Creature Database:** 360+ pre-bundled, structured monster stat blocks (2024 SRD primary, with 2014 staples backfilled) ready for search-and-add encounter building.
* **Custom Adventure Creatures:** Merge custom or module stat blocks (e.g. Lizardfolk Warden, Nothic) directly via JSON data loaders.
* **Roll20 PC Roster & Persistence:** PCs are transcribed from Roll20 character-sheet PDF exports into structured stat blocks, seeded into IndexedDB, and loaded into prep as reusable party members. (An in-app PDF import UI is on the roadmap; today PCs are added in `importedPCs.ts`.)
* **Session Continuation:** Combat in progress survives browser restarts — resume any fight with HP, active conditions, turn order, and undo history intact.

---

## How It Works at the Table

```
 1. PREP ENCOUNTER              2. SELECT & ADJUDICATE             3. RECORD & UNDO
 ┌──────────────────────┐       ┌──────────────────────┐          ┌──────────────────────┐
 │ Add SRD monsters     │       │ Tap active combatant │          │ DM/player rolls d20  │
 │ Roster PCs           │ ────► │ Pick target          │ ───────► │ Type rolled total    │
 │ Auto-roll monster    │       │ Choose attack/spell  │          │ Record damage & HP   │
 │   initiative         │       │ Read roll card       │          │ (1-tap Undo anytime) │
 └──────────────────────┘       └──────────────────────┘          └──────────────────────┘
```

1. **Prep:** Pick your saved PCs, search and add enemies by name, and auto-roll enemy initiative. Players call out their physical d20 initiative rolls.
2. **Adjudicate:** On a combatant's turn, select a target and pick an attack or spell. gimble composes the exact roll instruction card (*"Roll 1d20 + 5 with advantage, beat AC 15"*).
3. **Record Result:** Players roll physical dice and report the total. Enter the result to automatically record hit/miss, apply damage or conditions, and advance the turn.
4. **Replay & Undo:** Every action is recorded in an undoable event log — mistyped damage or accidental turn advances can be undone instantly without state corruption.

---

## Architecture & Principles

```
src/
├── domain/        types, creature & condition loaders, combat state model
├── engine/        pure-function adjudicator + event-log reducer (pure TS)
├── ui/            useCombat hook + React live-play components
├── persistence/   Dexie / IndexedDB party & active combat store
└── data/          bundled reference JSON (SRD creatures, custom monsters, conditions)
```

* **Pure Engine:** The core adjudicator and combat reducer are 100% pure TypeScript functions — zero DOM or side-effect dependencies.
* **Snapshot + Event Log Model:** Live state is derived from immutable combatant snapshots taken at combat start plus an append-only event log. HP and conditions are computed on the fly, making undo trivial and state drift impossible.

---

## Development

```bash
npm install
npm run dev          # Start Vite dev server
npm test             # Run full Vitest suite (300+ integration & unit tests)
npm run test:watch   # TDD watch mode
npm run lint         # Run oxlint
```

---

## License & Attribution

Uses the D&D System Reference Document 5.2 (SRD 5.2) © Wizards of the Coast LLC, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Creature reference data via [Open5e](https://open5e.com) and [5e.tools](https://5e.tools).
