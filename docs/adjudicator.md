# gimble — Adjudicator Engine Spec (Phase 1)

> **This is the original design spec; the code is now authoritative.** It reads
> true at the algorithm level, but a few signatures evolved during the build and
> two code reviews — the implementation and its tests are the source of truth:
> - `Attack` carries `canMelee`/`canRanged` (capabilities), not a single `isMelee`;
>   the interaction picks `attackMode: 'melee' | 'ranged'` (versatile weapons).
> - `adjudicateAttack` takes `AttackOptions { attackMode?, within5ft? }`, not a bare
>   `within5ft?` positional (see design.md §8c for the RulingContext direction).
> - Relational conditions (Grappled/Frightened) emit `ruling.caveats`
>   ("confirm at the table"), not auto dice modifiers.
> - Unconscious-at-range nets to **normal** (adv + granted-Prone dis cancel) — the
>   §3 note below has the full history.
> MVP scope is **attacks only**; saves/checks (§6) are post-MVP.

The core. Given an **interaction** (actor + action + target + optional geometry
answer), the engine emits a **Ruling** — what dice to roll, what to beat, why,
and the follow-up on success — plus **coach lines** for the teaching layer.

It never rolls dice. It composes instructions; humans roll and report.

Inputs it reads:
- `data/srd2024_creatures.json` — actor/target stats + structured attacks.
- `data/conditions_2024.json` — condition → mechanical effects + teach text.
- Live combat state — each combatant's current HP and active conditions.

---

## 1. Data types

```ts
type AdvState = "advantage" | "disadvantage" | "normal";

interface Combatant {
  id: string;
  name: string;
  ac: number;
  hpCurrent: number; hpMax: number;
  saves: Record<Ability, number>;      // str..cha modifiers
  passivePerception: number;
  conditions: string[];                 // keys into conditions_2024.json
  damageResistances: string[];          // lowercased damage-type names
  damageImmunities: string[];
  damageVulnerabilities: string[];
  attacks: Attack[];
  isPC: boolean;
  coaching: boolean;                    // per-combatant teaching toggle
}

interface Attack {
  name: string;                         // e.g. "Scimitar"
  toHit: number | null;                 // null => prose-only fallback
  dice: string | null;                  // "1D6"
  damageBonus: number | null;
  damageType: string | null;
  reach: number | null;                 // melee reach ft
  range: number | null;                 // ranged normal ft
  isMelee: boolean;                     // reach!=null && range==null
  desc: string;                         // prose (riders live here)
}

// The three interaction kinds v1 supports:
type Interaction =
  | { kind: "attack";  actor: Combatant; attack: Attack; target: Combatant; within5ft?: boolean }
  | { kind: "save";    target: Combatant; ability: Ability; dc: number; effect: string }
  | { kind: "check";   actor: Combatant; ability: Ability; dc: number; skill?: string };

interface Ruling {
  headline: string;                     // "1d20 + 4"  (the dice to roll)
  advState: AdvState;
  beat: { label: string; value: number } | null;  // "AC 15", 15
  advSources: AdvSource[];              // every adv/dis reason, for coaching
  onHit?: {                             // attack only
    damage: string;                     // "1d6 + 2 slashing"
    autoCritIfInRange?: boolean;
    modifiers: DamageModifier[];        // resistance/immunity/vuln flags
    proseRiders?: string[];             // riders we couldn't structure
  };
  needsGeometry?: boolean;              // true => show one-tap prompt
  assumedInRange?: boolean;             // true => "assuming within 5 ft" caveat
  coach: string[];                      // plain-language teaching lines
  warnings: string[];                   // e.g. "actor is Incapacitated — can't act"
}

interface AdvSource { dir: "adv" | "dis"; reason: string; }  // "target is Restrained"
interface DamageModifier { kind: "resistance"|"immunity"|"vulnerability"; type: string; instruction: string; }
```

---

## 2. Top-level algorithm (attack interaction)

