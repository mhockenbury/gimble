# gimble

A tabletop **DM adjudication aid** for D&D 2024 (SRD 5.2). It does not replace the
physical game — no dice rolling, no virtual tabletop. It tells the DM (and players)
**what to physically roll and what number to beat**, then gets out of the way.

Built for running games with new/young players: a **teaching layer** explains what
each character can do and why (advantage from a Restrained target, Sneak Attack
availability, resistances), turning every ruling into a learning moment.

## Status

The adjudication engine and combat state model are built and tested. The UI is
next.

- ✅ SRD 2024 creature data (331 creatures, CC-BY-4.0 via Open5e)
- ✅ Condition rules table (15 conditions, verified vs SRD 5.2)
- ✅ Adjudicator engine: attack rulings, adv/disadvantage netting, damage +
  resistance flagging, auto-crit, geometry prompts, prose fallback, coach lines
- ✅ Combat state model: snapshots + an undoable event log, post-roll resolution,
  event validation
- ✅ Live-play loop UI: initiative → select target + attack → ruling → record
  hit/damage → undo → next turn
- ✅ Saving throws: "Call save" → pick ability + DC + targets → each target's roll
  (auto-fails + disadvantage from conditions factored); a failed save can apply a
  condition (e.g. Poisoned) into live combat
- ✅ Spells as actions: casters get a "Cast a spell" section — attack-spells
  (Fire Bolt) route to the ruling card; save-spells (Thunderwave, Entangle) open
  the save panel pre-filled with the caster's DC, ability, and on-fail condition
- ✅ Minimal prep: build an encounter (add SRD creatures by name + count, roster
  PCs), set initiative (enemies auto-rolled, PCs enter their d20 + bonus), start
- ✅ PCs with real attacks: imported from Roll20 character-sheet PDFs (transcribed),
  persisted in IndexedDB, and loaded into prep as reusable "Saved characters"
- ⬜ In-app PC import UI (currently PDFs are transcribed into `importedPCs.ts`)
- ✅ Session continuation: a fight in progress survives a browser restart —
  resume it (with HP, conditions, turn, and undo history intact) from the prep screen
- ⬜ Installable PWA for offline use at the table

See `docs/decisions.md` for the running log of design decisions, and
`docs/roadmap.md` for the extensibility plan toward the full gameplay experience.

## Architecture

```
src/
├── domain/        types, condition + creature loaders, combat state model
├── engine/        the adjudicator + combat reducer (pure TS over the data)
├── ui/            useCombat hook + React components (the live-play loop)
├── data/          bundled SRD JSON (creatures + conditions)
└── App.tsx        orchestrates the loop
docs/              design.md, adjudicator.md, conditions.md, decisions.md
```

The engine and reducer are **pure functions** — no UI, no I/O. Live combat state
is derived from immutable snapshots plus an event log, so undo is just replaying
the log, and current HP/conditions can never drift. The UI's only stateful seam is
the `useCombat` hook; everything else reads derived state and calls the engine.

## Development

```bash
npm install
npm run dev          # Vite dev server
npm test             # run the suite once
npm run test:watch   # TDD watch mode
npm run coverage     # coverage (engine + domain)
npm run lint         # oxlint
```

### Testing philosophy

TDD, with the emphasis on **behavioral/gameplay integration tests** that drive the
whole engine through realistic table situations (see
`src/engine/scenarios.integration.test.ts` and `liveLoop.integration.test.ts`).
These are the regression wall: a rules change that breaks a real ruling breaks a
scenario.

## License / attribution

Uses the D&D System Reference Document 5.2, © Wizards of the Coast, licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Creature data via
[Open5e](https://open5e.com).
