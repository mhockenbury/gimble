# gimble — Design Doc

A tabletop **DM adjudication aid** for D&D 2024 (5.2). It does not replace the
physical game — no dice rolling, no simulated game, no virtual tabletop. It
tells the DM (and players) **what to physically roll and what number to beat**,
then gets out of the way.

---

## 1. Vision & the wedge

Existing tools (D&D Beyond, Improved Initiative, Roll20/Foundry) either roll the
dice for you or track state without composing rulings. gimble sits in the gap:

> Player 1 attacks Goblin 2 → gimble says
> **"Roll 1d20 + 5, beat AC 15. On hit: roll 1d6 + 3 slashing."**
> The humans then roll physical dice and report the result.

**The wedge is the adjudicator** — the thing that reads current combat state and
answers *"what physically needs to happen right now?"* Everything else exists to
feed it accurate context.

### The one design principle

**Every piece of tracked state exists because it changes what the app tells you
to roll.** If a feature doesn't change an adjudication, it's probably scope creep
toward a VTT. Test every feature against this line.

### The teaching layer (co-primary goal)

Primary players are Matt's younger kids, new to D&D. gimble should **coach, not
just track** — surfacing what a character *could* do and *why it matters*
mechanically. This is a first-class product direction, not a nice-to-have, and
it's why we hand-author the condition→rule mapping (we own the explanations).

Suggestions split into two kinds:
- **Position-independent facts** — stated outright, no location needed:
  "Goblin is Restrained → you have advantage"; "you have advantage → Sneak
  Attack applies, +3d6"; "enemy resists fire → half damage"; "bonus action still
  available." This is the bulk of the teaching value.
- **Position-dependent rulings** — gimble does NOT track positions (that's the
  VTT line). Instead it **asks a one-tap question** exactly when a ruling needs
  geometry: melee attack → *"Within 5 ft? [Yes][No]"*. The human supplies the one
  bit gimble can't see. Better for teaching: the kid links table position to rule
  consequence every turn.

### Geometry handling (decided 2026-07-25)

- **One-tap prompts, no position tracking.** No grid, no range state stored.
- **Default = assume in-range, show the caveat.** gimble composes the melee
  ruling assuming adjacency but prints "assuming within 5 ft — tap to change,"
  keeping play fast without being silently wrong.
- Optional lightweight range-band chips (melee/near/far) deferred to a later
  phase if live prompting proves too frequent.
- **UI rule (per review):** an *assumed* (unconfirmed) geometry answer must be
  **visually unmistakable** — an unconfirmed assumption must never look like a
  verified ruling. The "assuming within 5 ft" state needs distinct styling (e.g.
  dashed/amber caveat) from a confirmed ruling, so the DM always knows which they
  are looking at.

### Explicit non-goals (the anti-VTT boundary)

- ❌ No dice rolling / RNG resolution. Humans roll physical dice.
- ❌ No grid, map, tokens, or positional/movement tracking.
- ❌ No fog of war, no line-of-sight computation.
- ❌ No full character-sheet management for players (they keep their sheets).
- ✅ Tracking HP, conditions, initiative — allowed, because they change rulings.
- ✅ Computing "roll X, beat Y" and post-hit damage math — the core.

---

## 2. Target profile

| Decision            | Choice                                              |
|---------------------|-----------------------------------------------------|
| Ruleset             | D&D 2024, SRD 5.2 (`srd-2024`, CC-BY-4.0)           |
| Primary device      | Laptop / desktop **web app**                        |
| Homebrew            | Data model allows it; **editors deferred** to later |
| Day-one killer      | **Attack / roll adjudicator**                       |

---

## 3. Data foundation

