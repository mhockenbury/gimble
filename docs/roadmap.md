# gimble — Roadmap & Extensibility Plan

Living document. Records the direction toward the *full gameplay experience* so
today's decisions leave room for it — without building it all now. Newest thinking
at the top of each section. Pair with `decisions.md` (what/why, chronological).

## Guiding principle (unchanged)

gimble adjudicates; it never replaces the physical game. Every expansion below is
"give the DM/players faster, correct rulings" — not "simulate the game." Data and
features earn their way in through real family playtests.

---

## 1. Current foundations (what we can build on)

- **Engine**: pure adjudicator (attacks, saves, adv/disadv netting, conditions,
  damage) + a snapshot/event-log combat reducer (undoable).
- **Data**:
  - SRD 2024 creatures — bundled JSON from Open5e (`srd2024_creatures.json`).
  - Conditions — hand-authored `conditions_2024.json` (mechanics the API lacks).
  - PCs — transcribed from Roll20 PDF exports, persisted in IndexedDB, versioned
    (`IMPORT_VERSION`) so stat corrections migrate to existing users.
- **Persistence**: Dexie/IndexedDB `party` store (extensible to more stores).

## 2. Data sources — how far Open5e takes us

Verified Open5e v2 exposes: `/spells`, `/feats`, `/weapons`, `/armor`, `/items`,
`/magicitems`, `/classes`, `/species`, `/backgrounds`, `/conditions`. So the
*reference* side of "full gameplay" is data-available under CC-BY-4.0, same as
creatures. Ingestion pattern is already proven (build-time pull → bundled JSON →
in-memory).

**What each unlocks (roughly in likely-need order):**

| Data | Enables | Notes |
|------|---------|-------|
| **Spells** | Spell-based attacks & saves with real DCs/damage; "cast X" flow | Biggest gameplay lever for casters (we have a Druid). Open5e spell objects carry level, school, save ability, damage, range. |
| **Weapons** | Weapon properties (finesse, thrown, versatile, mastery) instead of hand-modeled | Would let PC/monster attacks derive to-hit/damage from rules, not transcription. |
| **Feats / class features** | Coach-layer depth ("you have Sneak Attack…"), leveling | Ties to the known-abilities table the coach layer already anticipates. |
| **Magic items / equipment** | Attunement, item-granted attacks/bonuses, inventory | Lower priority for combat adjudication; matters for "get new equipment." |
| **Classes / species / backgrounds** | Character creation / leveling from scratch in-app | Only needed if we build a full character builder (see §4 — likely we defer to Roll20 as source of truth). |

**Recommendation:** ingest **spells first** when we go past PDF-static PCs —
it's the highest adjudication value and directly serves the caster experience.
Weapons second (to reduce transcription). The rest are character-builder concerns
we can defer.

### 2a. Class / race / feat components — how they're factored (decided 2026-07-26)

**We do NOT re-derive stats from class/race/level.** gimble reads the *finished*
numbers off the character sheet, where Roll20 has already applied every class/race/
feat effect. Re-audited Ervid & Val against their PDFs (2026-07-26): every stat
gimble uses — AC, HP, saves, initiative, weapon to-hit, spell attack bonus, spell
save DC — matches the sheet exactly. So class/race/feat math IS in our numbers,
applied at the sheet level (source of truth = Roll20, per §3-A). No character
engine in gimble.

**The real gap is SITUATIONAL features** a static sheet can't pre-bake because they
depend on the combat moment:
- **Conditional riders**: Sneak Attack (+d6 with advantage/adjacent ally), Rage,
  Divine Smite, Hunter's Mark.
- **Distinct racial/class actions**: Dragonborn **Breath Weapon** (Val has one),
  Channel Divinity, Second Wind.
- Both PCs' sheets list these plainly (Ervid: Sneak Attack, Weapon Mastery, Alert;
  Val: Breath Weapon, Magic Initiate) — so they're transcribable, like spells.

**Plan (documented; build later):** add a per-PC structured **`features[]`** list,
transcribed from the sheet like `spells[]`. Two kinds:
- **Coach reminders** — surfaced at the right moment through the existing coach
  layer, using the trust-rule wording we already established ("Sneak Attack may
  apply — confirm advantage or an adjacent ally"). gimble prompts; the human
  decides. No auto-application of conditional damage.
- **Feature-actions** — a feature that's really an action (Breath Weapon = a save
  in an area) becomes an entry in the action picker, reusing the spell/save routing
  we already built (Breath Weapon → pre-filled DEX/CON save panel).

