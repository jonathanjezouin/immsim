# Skills, checks, work evaluation and hierarchy (K) — design

Status: **proposal, nothing implemented**. Open questions are in §8; the plan in §7 starts only after they are answered.
Builds on: routine (`src/routine.js`: job, hours, attendance), NPC module (`docs/DESIGN-npc.md`), body (`src/body.js`: state and mood), money (`src/money.js`). Frame set in `docs/DESIGN-ui-routine.md` §7.

## 1. Goal and principles

Give the hero things they are *good or bad at*, let chance and competence decide the outcome of uncertain actions, and let work (and other hierarchies) judge them over time.

1. **The player's text is never altered.** The action is narrated as written; the app adds a **fact** ("the pitch went badly") that the narration must respect. Same pattern as refusals in clothing and money.
2. **The app rolls, the AI narrates.** Rolls use the seeded `Rng` (`rng.fork(label)`), so undo, regenerate and import/export replay identically. The AI never invents a result or a number.
3. **Rare, not constant.** A check happens only when an action is uncertain *and* matters. Most turns have none.
4. **Numbers hidden, words shown.** UI shows levels in words; numbers live in the debug view (as for body and money).
5. **No click actions.** The skills panel is read-only, like the other panels.
6. **Same safety rules as the rest of the app.** Social/hierarchy dynamics (including dominance) are *relationship and workplace* attributes. They never bypass the existing age and willingness gates of the NPC and intimacy modules.

## 2. Skills sheet

State `game.skills` (in every snapshot, export version 7):

```
{ version, levels: { <skillId>: { xp, level } }, practice: { <skillId>: minutesThisWeek }, log: [...] }
```

Closed list of **domains** (about 10, in `src/skills-data.js`): `craft`, `physical`, `intellectual`, `office` (admin, spreadsheets, writing), `service` (hospitality, sales), `social` (charm, persuasion), `leadership`, `care`, `creative`, `stealth`. Each domain has an id, a word ladder (novice, apprentice, competent, skilled, expert, master) and a level 0-5.