**Source:** [Open5e API](https://api.open5e.com) v2, filtered to
`document__key=srd-2024`. Verified 2026-07-25 that this document exists and is
CC-BY-4.0 licensed.

The creature data exposes the exact fields the adjudicator needs. **Attack math
is nested inside `actions[].attacks[]`** (confirmed in Phase 0 spike):

```
creature:  { armor_class, hit_points, ability_scores, saving_throws,
             skill_bonuses, resistances_and_immunities (dmg res/imm/vuln +
             condition_immunities), passive_perception, initiative_bonus, ... }
actions[]: { name, desc, action_type, attacks[] }
attacks[]: { attack_type, to_hit_mod, reach, range, damage_die_count,
             damage_die_type, damage_bonus, damage_type }
```

**Phase 0 verified (2026-07-25):** AC/HP/abilities/saves 100% populated across all
331 creatures; 90% have structured attacks. The ~10% tail (trivial fauna + a few
prose-only casters) needs a **prose-description fallback** in the adjudicator.
**Conditions are NOT in the API for SRD 2024** — the condition→rule table is
hand-authored against SRD 5.2 text. See notes.md.

**Strategy:** pull SRD creatures/spells/conditions **once at build time** into a
local normalized store (JSON or SQLite) shipped with the app. No live API
dependency at the table (games happen where wifi may not). Attribution notice
required by CC-BY-4.0 shown in an About/credits screen.

---

## 4. The adjudicator (core engine)

Input: an **interaction** — an actor, an action, and a target.
Output: a **roll instruction** — dice to roll, threshold to beat, and the
follow-up (damage / effect) if it succeeds.

### Interaction types

**MVP scope: attacks only** (the vertical slice). Saves and checks are post-MVP
and arrive first as a generic *manual* save/check prompt (DM enters the DC), not a
spell-database integration.

1. **Attack roll** (MVP) — d20 + to-hit vs target AC → on hit, damage dice.
2. **Saving throw** (post-MVP) — target rolls d20 + save mod vs a DM-entered DC.
3. **Ability / skill check** (post-MVP) — d20 + modifier vs a DM-entered DC.

### What the engine composes (v1)

For an attack `Actor → Target`:
- Base: `d20 + actor.action.to_hit_mod` vs `target.armor_class`.
- **Advantage/disadvantage** from conditions on either side (e.g. attacker has
  advantage if target is *prone & adjacent*, *restrained*, *blinded*, etc.;
  disadvantage if attacker is *prone*, *poisoned*, etc.).
- Output states net adv/disadv and *why* ("advantage: target is Restrained").
- On hit: `Ndice + damage_bonus` of the damage type, then flag target's
  **resistance / immunity / vulnerability** to that type ("Goblin is resistant
  to fire — halve the rolled total").

### Deliberately NOT auto-resolved

gimble states the rule; the human applies it. E.g. it says "halve for
resistance," it does not compute the halved number from a roll it never saw.
It *can* apply damage to tracked HP once the human reports the rolled total.

### Condition → rule mapping

A static table maps each SRD 2024 condition to the mechanical changes it causes
(attacks against, attacks by, saves, speed, action economy). This table is the
brain of the adjudicator and the highest-value / highest-care artifact to build.
See `notes.md` for the full mapping.

---

## 5. Modes

Two distinct UX modes, intentionally separated:

### Prep mode (out of combat)
Three-zone layout (wireframed 2026-07-25):
- **SRD library** (left): search + CR/type filters over all 331 creatures; each
  row shows AC/HP/lead attack; one tap adds to the encounter.
- **Encounter builder** (center): rows with a quantity stepper (auto-naming
  preview — "Goblin 1/2/3", singles un-numbered), live difficulty read
  (creature count · XP · vs-party rating), and per-creature stat/rider summary
  (e.g. Goblin Boss "+1d4 dmg if advantage" surfaced from prose). Footer:
  **"Start combat →"** (the prep→live handoff) + "Save to shelf."
- **Session shelf + party** (right): several encounters staged for the night;
  party roster storing only adjudication-relevant stats (AC, saves, passive Prc,
  attack lines) with a **per-PC coaching toggle** (on for kids, off for the DM's
  own character).
- Deferred: homebrew stat-block editor (beyond the live quick-add custom combatant).

### Live mode (at the table) — the money screen
- **Initiative list** down one side: order, current turn, HP, active conditions.
  - **Conditions shown as chips on EVERY combatant (PCs + monsters), each with a
    remaining-duration segment** (e.g. "Restrained · 1 min", "Poisoned · save ends",
    "Blessed · 4 rd", "Frightened · → next turn"). Free-form/color tags (e.g.
    "Hidden", "Sneaking") shown as dashed no-mechanics chips. Durations tick down
    on turn advance; see notes.md condition-duration model.
  - Enemy initiative auto-grouped from `initiative_bonus`; **PC initiative typed
    from called-out physical d20s** (the one irreducible entry moment).
  - **Quick-add** always visible: search SRD → drop a creature into the live
    order for emergent play. Plus a ~15-sec custom combatant (name/AC/HP/1 attack)
    for improvised NPCs — the only "homebrew" in early phases.
- **Active combatant panel**: their actions as tappable buttons, plus the
  **teaching layer** — coach chips showing available plays and why.
- **Adjudication flow**: pick action → pick target → (one-tap geometry prompt if
  needed) → gimble prints the roll instruction card. Human rolls, reports number,
  gimble applies HP/condition changes.
- Fast, glanceable, low-reading. Keyboard shortcuts (desktop-first).

---

## 6. Architecture (proposed, to firm up in planning)

```
+-----------------+     build-time      +------------------+
|  Open5e API     | ──────ingest──────▶ | local SRD store  |
|  (srd-2024)     |                     | (JSON / SQLite)  |
+-----------------+                     +------------------+
                                                 │
                                                 ▼
   +---------------------------------------------------------+
   |                    gimble web app                        |
   |                                                          |
   |  Prep mode        Adjudicator engine        Live mode    |
   |  (encounter/     (interaction → roll         (initiative,|
   |   party build)    instruction; condition      combat     |
   |                   rule table)                 dashboard) |
   +---------------------------------------------------------+
```

### Stack — DECIDED (2026-07-25)

```
React + TypeScript + Vite            ← app + type-safe adjudicator engine
├── Reference data: static bundled JSON, loaded into memory
│     srd2024_creatures.json (618 KB / 64 KB gz, 331 rows) + conditions_2024.json
│     → in-memory search/filter (no DB engine needed for 331 rows)
├── Persistent state: Dexie.js over IndexedDB
│     campaigns / encounters / party / activeCombat
│     → survives browser restarts, offline, models Campaign→Encounter→Creature
├── Installable PWA (Vite PWA plugin + service worker)
│     → app shell + data cached; works at the table with no wifi; installs to laptop
└── Adjudicator: pure TS module over the two data files
      → the 5 worked examples in adjudicator.md become unit-test fixtures
```

**Rationale:** TS for the correctness-critical engine (domain types catch rules
bugs). Reference data is tiny → no database needed for it. Dexie/IndexedDB over
in-browser SQLite deliberately — SQL joins solve a scale/complexity problem we
don't have (3 tables, dozens of rows); matches the no-overengineering principle.
All client-side: "deploy" = static files anywhere; no backend, no accounts.

**Deferred integrations:** D&D Beyond character import (party's sheets live there
already) — a post-MVP follow-on; no official API, feasibility to be researched.

---

## 7. Phased roadmap

Re-scoped 2026-07-25 after design review: the first release is **one complete
live-play loop**, not a "table operating system." Everything else earns its way in
through real family playtests. See §10 for the review response.

- **Phase 0 — Data spike:** DONE. Ingested `srd-2024` creatures + conditions.
- **Phase 1 — Adjudicator engine:** DONE. Attack-roll composition, adv/disadv
  netting, resistance flagging, geometry, prose fallback, coach lines. Pure TS.
- **Phase 1b — Combat state model:** DONE. Snapshots + undoable event log,
  post-roll resolution, event validation.
- **Phase 2 — MVP: the one live-play loop.** The whole vertical slice, attacks only:
  1. Load/create a small encounter + 2–4 PCs (minimal prep — see below).
  2. Set initiative, select the current turn.
  3. Choose an attack + target.
  4. Get a correct, explainable ruling (engine already does this).
  5. Record hit/miss and the HP change.
  6. **Undo the last action.**
  Includes: snapshot combat state, event-log mutations (§8), minimal encounter
  builder (type in creatures by name + counts; pick PCs), and session
  continuation (reopen the exact active combat after restart).
- **Phase 3 — Earn-your-way-in (post-playtest), roughly in trust order:**
  combat history browser; manual contextual modifiers (cover, hidden, Bless/Bane)
  as *visible sources*; condition/effect cards with expiry; multiattack/repeat
  actions; richer Prep (library search, difficulty, shelves, campaigns);
  generic save/check prompt; duration automation; PWA polish.
- **Deferred until manual PC entry proven in real sessions:** D&D Beyond import,
  homebrew stat-block editor, spell adjudication depth, house-rule config.

### Minimal Prep for the MVP (kept, not deferred)
The review recommended deferring Prep, but you prep real sessions, so the MVP
keeps a *lightweight* builder: add creatures by name + count (auto-named), pick
PCs from a small roster. The *rich* prep (search/filter, difficulty rating,
shelves, campaign grouping) is what defers to Phase 3.

---

## 8. State model (redesigned after review, 2026-07-25)

Two decisions from the review reshape the state layer. They are **coupled**:
snapshots + events make undo trivial (replay events over the initial snapshot).

### 8a. Live combatants are SNAPSHOTS, not references

When combat starts, each combatant **snapshots all adjudication-relevant stats**
(AC, saves, attacks, resistances, coaching, starting conditions). It keeps a
`sourceRef` for display/traceability only. Rationale: a roster edit mid-session,
or a future SRD-data update, must NOT silently alter a fight already in progress.
The adjudicator reads the snapshot; base data is immutable to the live fight.

```ts
CombatantSnapshot {
  instanceId,
  sourceRef: { kind: "pc"|"srd"|"custom", id },   // display/traceability only
  name, ac, hpMax,
  saves, passivePerception, attacks,
  damageResistances, damageImmunities, damageVulnerabilities,
  coaching,
  initialConditions: ConditionInstance[]           // conditions at combat start
}
```

### 8b. Mutations are an EVENT LOG (undoable)

All changes to live combat are events appended to a log. Live state is a
**reduction** of the initial snapshots + the event sequence. "Undo last" pops the
last event and re-reduces. UI may initially expose only "Undo last," but the model
is a full history from day one — higher table-value than duration automation.

```ts
CombatEvent =
  | { t: "damage",     target, amount, damageType?, crit? }
  | { t: "heal",       target, amount }
  | { t: "tempHP",     target, amount }
  | { t: "condition-add",    target, condition: ConditionInstance }
  | { t: "condition-remove", target, key }
  | { t: "turn-advance" }
  | { t: "combatant-add" | "combatant-remove", ... }
  // every event carries an id + is reversible by re-reduction.

ActiveCombat {
  id, encounterId?, round, turnIndex,
  snapshots: CombatantSnapshot[],
  events: CombatEvent[]        // the source of truth for current HP/conditions
}
```

Derived live values (current HP, active conditions) are computed, never stored —
so they can never drift from the event history. Session continuation (§Phase 2)
just reloads `ActiveCombat` and re-reduces.

### 8c. RulingContext replaces the `within5ft` boolean

Geometry generalizes to an ephemeral, per-ruling context populated by one-tap
questions ONLY when a ruling needs them (never map tracking):

```ts
RulingContext {
  within5ft?: boolean
  withinNormalRange?: boolean
  cover?: "none"|"half"|"three-quarters"|"total"
  attackerCanPerceiveTarget?: boolean
}
```

MVP populates only `within5ft`; cover/visibility slot in later WITHOUT reshaping
the engine signature. The engine treats unanswered fields as "assume favorable,
show the caveat."

> **As built:** `adjudicateAttack` currently takes `AttackOptions { attackMode,
> within5ft }` rather than the full `RulingContext` object. `attackMode` (melee/
> ranged) covers versatile weapons; `within5ft` covers the geometry fork. Relational
> effects the engine can't verify (Grappled/Frightened) surface as `ruling.caveats`
> instead of dice modifiers. The broader RulingContext (cover, perceive) lands when
> those sources do — Phase 3.

### 8d. Condition duration semantics (made unambiguous)

`ConditionInstance` gets an explicit owner/trigger instead of a loose flag:

```ts
ConditionInstance {
  key,                                 // → conditions_2024.json (or free-form tag)
  source?,                             // "Cloudkill"
  expiry: {
    kind: "start-of-turn"|"end-of-turn"|"after-n-rounds"|"until-save"|"indefinite",
    ownerInstanceId?,                  // WHOSE turn triggers expiry (explicit)
    rounds?,                           // for after-n-rounds
    save?: { ability, dc }             // for until-save
  },
  requiresConcentration?: boolean,     // breaks on concentration loss
  concentrationSourceId?,              // who is concentrating
  isFreeform?                          // "Hidden"/"Sneaking" — display only
}
```

Defined behavior: "start/end of whose turn" is explicit via `ownerInstanceId`;
initiative reordering doesn't change ownership; concentration effects are removed
when their `concentrationSourceId` loses concentration. **Duration AUTOMATION
(auto-ticking/removal) is deferred to Phase 3** — the MVP records and displays
expiry, and the DM removes conditions manually via events. The schema is correct
now so automation is additive later.

### 8e. Persistence (Dexie/IndexedDB) — library layer

Reference creatures stay in bundled JSON; only user state persists.

```ts
Campaign  { id, name, notes, createdAt }            // Phase 3 UI; schema now
Encounter { id, campaignId?, name, createdAt, entries: {creatureKey, count}[] }
PC        { id, name, cls, level, ac, saves, passivePerception,
            attacks, coaching }                     // minimal stats; players keep sheets
// ActiveCombat (§8b) is also persisted for session continuation.
```

## 9. Post-roll flow — "done for a turn" (new, per review)

Instruction generation was well specified; the *post-roll* flow needs equal
precision. The MVP must define:

- **Hit / miss / natural 20 / natural 1** — the DM reports the d20 result; gimble
  classifies (nat20 → auto-hit + crit prompt; nat1 → auto-miss).
- **Damage entry** — DM rolls physical damage, enters the total. On a crit,
  gimble instructs "roll damage dice twice" (never doubles a number it didn't see).
- **Resistance / vulnerability / multiple types** — applied as visible
  instructions on the entered total (engine already flags these).
- **Healing and temporary HP** — explicit events (temp HP doesn't stack; replaces).
- **HP reaches zero** — MVP: gimble *records* 0 HP and flags it; guided
  death-saves/next-steps deferred (an explicit non-goal for MVP to avoid drift).
- **Undo / history** — prominent, per §8b.

## 10. Design-review response (2026-07-25)

External review of the specs. Adopted: one-loop MVP re-scope (§7, with minimal
Prep kept); event-log + snapshot state model (§8a–b); RulingContext (§8c);
explicit duration semantics (§8d); post-roll flow spec (§9); Sneak Attack coach
wording fix (see adjudicator.md §5). Deferred per review: rich Prep, saves/checks
(post-MVP generic prompt), duration automation, D&D Beyond import, PWA polish.
Product commitment: **3–5 rough family playtests before building rich Prep**,
measuring (1) time from "I attack" to instruction, (2) corrections/overrides,
(3) whether a kid learned a rule because of gimble.

## 11. Open questions

Tracked in `notes.md §Open Questions` (pruned of resolved items).