This stays within "adjudicate, don't replace": features are reminders + reused
save/attack flows, never a re-derivation of the character.

## 3. The PC data model tension (the real design question)

Today a PC is a **static snapshot** transcribed from a Roll20 PDF: fixed AC, saves,
attacks, hpMax. That's correct for *running* a fight, but the "full experience"
means PCs **change between sessions**: level up, swap prepared spells, gain
equipment, take feats.

Two philosophies, and we should pick a direction now even if we implement later:

- **(A) gimble stays a runner; Roll20 stays the character source of truth.**
  Re-export the PDF after leveling → re-import. gimble never owns character
  progression. Simplest; leans on tools that already do this well. The
  `IMPORT_VERSION` migration + a real in-app import UI make re-import painless.
- **(B) gimble becomes a character manager too.** Store editable PCs, support
  leveling/spell-prep/equipment in-app using Open5e class/spell/item data. Much
  bigger; overlaps with what Roll20/D&D Beyond already do well.

**Leaning (A)** — it matches the "adjudicate, don't replace" principle and avoids
rebuilding a character builder. The extensibility we need for (A):
- **In-app PDF import** (drop a file → parse → save/update by id). Replaces
  code-edit transcription. *Next-tier priority.*
- **Editable stored PCs** (tweak a stat, add a one-off item bonus, mark a spell
  prepared) — a light overlay on the imported base, NOT a full builder. The Dexie
  `StoredPC` + versioning already anticipates edit-vs-reimport reconciliation.
- **Per-session PC state** (current HP, prepared spells for the day) vs **durable
  PC identity** (the sheet). Keep these separate so a re-import doesn't wipe
  session state, and a level-up doesn't confuse a mid-session fight.

## 4. Data model extensibility to preserve now

So future work doesn't require reshaping the core:

- **Attacks/spells as a common "action" shape.** Weapon attacks and spell attacks
  already share the `Attack` structure (to-hit/dice/type/range). Keep spells fitting
  that shape (a spell attack IS an attack; a spell save reuses `adjudicateSave`),
  so "cast a spell" is mostly a data + picker problem, not new engine work.
- **Conditions carry source + expiry** (already in `ConditionInstance`). This is
  what lets "on a failed save, apply Poisoned until save-ends" work and later tie
  to spell durations/concentration. Duration *automation* stays deferred; the
  shape is ready.
- **Effects reference conditions by key** — a spell/trap's "on fail" outcome is a
  condition key + optional duration, applied via the existing `condition-add`
  event. (Implemented for saves→conditions; see decisions.md.)
- **New Dexie stores are additive** — spells/feats bundled as static reference JSON
  (like creatures); only *user* state (PCs, encounters, active combat) is persisted.

## 5. Sequenced future iterations (not commitments — a map)

Rough order, each gated on playtest value:

1. **saves → conditions** (DONE / in progress): a failed save can apply a condition.
2. **Session continuation** (DONE): active combat persisted to a singleton Dexie
   store; App offers "Resume fight" after a restart. Undo history survives too.
3. **In-app PDF import UI**: self-serve PC import/update, replacing code edits.
   Related: a **custom-creature editor / paste-JSON import** (self-serve monster
   entry). Foundation shipped 2026-07-26 — `src/data/customCreatures.json` (hand-rolled,
   merged after the SRD) covers non-SRD/adventure creatures now; the UI reuses that
   schema + merge path. Seeded Lizardfolk Warden, Nothic, Kuo-toa Marauder from 5e.tools.
4. **"Cast a spell" flow** (DONE): spells are first-class actions on the caster —
   attack-spells route through the attack path, save-spells open the save panel
   pre-filled (caster DC + ability + on-fail condition). Per-PC known spells
   (transcribed from the PDF); no full-library ingest yet.
5. **Condition duration automation** (DONE): turn-boundary durations are auto-expired
   in the reducer. A condition applied on a failed save can carry a start-of-turn /
   end-of-turn expiry keyed to the target; the reducer drops it at that combatant's
   turn boundary during the fold (derived, so undo re-adds it). SavePanel offers the
   duration; timed conditions show an amber ⏳ chip. Deferred: after-n-rounds,
   until-save (both require extra per-instance bookkeeping and had no playtest demand
   yet).