```
adjudicateAttack(actor, attack, target, within5ft?):
  ruling = {}

  # --- 2a. Action-economy gate ------------------------------------------
  if actorCannotAct(actor):                       # Incapacitated / grants it
      ruling.warnings += "{actor} is {condition} — cannot take actions this turn."
      return ruling                               # no roll to make

  # --- 2b. Gather advantage/disadvantage sources ------------------------
  sources = []
  sources += advFromActorConditions(actor)        # e.g. Poisoned -> dis on its attacks
  sources += advFromTargetConditions(target, attack, within5ft)  # Restrained -> adv; Prone forks on range
  # (extensible: cover, hidden/unseen, spells — later phases)

  # --- 2c. Geometry: only ask if a source actually depends on it --------
  needsGeo = anyGeometryDependent(target.conditions, attack)
  if needsGeo and within5ft is undefined:
      within5ft = true                            # DEFAULT: assume in range
      ruling.assumedInRange = true
      ruling.needsGeometry = true                 # still show the one-tap prompt
      # recompute target sources under the assumption
      sources = rebuildTargetSources(sources, target, attack, within5ft=true)

  # --- 2d. Net the sources (THE cancel rule) ----------------------------
  ruling.advState = netAdvantage(sources)         # see §3
  ruling.advSources = sources

  # --- 2e. Compose the roll instruction ---------------------------------
  ruling.headline = rollLabel(attack.toHit, ruling.advState)  # "1d20 + 4", tagged adv/dis
  ruling.beat = { label: "AC " + target.ac, value: target.ac }

  # --- 2f. On-hit block --------------------------------------------------
  ruling.onHit = composeDamage(attack, target)    # dice + type + res/imm/vuln flags (§4)
  if targetHasAutoCritCondition(target):          # Paralyzed/Unconscious
      ruling.onHit.autoCritIfInRange = true
      ruling.needsGeometry = true                 # crit rider depends on ≤5 ft

  # --- 2g. Prose fallback for unstructured attacks ----------------------
  if attack.toHit is null or attack.dice is null:
      ruling.onHit.proseRiders = [attack.desc]    # show the rules text verbatim
      ruling.warnings += "This attack isn't fully structured — read the description."

  # --- 2h. Coach lines ---------------------------------------------------
  if actor.coaching or target.coaching:
      ruling.coach = buildCoachLines(actor, attack, target, sources, ruling)  # §5

  return ruling
```

---

## 3. The netting rule (advantage/disadvantage cancel)

The single most important correctness rule. 5e 2024: **any adv + any dis → normal;
never more than two dice.**

```
netAdvantage(sources):
  hasAdv = any(s.dir == "adv" for s in sources)
  hasDis = any(s.dir == "dis" for s in sources)
  if hasAdv and hasDis: return "normal"     # they cancel — this is the rule
  if hasAdv:            return "advantage"
  if hasDis:            return "disadvantage"
  return "normal"
```

The coach layer still enumerates every source even when they cancel — showing the
cancellation *is* the teaching moment (see §5).

### Composites and the geometry fork (corrected 2026-07-25)

**Unconscious** grants **Prone** (and Incapacitated). At range, an attacker gets
advantage from Unconscious AND disadvantage from Prone, which **cancel to a normal
roll** — there is no advantage-source precedence in 5e; the cancel rule handles it.
Verified against the 2024 Rules Glossary.

> History: an earlier build wrongly "fixed" this by suppressing the granted Prone's
> ranged disadvantage whenever another condition granted advantage, making the
> ranged-Unconscious case return advantage. That special-case rule was invented, not
> RAW. A later code review caught it; the correct behavior is the *simpler* one —
> each condition emits its source honestly and `netAdvantage` cancels. Lesson: don't
> invent precedence the rules don't have.

### Source builders (from conditions_2024.json)

```
advFromActorConditions(actor):
  for c in actor.conditions:
    if effects[c].attacks_by == "disadvantage": yield {dis, "{actor} is {c}"}
    if effects[c].attacks_by == "advantage":    yield {adv, "{actor} is {c}"}   # e.g. Invisible

advFromTargetConditions(target, attack, within5ft):
  for c in target.conditions:
    e = effects[c]
    if c is "prone":                                    # the forked case
        if attack.isMelee and within5ft: yield {adv, "target is Prone and you're within 5 ft"}
        else:                            yield {dis, "target is Prone and you're attacking at range"}
    elif e.attacks_against == "advantage":    yield {adv, "target is {c}"}       # Restrained, Stunned, ...
    elif e.attacks_against == "disadvantage": yield {dis, "target is {c}"}       # Invisible (target unseen)
```

