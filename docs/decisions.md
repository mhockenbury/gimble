# Design Decisions (ADR-lite)

Short record of decisions that shape the code, newest first. Full rationale lives
in `design.md` / `adjudicator.md`.

## 2026-07-25 — Post-review re-scope & state model

External design review of the specs. Outcomes that affect Phase 2 code:

- **MVP = one live-play loop** (attacks only): load small encounter + 2–4 PCs →
  initiative → attack → explainable ruling → record hit/HP → **undo**. Minimal
  Prep kept (type creatures by name + count; pick PCs); rich Prep deferred.
  (design.md §7)

- **Live combatants are SNAPSHOTS** of adjudication stats at combat start, with a
  `sourceRef` for display only. A roster edit or SRD-data change must not alter a
  fight in progress. (design.md §8a)

- **Mutations are an event log.** Live HP/conditions are a *reduction* of initial
  snapshots + events; "undo last" pops + re-reduces. Full history from day one;
  UI may expose only undo initially. Derived values never stored. (design.md §8b)

- **RulingContext** replaces the `within5ft` boolean — an ephemeral per-ruling
  object (within5ft, withinNormalRange, cover, canPerceive) filled by one-tap
  questions only when needed. MVP uses within5ft only; cover/visibility slot in
  later without changing the engine signature. (design.md §8c)

- **Condition duration semantics** made explicit: `expiry` carries an
  `ownerInstanceId` (whose turn triggers it) + concentration linkage. Duration
  *automation* deferred to Phase 3; MVP records/displays expiry, DM removes
  manually via events. (design.md §8d)

- **Post-roll flow** ("done for a turn") specified: hit/miss/nat20/nat1, damage
  entry, crit ("roll dice twice"), resistance/vuln, heal, temp HP, HP=0 (record +
  flag only for MVP). (design.md §9)

- **Coach-layer trust rule:** never state a conditional ability as definitively
  available. Sneak Attack needs advantage OR ally-adjacency; gimble can't verify
  adjacency (untracked geometry), so it says "may apply — confirm at the table."
  An overconfident wrong hint is worse than none. (adjudicator.md §5)

- **Multiattack UI contract:** present a monster's Multiattack as an actionable
  sequence of sub-attacks, never one tap-to-resolve attack. (adjudicator.md §8)

- **Saves/checks are POST-MVP** (generic manual DC prompt), not part of the
  attacks-only vertical slice. Resolves a prior doc contradiction.

- **Product gate:** 3–5 rough family playtests before building rich Prep;
  measure time-to-instruction, corrections, and kid-learned-a-rule.

## Earlier (design phase)

- Stack: React + TS + Vite; static bundled JSON reference data; Dexie/IndexedDB
  for user state; installable PWA. In-browser SQLite rejected as overengineering.
- Ruleset: D&D 2024 SRD 5.2 (CC-BY-4.0) via Open5e.
- Adjudicator is a pure-function engine; TDD with gameplay integration tests.
- Ranged auto-crit correctly caught by TDD (auto-crit is melee-only).
- NOTE: an earlier TDD "fix" for Unconscious-at-range was itself wrong (invented a
  non-RAW advantage-precedence rule). Corrected 2026-07-25 after code review:
  at range, Unconscious adv + granted-Prone dis CANCEL to normal. See adjudicator.md.