6. **Per-PC features list** (§2a): all four tiers now shipped and browser-verified:
   toggleable effects (Rage → resistance; Reckless Attack → two-way advantage),
   feature-actions (Breath Weapon, Rondez's Channel Divinity: Turn Undead → pre-filled
   save), passive reminders, and the Sneak Attack coach rider (trust-rule wording).
   Passive always-on resistances are now applied mechanically: Val's Draconic poison
   resistance flows record → combatant → onHit (`PartyMember.damageResistances`).
   Healing spells (`kind: 'heal'`) done. Spell/feature area + range surfaced in the
   action list and save panels. IMPORT_VERSION = 10.
7. **Weapon/feat data**: derive attack math from rules; deepen the coach layer.
8. **Light PC edits / leveling-via-reimport**: durable identity vs session state.
8. **Multiple simultaneous combats** (DONE 2026-07-28): split-party support — App owns
   a `combats[] + selectedId` set, a CombatSwitcher moves between fights (one full-screen
   at a time), each persisted by its own id (Dexie v3). Independent HP/turn/undo per
   fight; a PC is in at most one combat. See decisions.md.
9. **Multi-encounter sessions / campaigns**: the deferred prep-richness (shelves,
   difficulty, campaign grouping) from the original design.

Magic items, full character building, and anything resembling a VTT remain out of
scope unless a playtest proves the need.

## 6. Code-review response (2026-07-26)

External review (gameplay gaps + architecture). Triage + decisions:

**Bug-fixes (correctness, do first):**
- **Versatile/thrown weapon mode locked to melee** — `LiveScreen` hardcodes
  `canMelee ? 'melee' : 'ranged'`, so a Dagger can never be thrown despite the
  `attackMode` system built for exactly this. Add a melee/ranged toggle when a
  weapon can do both.
- **Reach-weapon auto-crit** — auto-crit vs Paralyzed/Unconscious needs the
  attacker within 5 ft; a reach weapon is melee at 10 ft. Guard on
  `within5ft !== false`.

**High-value gameplay (chosen next after bug-fixes):**
- **Spells as first-class actions** (DONE) — attack-spells route to the attack
  path; save-spells open the save panel pre-filled (caster DC + ability + on-fail
  condition). Per-PC known spells, no full-library ingest.

**Cheap teaching wins (soon):**
- **Ranged-in-melee disadvantage** (2024 RAW) — extend the geometry prompt with
  "enemy within 5 ft of you?" for ranged attacks. Strong teaching moment.
- **Cover toggle** (+2/+5 AC on the ruling card) — frequent DM call; cheap. Rated
  higher than the review suggested.

**Medium:**
- **Concentration check prompt** — data (`requiresConcentration`/source) already
  modeled; wire a prompt when a concentrating combatant takes damage.
- **0-HP handling — cheap half now (DECIDED):** monsters visibly die/collapse at
  0 HP; PCs auto-drop Unconscious + Prone. Full death-save tracking (3/3
  checkmarks, stabilize) deferred as a separate later feature.

**Architecture notes:**
- `toCombatant` bridge in LiveScreen — synthetic object per render; a cleanup, not
  a bug. Consider adjudicate* accepting LiveCombatant/snapshot directly. Medium.
- Turn-index modulo vs dynamic rosters — LATENT: `combatant-add/remove` events
  exist in the type but aren't handled by the reducer yet. Fix when we add dynamic
  rosters (track explicit turn pointer, not `turnsTaken % count`).

## 7. Second review — pre-playtest table friction (2026-07-26)

External review of remaining gameplay gaps before the first family playtest. Status:
- **A. AoE save damage in SavePanel** (DONE) — full/half per target, one-tap apply.
- **B. Multiattack / repeat-attack ergonomics** (DONE) — "Apply & next swing" keeps
  target+attack; monster Multiattack surfaced as a banner (separate commit).
- **C. Manual Adv/Dis override** (DONE) — DM-ruling chips inject an AdvSource.
- **D. End-of-turn "save-ends" prompts** (DEFERRED) — needs the `until-save` expiry kind
  wired with per-condition save DCs; no immediate demand. Note: start/end-of-turn
  durations already auto-expire; this is specifically the save-to-shake-it-off case.
- **E. Quick HP/Temp-HP tweak in the rail** (DONE).
- **F. "Other actions" teaching chips** (DONE) — Dodge/Disengage/Dash/Help/Hide.
- Monster **special actions** (Multiattack + save-actions like Rotting Gaze / breath
  weapons) surfaced in the action picker (predates the review; DONE).

Next after a mock/family playtest: D (save-ends prompts), death-save tracking, and the
in-app import/custom-creature UI.
