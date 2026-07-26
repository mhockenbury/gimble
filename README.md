# gimble

A tabletop **DM adjudication aid** for D&D 2024 (SRD 5.2). It does not replace the
physical game — no dice rolling, no virtual tabletop. It tells the DM (and players)
**what to physically roll and what number to beat**, then gets out of the way.

Built for running games with new/young players: a **teaching layer** explains what
each character can do and why (advantage from a Restrained target, Sneak Attack
availability, resistances), turning every ruling into a learning moment.

## Status

Phase 1 — the adjudicator engine — is built and tested. UI is next.

- ✅ SRD 2024 creature data (331 creatures, CC-BY-4.0 via Open5e)
- ✅ Condition rules table (15 conditions, verified vs SRD 5.2)
- ✅ Adjudicator engine: attack rulings, adv/disadvantage netting, damage +
  resistance flagging, auto-crit, geometry prompts, prose fallback
- ✅ 61 tests incl. gameplay integration scenarios over real data
- ⬜ Live-mode + prep-mode UI
- ⬜ Dexie/IndexedDB persistence, installable PWA

## Architecture

```
src/
├── domain/        types, condition table loader, SRD creature loader
├── engine/        the adjudicator (pure TS over the two data files)
└── data/          bundled SRD JSON (creatures + conditions)
docs/              design.md, adjudicator.md, conditions.md — the specs
```

The engine is **pure functions** — no UI, no I/O — so it's exhaustively unit-
testable. See `docs/adjudicator.md` for the full spec.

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
whole engine through realistic table situations
(`src/engine/scenarios.integration.test.ts`). These are the regression wall: a
rules change that breaks a real ruling breaks a scenario. This approach already
caught two RAW bugs the paper spec missed (Unconscious-at-range advantage, and
ranged attacks wrongly flagging melee-only auto-crit).

## License / attribution

Uses the D&D System Reference Document 5.2, © Wizards of the Coast, licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Creature data via
[Open5e](https://open5e.com).
