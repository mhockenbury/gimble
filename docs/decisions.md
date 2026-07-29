# Design Decisions (ADR-lite)

Short record of decisions that shape the code, newest first. Full rationale lives
in `design.md` / `adjudicator.md`.

## 2026-07-28 — Multiple simultaneous combats (split party)

From the first-session feedback: a player split off and fought solo while the party
fought elsewhere; gimble could only run one fight.
- **Singleton → keyed collection.** The active-combat store moved from one row
  (`key: 'active'`) to one row per combat, keyed by the combat's own id (Dexie v3 +
  migration of any in-progress singleton). `ActiveCombat` gained a `name` (switcher
  label — previously the encounter name wasn't stored anywhere) and `buildCombat` now
  mints a unique id (`combat-<slug>` / `-2` / …) so same-named fights don't collide.
- **App shell owns the set.** `combats[] + selectedId`; a CombatSwitcher chip bar moves
  between fights (one full-screen at a time — not split-view, Matt's call). Engine +
  reducer unchanged — they were already per-combat.
- **Independent state via an onChange hook.** LiveScreen/useCombat report the live combat
  up so App's list tracks each event log; switching away/back preserves HP/turn/undo.
  (First cut re-seeded from the stale pre-edit snapshot — fixed.)
- **Each PC in at most one fight** (Matt's call): Prep warns (confirm) when adding a PC
  already in another live combat, via `pcsInCombats`.

## 2026-07-26 — First live-session feedback fixes

After the first family playtest (played with the bundled PCs; Roll20 was down). Matt's
feedback → three fixes shipped, one feature planned:
- **Crits/fumbles felt "missing".** The engine already handled nat20/nat1, but the
  natural-die entry was an easy-to-skip toggle. Reframed as an explicit prompt with
  prominent Nat-20/Nat-1 buttons + LOUD gold "★ CRITICAL HIT!" / red "✕ Critical miss!"
  banners; added a `fumble` flag so a nat-1 miss reads distinctly.
- **Death saves easy to miss visually → full tracking.** New `death-save` event; reducer
  derives 3-success (Stable) / 3-fail (Dead) with heal-reset, all from the log (undo-safe).
  Loud red "DOWN — DEATH SAVES" banner + pips + tap buttons in the rail.
- **PC equipment missing/wrong.** Root cause: transcription read only the Combat
  Reference Attacks table; weapons also live on the separate Inventory page (Val's Sickle
  was Inventory-only). Full re-audit of all four sheets — added real gear, removed
  fabricated entries (Ervid's Shortsword/Shortbow), fixed Rondez Cure Wounds→Healing Word.
  See [[feedback-gimble-pc-equipment-source]]. IMPORT_VERSION → 13.
- **PLANNED next: multiple simultaneous combats** (split party). Matt wants to run a
  separated player's solo fight alongside the main party's. Requires moving the single
  activeCombat singleton → multiple named combats + a switcher. Deferred to a focused pass.

## 2026-07-26 — Pre-playtest table-friction batch (review items A/B/C/E/F)

From an external review of remaining gameplay gaps. Built A, B, C, E, F; deferred D
(until-save end-of-turn prompts) — it needs per-condition save DCs plumbed and had no
immediate demand.
- **A — AoE save damage in SavePanel:** rolled-damage field → per-target full (fail) /
  half-round-down (pass) with one-tap apply + "deal to all". Threads damageDice/type
  through the save prefill, so cast save-spells AND enemy save-actions (Rotting Gaze,
  breath weapons) resolve damage in-panel. Closes the biggest loop.
- **B — "Apply & next swing":** records a hit but keeps target+attack+geometry so
  multiattack / Extra Attack swings don't cost 3 re-select taps each.
- **C — DM manual Adv/Dis override:** forceAdvantage/forceDisadvantage inject a "DM
  ruling" AdvSource that nets by the normal cancel rule; chips on the RulingCard. Covers
  situational calls (high ground, Help, distracted) the engine can't infer.
- **E — Quick HP/Temp-HP tweak in the rail:** ± HP inline editor (Damage/Heal/Temp) per
  card for falling/traps/out-of-combat healing; rail damage still triggers concentration.
- **F — "Other actions" teaching chips:** collapsible Dodge/Disengage/Dash/Help/Hide
  reminders, shown only for a coaching combatant.

## 2026-07-26 — Monster special actions surfaced (Multiattack + save-actions)

- **Monsters' `nonattack_actions` are now shown in combat**, mapped onto the existing
  `Feature` model so the action picker + save panel light up for free. A save-shaped
  action parses into a `FeatureSaveAction` (ability/DC/area/damage/on-fail condition),
  so its `Use →` opens the pre-filled save panel exactly like a PC Breath Weapon. This
  was the biggest pre-playtest hole: monsters were "a stat line with one attack".
- **Multiattack renders as a banner above the attacks**, not buried under features — it
  is the DM's "how many swings" instruction. Section relabeled "Special Actions" for
  monsters (vs "Features" for PCs).
- **Reused Feature, didn't invent a new type.** A monster special action IS structurally
  a feature-action, so no new UI/handler — `activeSnap.features` already flowed to the
  picker. Attacks already parsed from prose (Rat's Bite) are excluded to avoid dupes.

## 2026-07-26 — Custom / adventure-specific creatures (hand-rolled JSON)

- **Non-SRD creatures can't be bundled from Open5e** — Lizardfolk Warden, Nothic,
  Kuo-toa Marauder live in the MM / published adventures (HotB, XMM), which aren't
  CC-licensed. So they go in a hand-rolled `src/data/customCreatures.json` (same
  normalized schema), merged into the lookup after the SRD. A custom entry overrides a
  same-named SRD creature (lets you patch a stat block).
- **Sourced from 5e.tools bestiary data for accuracy.** Matt asked to source from
  5e.tools rather than my transcription — right call: my first-pass placeholders were
  wrong (Warden was AC15/HP32/CR1 with Bite/Bone Pike/Poison Spit, not the AC15/HP78/CR3
  Flail/Shield block I'd guessed). Transformer `tools/make-custom-creature.py` parses
  the `{@atkr}/{@hit}/{@damage}` markup into structured attacks[]. 5e.tools blocks
  direct fetches (403); its data comes from the 5etools-mirror GitHub repos.
- **UI creator + paste-import deferred** (Matt's call): bundle-as-JSON now, self-serve
  entry later. The merge path + schema are the foundation both would reuse.

## 2026-07-26 — Backfill 2014-SRD staples missing from the 2024 SRD

- **The 2024 SRD 5.2 document genuinely omits many staples** — Lizardfolk, Orc, Drow,
  Centaur, the classic swarms, NPC blocks (Veteran/Acolyte/Thug). Confirmed via the
  Open5e API: our bundle's 331 == the full `srd-2024` doc; Lizardfolk exists only in
  `srd-2014`. So this was a real hole, not a bad export. (Reported by Matt.)
- **Backfill the genuinely-missing ~28, skip the renamed dupes.** Creatures that were
  merely renamed in 2024 (Goblin→Goblin Warrior, Kobold→Kobold Warrior, Sahuagin→…
  Warrior) are NOT backfilled — that would create confusing near-duplicate picker
  entries. Cross-spelled dupes (Elf, Drow == Drow) also skipped. 2014 records are
  transformed to the bundle schema; their attack prose is parsed into structured
  attacks[]. Tagged `source_edition: '2014'`. Both SRDs are CC-BY-4.0.
- **Ingest is a committed, idempotent script** (`tools/backfill-2014-creatures.py`),
  not a lost one-off — it skips names already present, so a future data refresh can
  re-run it safely.

## 2026-07-26 — Reckless Attack auto-expiry (RAW turn timing)

- **Reckless Attack clears at the start of the barbarian's next turn, not at round
  rollover.** RAW: "Attack rolls against you have Advantage until the start of your
  next turn" — *your* turn. So an enemy acting later in the same round still faces the
  advantage; it only ends when the barbarian's initiative comes back up. Modeled with
  a `start-of-turn` expiry keyed to the barbarian (reuses the condition-duration
  reducer), so the timing falls out for free. Verified in-browser.
- **Not all toggles auto-expire.** Added `Feature.expiresStartOfNextTurn` rather than
  expiring every toggle: Reckless Attack sets it; Rage does NOT (lasts a minute / until
  you stop, so it stays a manual toggle). The flag, set on the toggle-on, attaches the
  expiry to the feature tag.

## 2026-07-26 — SRD attacks hiding in `nonattack_actions`

- **Data-shape gotcha (Open5e SRD 2024):** many single-attack creatures (Rat, Bat,
  Spider, Djinni, Mimic, …) carry their only attack as PROSE under
  `nonattack_actions`, with an empty structured `attacks[]`. Reported by Matt (Rat
  showed no attack in combat). Fixed in `creatures.ts` by parsing those descs.
- **Attack vs. reaction discriminator:** a `nonattack_action` is an attack iff its
  `desc` STARTS with `(Melee|Ranged|Melee or Ranged) Attack Roll:`. Reactions (Parry,
  Redirect Attack, Protection) mention "attack roll" mid-prose but begin with
  `_Trigger:_`, so anchoring to the start excludes them cleanly (0 false positives).
- **Primary-damage-only rule:** structure just the FIRST damage clause; a secondary
  rider ("plus 5 (2d4) Poison damage") must not override a flat primary ("1 Piercing")
  — pick whichever of dice/flat appears earliest. Riders stay in `desc` (surfaced as
  prose). Recovered 33 attacks / 32 creatures; only Giant Fly, Seahorse, Shrieker
  Fungus remain attackless (correct). Regression-guarded by a test asserting exactly
  that set.

## 2026-07-26 — Condition duration automation (turn-boundary, derived)

- **Expiry is derived in the fold, never a stored mutation.** The reducer drops a
  condition at its owner's turn boundary while reducing the event log — end-of-turn
  fires on the next `turn-advance` after the owner's turn, start-of-turn when the
  owner's turn next begins. Same principle as 0-HP handling: `undo` (drop the last
  `turn-advance`) re-derives the condition with no special-casing. Verified in-browser.
- **Only turn-keyed kinds auto-expire.** `start-of-turn` / `end-of-turn` keyed to an
  `ownerInstanceId` cover the bulk of 5e durations ("until the end of its next turn").
  `after-n-rounds` / `until-save` / `indefinite` are deferred — the first two need
  per-instance bookkeeping and none showed playtest demand yet. (User scope choice:
  "turn-boundary durations.")
- **The timer follows the target that failed the save**, not the caster — matching how
  save-condition durations read in the SRD. SavePanel's duration selector defaults to
  indefinite, so nothing regresses. Timed chips render amber with a ⏳ badge.

## 2026-07-26 — Feature depth: Sneak Attack, mechanical resistance, area/range

- **Passive resistances apply mechanically, not as reminders.** Val's Draconic
  poison resistance is threaded `PartyMember.damageResistances` → combatant →
  `composeDamage`, so a poison hit auto-flags "RESISTS poison — halve the total."
  The reminder line stays as a teaching backstop. (User: "apply it mechanically +
  clear reminder.")
- **Spell/feature area + range are shown everywhere they matter** — the action
  list subtitle and the save/feature-action panels — as informational text so the
  DM knows what to physically measure (e.g. Thunderwave · 15 ft cube). gimble still
  never rolls or auto-selects targets. (User: "area + range everywhere it matters.")
- **Sneak Attack is a coach rider, not an auto-applied bonus.** `Feature.sneakAttackDice`
  drives a hint on finesse/ranged attacks: definite when the attacker has advantage,
  "may apply if an ally is within 5 ft — confirm at the table" otherwise. Trust rule:
  gimble verifies advantage, never adjacency.
- **Rondez Channel Divinity: Turn Undead** modeled as a feature-action (WIS save
  DC 12, 30 ft, Undead only → Frightened), reusing the pre-filled save panel.
- IMPORT_VERSION 9 → 10 to refresh seeded records. All four verified in-browser.

## 2026-07-26 — Concentration, 0-HP, blank-char removal, class/race audit

- **Concentration prompt**: casting a concentration spell marks the caster; damage
  to a concentrator surfaces a CON-check banner (DC max(10, ⌊dmg/2⌋)) with one-tap
  roll into the pre-filled save. (code review §D)
- **0-HP handling (cheap half)**: monsters die at 0 (greyed/struck in the rail);
  PCs drop Unconscious + Prone (auto conditions). Derived in the reducer so healing
  reverses it + undo stays clean. Death-save tracking deferred. (code review §E)
- **Removed 'Add blank character'**: blank PCs can't act (no weapons/spells); PCs
  come only from the saved roster. Party rows are read-only + per-session coach toggle.
- **Class/race/feat components**: gimble does NOT re-derive stats — it reads final
  sheet numbers (Roll20 = source of truth). Re-audited Ervid & Val vs their PDFs:
  all stats match exactly. The gap is *situational* features (Sneak Attack, Breath
  Weapon) → planned as a per-PC features list (coach reminders + feature-actions);
  see roadmap §2a. No character engine in gimble.

## 2026-07-26 — Saving throws + two playtest fixes

- **Saving throws built** (was deferred post-MVP; prioritized because a Druid party
  hits saves constantly). `adjudicateSave` composes d20 + save mod vs a DM-entered
  DC, with condition auto-fails + save disadvantage from the existing condition
  table. `SavePanel` ("Call save") is DM-initiated (AoE/breath/trap), not tied to a
  turn. Effect stays human-adjudicated; no spell database.
- **Damage entry fix:** the field applied the raw number typed, so entering the die
  without the modifier under-applied damage. Now an explicit "Roll <formula> and
  enter the total" reminder + "Total damage" label. gimble still does no dice math.
- **PC max HP sourced from the sheet** (`PartyMember.hpMax`) and pre-fills the
  initiative HP fields (editable), replacing manual re-entry.

## 2026-07-26 — PC import via Roll20 PDF + IndexedDB persistence

- **Roll20 import source = the character-sheet PDF export, not HTML/console.** The
  Roll20 characters page is an empty SPA shell (no data in page source), the newer
  Jumpgate VTT doesn't expose `window.Campaign()`, and pasted page-source leaked live
  OAuth tokens. The PDF export has all the data with a clean visual layout.
- **PDFs are transcribed by reading the page images**, not by parsing the (scrambled)
  text layer — a mis-read save would produce a wrong ruling, so accuracy wins over
  automation for a handful of PCs. To-hit computed as proficiency + ability mod.
- **Persistence started (Dexie/IndexedDB).** A `party` store + partyRepo; imported PCs
  seed once and load into prep as reusable "Saved characters". Closes the
  "PCs have no attacks" gap. Active-combat persistence (session continuation) is next.
- Backlog: in-app PDF import UI (drop a file → parse → save), so it's not code-edits.

## 2026-07-26 — Initiative flow + targeting cues (from playtest notes)

Three gaps found running a prep-built fight:
- **Enemy initiative is auto-rolled.** gimble rolls d20 + the creature's SRD
  initiative bonus, per individual, editable. Rationale: this is the ONE sanctioned
  exception to "no dice rolling" — initiative is seating order, not a gameplay
  adjudication roll (attack/save/damage), and hand-rolling a dozen monsters is pure
  friction with zero tabletop value. The principle holds everywhere else.
- **PC initiative = raw d20 + gimble adds the bonus.** Players roll physical dice
  and call out the raw d20; you type that; gimble adds the PC's initiativeBonus.
  PartyMember gains `initiativeBonus`. (Real source later: Roll20 sheet scrape —
  see backlog — which ingests AC/saves/attacks/init bonus, replacing manual entry.)
- **Targeting needs a visible cue.** Monster→PC targeting already works
  mechanically; it just wasn't discoverable. Add an explicit "choose a target"
  prompt on any active turn before a target is picked.

Backlog: **Roll20 character import** — scrape full PC sheets (AC, saves, passive
Prc, attacks, init bonus) from roll20.net accounts. Supersedes manual PC entry and
the earlier-considered D&D Beyond import.

## 2026-07-26 — Minimal prep

Build-your-own encounters, replacing the hardcoded demo:
- **App is a two-mode shell** (prep ↔ live); LiveScreen extracted from App so the
  loop is reusable and independently testable.
- **prep domain** (`domain/prep.ts`): EncounterSpec → expandRoster (PCs first, SRD
  enemies with auto-names + stable ids) → buildCombat (snapshots, PC-HP entry vs
  enemy SRD HP). `creatures.ts` gained name helpers for autocomplete/validation.
- **PrepScreen**: two phases — build (enemy autocomplete + count steppers with
  auto-name preview, PC roster) then initiative entry (PC init+HP, enemies show SRD
  HP read-only). Hands an ActiveCombat to LiveScreen.
- **Known MVP gap**: PC attack lines aren't collected yet, so PCs have no
  structured attacks in a prep-built fight (enemies do, from SRD). Next increment.
- Deliberately excluded (deferred): search/filter, difficulty rating, encounter
  shelves, campaigns — the "rich prep" the review said to defer until playtests.

## 2026-07-25 — Live-play loop UI (MVP vertical slice)

First UI, built over the tested engine:
- **useCombat** is the single stateful seam — owns `ActiveCombat`, derives live
  state each render, exposes intent-named actions that append validated events.
  Everything else is presentational (reads derived state, calls the engine).
- **snapshotCombatant** promoted from the liveLoop test to shared domain code —
  the combat-start flow that freezes adjudication stats + current HP.
- **Components**: InitiativeRail, ActionPicker, RulingCard. The record flow lives
  in RulingCard (d20 → classify → enter damage → apply). Assumed geometry is
  styled distinctly (dashed amber) per the review's "must be unmistakable" rule.
- **demoEncounter** is a hardcoded starter fight — scaffolding until prep exists.
- **Testing**: added RTL + jsdom (UI files opt in via docblock; engine/domain stay
  node). Explicit `cleanup()` in setup (no Vitest globals). App.test.tsx drives the
  whole loop through the DOM.
- Design tokens + component CSS ported from the approved wireframe.

## 2026-07-25 — Second code review (pre-UI correctness pass)

All ten items addressed before building the live UI:
- **Unconscious at range = NORMAL** (adv+Prone-dis cancel). Removed the invented
  suppression rule; verified vs 2024 glossary. (fix commit)
- **Versatile weapons**: Attack carries canMelee/canRanged; the interaction picks
  `attackMode` (melee/ranged), which drives Prone + auto-crit. Fixes Javelin/Spear/
  Dagger being misclassified as ranged-only.
- **Snapshot HP**: added hpInitial/tempHPInitial — a PC can enter combat damaged.
- **isDown → isAtZeroHP**: name now matches behavior (reflects current state).
- **Initiative tiebreak** by explicit `turnOrder`, not name — renames don't reorder.
- **validateEvent** at the append boundary: rejects unknown targets, negative/
  non-integer amounts, duplicate ids, malformed events. applyEvent throws on invalid.
- **Relational conditions** (Grappled/Frightened): emit a "confirm at table" caveat
  instead of a definitive disadvantage the engine can't verify. Ruling.caveats added.
- **RulingContext reconciliation**: `within5ft` boolean replaced by AttackOptions;
  relational cases handled via caveats. Full cover/visibility context = Phase 3.
- **Saves/checks**: types.ts already attacks-only (AttackInteraction); no stale v1.
- **Minimal coach**: buildCoachLines (adv/dis explanation + cancellation, damage
  modifiers, caveats, geometry nudge), wired into adjudicateAttack.

118 tests, build/tsc/lint clean.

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