---

## 4. Damage composition + resistance flagging

gimble states the modifier; the **human applies it** to the number they rolled
(it never saw the roll).

```
composeDamage(attack, target):
  dmg = "{attack.dice} + {attack.damageBonus} {attack.damageType}"   # "1d6 + 2 slashing"
  mods = []
  t = lower(attack.damageType)
  if t in target.damageImmunities:      mods += {immunity,     t, "{target} is IMMUNE to {t} — deals 0."}
  elif t in target.damageVulnerabilities: mods += {vulnerability, t, "{target} is VULNERABLE to {t} — double the rolled total."}
  elif t in target.damageResistances:   mods += {resistance,   t, "{target} RESISTS {t} — halve the rolled total (round down)."}
  return { damage: dmg, modifiers: mods }
```

Auto-crit rider (Paralyzed/Unconscious, melee ≤5 ft): gimble does **not** double
dice itself — it instructs: *"Automatic critical — roll the damage dice twice,
then add the bonus once."* Human rolls.

---

## 5. Coach lines (teaching layer)

Only when actor or target has `coaching=true`. Plain language, no jargon.
Derived from the same sources + the condition `teach` strings.

```
buildCoachLines(actor, attack, target, sources, ruling):
  lines = []

  # a) net outcome in plain words
  if ruling.advState == "normal" and both adv & dis present:
      advs = [s.reason for s in sources if s.dir=="adv"]
      diss = [s.reason for s in sources if s.dir=="dis"]
      lines += "You have advantage ({advs}) AND disadvantage ({diss}) — they cancel, so roll one d20."
  elif ruling.advState == "advantage":
      lines += "You have advantage ({reasons}) — roll two d20s, keep the higher."
  elif ruling.advState == "disadvantage":
      lines += "Disadvantage ({reasons}) — roll two d20s, keep the lower."

  # b) class/ability opportunities (position-independent) — data-driven, extensible
  # CAUTION: coach lines are trusted as rules guidance (esp. for kids). Never state
  # a conditional ability as definitively available. Sneak Attack needs advantage
  # OR an ally adjacent to the target (with the usual restrictions) — gimble can
  # confirm advantage but NOT ally adjacency (that's geometry it doesn't track).
  if actorHasSneakAttack(actor):
      if ruling.advState == "advantage":
          lines += "Sneak Attack may apply — you have advantage. Add your Sneak Attack dice on a hit (once per turn)."
      else:
          lines += "Sneak Attack may apply IF an ally is next to your target — confirm at the table, then add your dice on a hit."
  if actorHasUnusedBonusAction(actor):
      lines += "Bonus action still free."

  # c) damage teaching
  for m in ruling.onHit.modifiers:
      lines += teachify(m.instruction)          # e.g. "This monster resists fire, so it only takes half."

  # d) geometry nudge
  if ruling.needsGeometry:
      lines += "One thing to confirm: are you within 5 ft? Tap the answer on the ruling card."

  return lines
```

> Opportunity hints (Sneak Attack, bonus actions, shove/grapple options) are the
> teaching heart. They key off a small **known-abilities table** attached to
> PCs at roster time; deep class automation is deferred.
>
> **Trust rule (from design review):** the coach layer is read as rules guidance,
> especially by new/young players. NEVER state a conditional ability as
> definitively available. When gimble can only verify part of a requirement (it
> knows advantage but not ally-adjacency, which is untracked geometry), phrase as
> "may apply — confirm X at the table," not "is available." An overconfident wrong
> hint is worse than no hint.

---

## 6. Saves & checks (POST-MVP — generic manual prompt)

> Not in the MVP vertical slice (attacks only). Arrives post-playtest as a generic
> save/check prompt where the DM enters the DC — not a spell-database integration.
> Sketch retained below for continuity.