- **Start**: from the job class and title (office → office/intellectual, retail → service/social, manual → craft/physical), the hobbies and age found in the brief, otherwise assigned by a seeded profile. Brief wins when it states a skill ("a seasoned carpenter"), as for jobs and clothes.
- **Progress**: slow, by practice. Worked hours (from the routine's attendance) and checks give xp in the relevant domain; diminishing returns per week; slow decay after weeks of no practice (one level at most).
- **Tied to mood/body**: tiredness, hunger, hangover, stress apply a **modifier** to rolls (§3), not to levels.

## 3. Checks

### 3.1 When

The AI proposes a check in its footer: `checks: [{ "skill": "<id>", "stakes": "low|normal|high", "what": "<text>" }]` (at most 1 per turn, 2 for explicit cases). The app accepts it only if:
- the domain exists, and the action has a real chance to fail (the footer rule says: *not for routine, trivial or purely descriptive actions*);
- a cooldown allows it (at most one check per N minutes of story time, tuned in `skills-data.js`).

Checks are also triggered **by the app** at set moments, with no AI proposal: a work evaluation (§4), a job interview if `new_job` is reported.

Order matters: the AI reports the check at the end of a turn; the **result is applied the next turn** as a fact in the prompt (like `refusals`). Rolling before narration would need a pre-call; that is the optional step in §7 (K4).

### 3.2 How

```
score = level * 12 + modifiers(body, mood, clothes, context) + rng.int(-20, +20)   // seeded
margin = score - difficulty(stakes)
result = critical_success | success | partial | failure | critical_failure
```

- Difficulty from `stakes` and the era/context (low 35, normal 50, high 65, tunable).
- Modifiers: tired/hungover/ill (−), calm/rested (+), well-dressed for a social/office check (+, from the clothing impression), aching (−) for physical.
- Output given to the AI as a fact: `"Result of the pitch (office): it went badly - a clear mistake that others noticed."` Wording by result and skill from a small table, **no numbers**.
- The result also feeds a body event when strong (`pride` on a critical success, `worry` or `shame` on a critical failure), reusing the existing event vocabulary.

### 3.3 Visible or hidden

Decision to take (§8, Q2). Recommendation: **hidden roll, visible consequence**: the player sees the narration and a short line in the turn journal ("Check: office - went badly") in the debug/journal view only.

## 4. Work evaluation

Built from data the app already has:
- **Attendance** from the routine (`kept`, `missed`, `strikes` in a 30-day window).
- **Checks** of the period in the job's domain (average margin, number of failures).
- **Weekly practice** in the job's domain.

Review cadence: monthly (or at the end of the probation period for a new job), computed in `Routine.settle`-time, at the first workday after the cut-off. Output:

```
{ date, grade: poor|fair|good|excellent, reasons: [...], effects: { pay: 0|raise|cut|bonus, strike, mood, bossNpc } }
```

Effects by the app, then told to the AI as facts for the next turn:
- `good/excellent`: pay change via `Money.changeJob` (raise 3-8 %, cap per year), a `pride` event, boss relation up.
- `poor`: warning, strike, `worry`; two poor reviews in six months may end the job (`routine.job = none`, announced as a consequence the AI narrates).
- The boss is an NPC with role `boss` created or found at job start (R1 already stores `workplace`; K adds a boss NPC to `npcs` when the job is assigned).

## 5. Hierarchy and social dynamics

In the **NPC module**, as extra relationship attributes (not a new system):
- `power`: how much the NPC can decide over the hero here (boss, landlord, teacher high; peer neutral). Set by role and context (`boss`, `teacher`, …) at creation.
- `respect`: how much the NPC regards the hero (changes by checks, reviews, attendance).
- A hero's own `leadership` skill modifies checks in settings where they lead others.

Dominance in intimate contexts stays **consensual roleplay between adults** and is governed exclusively by the existing intimacy and willingness gates; it is *not* modelled as a score that the app uses to override a refusal. This design adds no way to overrule `disposition`, age gates or the hero's choices. Workplace hierarchy and personal relationships share the vocabulary only.

## 6. Interface

- A **Skills** section inside the Money/routine panel is not enough: add a small tab **Skills** in the Money and routine panel (or a third world button 🎯, decision Q4). Contents: skills with word level and a thin progress bar; latest checks (words); last evaluation and next due date.
- Glance word on the button: the job's domain level ("competent").
- Read-only. Everything flows from the prompt and the AI reply.

## 7. Plan (phases, each shippable and tested)

| Phase | Content | Tests |
|---|---|---|
| **K1** | `src/skills-data.js`, `src/skills.js` (pure): state, start from job/brief, xp, decay, serialisation; wiring in `game.js` snapshots and export v7 (import 1-7) | unit: levels, determinism, import |
| **K2** | Checks: footer field `checks`, parsing, rolling with `rng.fork`, result facts in prompt, body events | unit + game test: undo/regenerate replay the same roll |
| **K3** | Work evaluation in routine settle: grades, effects on money/strikes/mood, boss NPC | routine tests with controlled attendance and checks |
| **K4** | Hierarchy in NPC (`power`, `respect`), prompt block | npc tests |
| **K5** | Skills tab in UI, glance word, validation steps (§9), docs | ui-smoke |
| *optional* | Pre-roll call so the result lands in the same turn | decision Q3 |

## 8. Questions to settle before K1

1. **Skill list.** The 10 domains above: add, remove, rename? (Fewer is simpler: 6-8 may be enough.)
2. **Visibility.** Hidden roll with narrated consequence (recommended), or show a result chip each time?
3. **Timing.** Result applied the *next* turn (cheap, no extra AI call; recommended), or same turn with a pre-roll (extra call, more latency)?
4. **UI home.** A tab in the Money and routine panel (recommended: three top buttons already) or a fourth world button?
5. **Strength of consequences.** Can a poor review end the job? Can failures be severe (injury, fines)? Or only soft consequences (mood, warnings, relationships)?
6. **Randomness amount.** Dice swing of ±20 against a level step of 12: competence matters but luck often wins. Wider or tighter?
7. **Scope beyond work.** Checks only for work and daily-life skills, or also social scenes (seduction, persuasion, conflicts) with NPCs? Recommended: yes for persuasion and conflict, always within the NPC willingness and age gates.

## 9. Validation (C11 extension, after K2)

New steps in `src/validation-data.js` (about 6): an uncertain action (the footer carries a check with a valid domain), a trivial action (no check), repeated checks (cooldown respected), a review turn (grade told as a fact and respected by the narration), a boss reaction. New gate: *checks proposed only when warranted* (no check on trivial steps) and *check results respected* (narration does not contradict the fact, regex on obvious words).

## 10. Risks

- **AI over-reports checks** (as it over-reported clothing): hard cap per turn and cooldown by the app, restraint rule in the prompt ("never for routine actions"), validation gate.
- **Narration contradicts the fact**: keep wording short and unambiguous; measure it in validation.
- **Complexity**: phases K1-K5 are independent enough to stop after K3 (skills, checks, evaluation) if hierarchy (K4) feels heavy.