```
adjudicateSave(target, ability, dc, effect):
  mod = target.saves[ability]
  state = netAdvantage(saveSources(target, ability))   # e.g. Restrained -> dis on DEX
  autoFail = ability in autoFailSaves(target.conditions) # Para/Petri/Stun/Uncon -> STR&DEX
  if autoFail: return { headline: "Automatic FAILURE ({ability} save)", ... }
  return { headline: "1d20 {+mod}", advState: state, beat: {label:"DC "+dc, value:dc}, ... }

adjudicateCheck(actor, ability, dc, skill?):
  mod = actor.skills[skill] ?? actor.saves-style abilityMod(ability)
  state = netAdvantage(checkSources(actor))            # Poisoned/Frightened -> dis on checks
  return { headline: "1d20 {+mod}", advState: state, beat: {label:"DC "+dc, value:dc} }
```

---

## 7. Worked examples

### A. Sela (Rogue) attacks a Restrained Goblin with her Shortsword, in melee
- Actor conditions: none. Target: Restrained (→ adv vs it).
- Sources: `[{adv, "target is Restrained"}]` → net = **advantage**.
- Geometry: Restrained isn't range-forked, so no prompt needed for adv itself.
- Ruling: **`1d20 + 7` (advantage), beat AC 13. On hit: 1d6 + 4 piercing.**
- Coach: "You have advantage (target is Restrained) — roll two d20s, keep the
  higher." + "Sneak Attack may apply (you have advantage) — add your dice on a hit."

### B. Same, but Sela is also Poisoned
- Sources: `[{adv, Restrained}, {dis, "you are Poisoned"}]` → net = **normal**.
- Ruling: **`1d20 + 7` (roll one), beat AC 13.**
- Coach: "You have advantage (target Restrained) AND disadvantage (you're
  Poisoned) — they cancel, so roll one d20." + Sneak Attack now **NOT** flagged
  (needs advantage, which cancelled). ← teaching payoff.

### C. Archer shoots a Prone Bugbear from 40 ft
- Prone + ranged → `{dis, "target is Prone and you're attacking at range"}`.
- needsGeometry = true; within5ft answered "No" (ranged).
- Ruling: **`1d20 + X` (disadvantage), beat AC.** Prompt shows [In range][Not adjacent].

### D. Rogue attacks an Unconscious enemy in melee
- Unconscious → adv vs it + auto-crit-if-≤5ft; also Incapacitated+Prone (target).
- within5ft assumed true (caveat shown).
- Ruling: **`1d20 + 7` (advantage), beat AC.** On hit: **"Automatic critical —
  roll damage dice twice."** Geometry prompt present to confirm the ≤5 ft.

### E. Goblin Boss Scimitar (structured, but has a prose rider)
- Structured: +4, 1d6+2 slashing. Prose rider: "+2 (1d4) slashing if the attack
  had Advantage" — NOT in structured fields.
- Ruling composes the base normally; `proseRiders` surfaces the extra-damage line
  verbatim so the DM applies it when advantage was in play. ← honest handling of
  the ~data gap.

---

## 8. Known limits (v1, by design)

- **Prose riders** (conditional extra damage, on-hit effects like "target is
  Grappled, escape DC 14") are surfaced as text, not auto-applied. ~structured
  attacks cover the to-hit/base-damage math; riders stay human-adjudicated.
- **~10% of creatures** (trivial fauna, a few casters) have no structured attack
  → full prose fallback (§2g).
- **Multiattack contract (per review):** a monster's "Multiattack" is prose, not a
  single structured attack. The UI must present it as an **actionable sequence** of
  its named sub-attacks (each adjudicated individually), never as one
  tap-to-resolve attack that would silently under-count the monster's output. Where
  the sub-attacks are structured, chain them; where only prose, show the prose as a
  checklist. This is a UI-contract note for Phase 2.
- **Spells** as attacks/saves: DCs entered by the DM in v1; no spell database
  wiring yet.
- **Cover, flanking-variant, hidden/unseen** adv sources: hooks exist in the
  source-builder list; deferred past v1.
- gimble applies HP and condition changes only **after** the human reports the
  rolled result.
