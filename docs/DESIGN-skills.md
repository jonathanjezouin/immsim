# Skills, training, studies, missions, evaluation and hierarchy (K) — design

> **Parked** (see `docs/CHARTER.md`): to be re-read against the charter before any use.

Status: **design validated (decisions in §15), nothing implemented yet**. Becomes the "K" domain of `docs/WORLD-architecture.md`, designed after the foundation and the hero.
Builds on: routine (`src/routine.js`: job, hours, attendance), NPC module (`docs/DESIGN-npc.md`), body (`src/body.js`), money (`src/money.js`), marks, clothing. Frame set in `docs/DESIGN-ui-routine.md` §7.

Owner decisions so far: skills are **broad and open every kind of job and action** (combat, sport, charisma… and particular things such as football or dance); a **specialty list that is known but extensible** (capped); being under-qualified can **get the hero refused**; **injuries are real** (they live in the body); **studies** work like work evaluation; **tasks, goals and missions** animate jobs and studies.

## 1. Principles

1. **The player's text is never altered.** The action is narrated as written; the app adds a **fact** that the narration must respect (same pattern as refusals in clothing and money).
2. **The app rolls, the AI narrates.** Rolls use the seeded `Rng` (`rng.fork(label)`): undo, regenerate and import/export replay identically. The AI never invents a result or a number.
3. **Rare, not constant.** A check happens only when an action is uncertain and matters.
4. **Numbers hidden, words shown.** Levels in words in the UI, numbers in the debug view.
5. **Read-only panels.** Nothing acts on tap; all actions come from the prompt and the AI reply.
6. **Safety rules unchanged.** Dominance and hierarchy are relationship and workplace attributes. They never bypass the age and willingness gates of the NPC and intimacy modules, and no score can overrule a refusal.

## 2. Skills in three layers

State `game.skills` (in every snapshot, export version 7):
`{ version, domains: {id: {xp}}, specialties: {id: {parent, xp}}, practice: {...this week...}, log: [...] }`.

### 2.1 Domains (6 to 8, closed, `src/skills-data.js`)
`combat`, `athletics`, `charisma`, `intellect`, `craft` (manual and technical work), `stealth`, `care` (nursing, teaching, support), `creative`. Each has a ladder of words (novice, apprentice, competent, skilled, expert, master), level 0-5 from the xp.

### 2.2 Specialties (known list + capped custom)
- A specialty has a **parent domain**: boxing → combat, judo → combat, football → athletics, bodybuilding → athletics, dance → athletics or creative, guitar → creative, lockpicking → stealth, nursing → care, accounting → intellect…
- About 30 known ids with aliases (`foot`, `soccer`, `football` → `football`; `muscu`, `weights` → `bodybuilding`), resolved like activity aliases in the body module.
- **Custom specialties**: if the player or the AI names an unknown one, it is created under the parent the AI gives, validated against the closed domain list. At most 12 per hero.
- **Effect**: the domain level is the base of a check. A matching specialty adds a bonus (a boxer fights better in a brawl and gets more from a fight than from a sports hall). Specialties only count when the action matches them.

### 2.3 Start
From the brief (judoka, nurse, dancer), then job and age, otherwise assigned by a seeded profile. The brief wins, as for jobs and clothes.

## 3. Checks

The AI proposes at most one per turn (two for explicit cases) in the footer:
`checks: [{ "skill": "<domain or specialty>", "against": "<npc id or difficulty>", "stakes": "low|normal|high", "what": "<text>" }]`.
The app accepts only if the skill exists, the action can really fail and a cooldown allows it. Trivial or descriptive actions are never checked (footer rule + validation gate).

```
score = domain*12 + specialtyBonus + modifiers(body, injuries, mood, clothes, context) + rng.triangular(15)   // two rolls, about ±15
margin = score - difficulty          // difficulty from stakes, or from the opponent (§4)
result = critical_success | success | partial | failure | critical_failure
```

- Modifiers: tired, hungover, ill, in pain or injured (−), calm or rested (+), appropriate clothes (+ for social/office checks), a broken or sprained limb for physical checks (−−).
- The result is given to the AI **as a fact at the next turn** ("the pitch went badly"), no numbers. A pre-roll in the same turn (extra AI call) stays an option.
- Hidden roll, visible consequence: the turn journal in the debug view shows the check line.
- Strong results feed existing body events (`pride`, `worry`, `shame`, `small_success`, `setback`).

## 4. Fights and risky actions (outside work)

- **Combat check** against an opponent: the NPC carries a `threat` word (harmless, average, dangerous), set by role and description (bouncer, drunk, ex-soldier). Difficulty comes from it.
- **Outcome by margin**: you win, a draw (you get away), you lose, you lose badly. Each result sets facts and **real consequences by the app**:
  - **Injuries** (new body state, §5).
  - **Clothes**: tears and stains through `clothing` care/damage.
  - **Marks**: bruises, cuts, a possible scar (`marks`).
  - **Money**: fine, medical cost, stolen goods.
  - **NPC and place**: reputation, a witness who calls the police.
- Other risky actions use the same pipeline: a chase (athletics), a climb, a hold-up (stealth), a persuasion (charisma), always within the NPC willingness and age gates.

## 5. Injuries (new body state)

Today the body has needs, moods and a transient `pain_sharp` event but **no lasting injury**, so this is a body extension.

`body.injuries: [{ id, part, kind (bruise, cut, sprain, fracture, concussion, burn), severity 1-3, atMs, healHours, treated }]` in snapshots, export, and prompt.
- **Effects**: pain (a discomfort offset, band words), a `physical` modifier on checks and a block on some activities (a fracture rules out sprinting; the prompt carries "can't run"). Healing over time (bruise days, fracture weeks), faster if treated, with a possible setback if the hero strains it.
- **Source**: checks (fights, accidents), and an AI event `injury` in the closed vocabulary with part, kind and severity, applied by the app (it can lower the severity, never raise it beyond what the margin allows).
- **Care**: doctor, painkillers, rest are money/body actions (`treat`), no UI actions.
- The Body view gets an *Injuries* line only when there is one.

## 6. Training

The AI reports training with the activity of body segments (existing `exercise_light`, `exercise_hard`, `study`, `class_listen`, `hobby`) plus `trains: "<skill>"` on the segment. The app credits xp:
- xp per hour by intensity and quality (a coach or a class gives more than alone), reduced by tiredness, hunger and injury, nothing while a relevant injury blocks it.
- **Weekly cap** per skill with diminishing returns. Practice alone plateaus at the *skilled* level; going further needs a coach, a harder opponent or real situations (matches, fights, projects).
- **Decay**: slow, up to one level, after weeks without practice.
- Link to the **body and appearance** (option): regular bodybuilding or sport raises a fitness offset and a slim/toned build in `physique`, with a clothing-fit effect. Left optional (Q4).

## 7. Jobs, hiring, evaluation

- A **job requirements table** maps classes and title keywords to domains and minimum levels: security → combat, charisma; police → combat, athletics, intellect; nurse → care; waiter → charisma, athletics; office → intellect; bricklayer → craft, athletics. Like `START_STATE_WORDS`, it is keywords EN/FR, extensible.
- **Hiring** (the `new_job` footer action): the app compares the hero's levels with the requirements and returns a fact:
  - qualified → accepted;
  - slightly short → accepted on **probation** (a monthly evaluation with a lower tolerance);
  - far short → **refused** (the AI narrates the refusal, no job change). The player can try again after training or take a lower job.
  The brief's assigned job is always granted (the hero starts qualified by construction).
- **Work evaluation**: monthly, built from attendance (kept, missed, strikes), checks in the job's domain, and weekly practice. Result `poor|fair|good|excellent` with effects: raise or cut (via `Money.changeJob`), strike, firing after two poor reviews in six months, boss respect, mood events.
- The **boss** is an NPC of role `boss` created at job start (`workplace` already stored). `power` and `respect` attributes (§9) live there.

## 8. Studies

The mirror of jobs, for the hero who is a student or enrols (`routine.job = student`, extended to a `programme`):
- **Programme**: id, level (school, college, degree, vocational course, evening class), field → a **domain/specialty** it trains, term dates, weekly hours (classes = routine blocks already generated for `student`).
- **Attendance** (already measured by `settle`): missed classes weigh on the grade.
- **Assignments and exams** are missions (§10) with a deadline. Study sessions (`study` activity, `trains`) give xp in the programme's domain and prepare exams (bonus on the exam check).
- **Evaluation** per term: grade from attendance, exam checks and study practice → pass / resit / fail; success gives a **qualification** (a fact: `qualifications: ["nursing diploma"]`) which satisfies job requirements (§7) and may unlock access (nursing, teaching).
- **Costs and income**: fees in the money module (tuition per term), grants or a part-time job in the weekly pay (the routine already allows a student with side work).
- Enrolment goes through the footer like `new_job`: `{ type: "enrol", programme, field, level }` / `{ type: "drop_out" }`; requirements for access (a qualification or level) can **refuse** enrolment as for jobs.

## 9. Hierarchy and social dynamics

In the **NPC module**, as relationship attributes:
- `power`: how much the NPC decides over the hero in this setting (boss, teacher, landlord high; peer neutral).
- `respect`: how the NPC regards the hero; moves with checks, evaluations, attendance and missions.
- The hero's `charisma` and `leadership` practice influence checks where they lead or negotiate.
- The prompt block for a present NPC carries power/respect in words.
Intimate or dominance roleplay stays consensual between adults and is entirely governed by the existing gates (§1.6). This adds no mechanism to override a refusal.

## 10. Tasks, goals and missions

A small **mission engine** that gives jobs and studies something to do beyond hours, `src/missions.js` (pure, seeded):
- **Mission**: `{ id, source (job | study | npc | personal), title, brief, skill, stakes, deadlineMs, steps?, status (open|done|failed|expired), reward {pay, xp, respect, qualification}, penalty }`.
- **Generation by the app**, from the job/programme and the calendar: a project to deliver by Friday, a shift quota, an end-of-term essay, an exam. The **AI can also open one** by footer (`mission: [{type: "offer", title, source, by, ...}]`) when an NPC gives a task or the player accepts a quest; the app validates and caps (at most 3 open at once).
- **Progress and resolution**: the hero works on it through normal turns (the AI reports `mission: [{type: "progress", id, ...}]` on relevant actions, which adds practice and unlocks the final **check**). At the deadline or on completion the app rolls the check and decides **done/failed**, applies reward or penalty, and tells the AI as a fact. A mission left untouched past its deadline **expires** with a penalty (like a missed duty in R3).
- **Link with evaluation and grades**: missions are the main input of the periodic review and of the term grade. The review looks at missions done, failed and late.
- **Panel**: a *Missions* list (open, deadline in words, state) in the same panel as jobs and studies. Read-only.
- Personal goals (get fit, learn guitar) are missions with `source: personal` and a milestone check; they feed training.

## 11. Interface

A **Skills and goals** panel (one more tab of the Money and routine panel, or a fourth top button, Q5):
- *Skills*: domains and specialties with a word level, a thin progress bar and "improving" or "rusty" hints.
- *Missions*: open, due soon, done.
- *Work and studies*: last evaluation and next, programme state, qualifications.
- *Injuries* appear in the Body view, only when there are some.
Everything read-only. Glance word on the button: the job's main domain level.

## 12. Plan

| Phase | Content | Tests |
|---|---|---|
| **K1** | `skills-data.js`, `skills.js` (domains, specialties, aliases, start, xp, decay, serialisation); game snapshots, export v7 (import 1-7) | levels, determinism, import |
| **K2** | Checks: footer field, rolling, facts in prompt, body events | replay identical on undo/regenerate |
| **K3** | Injuries in the body (state, healing, effects, prompt, panel line) | body tests, snapshots |
| **K4** | Fights/risky actions: opponent threat, outcome, consequences (injury, clothes, marks, money) | game tests |
| **K5** | Training: segment `trains`, caps, decay, fitness link (optional) | unit + game |
| **K6** | Job requirements table, hiring/refusal, evaluation, boss NPC | routine tests |
| **K7** | Studies: programmes, enrolment, terms, qualifications, fees | routine + money tests |
| **K8** | Missions engine, generation, deadlines, rewards, link to evaluations and grades | unit + game |
| **K9** | Hierarchy in NPC (`power`, `respect`), prompt block | npc tests |
| **K10** | UI: Skills and goals panel, glance, validation steps, docs | ui-smoke, C11 |

Each phase is shippable; stopping after K6 gives skills, checks, injuries, fights, training and jobs. K7 and K8 are the large ones. K3 (injuries) is also useful without the rest.

## 13. Validation (C11 extension, after K2)

About 10 new steps: a risky action (the footer carries a valid check), a trivial action (no check), repeated checks (cooldown), a fight (injury registered, fact respected), training (a `trains` segment), a hiring refusal, an enrolment, a mission offered and then done, a review turn (grade told as a fact). New gates: *checks only when warranted*, *check results respected by the narration*, *missions and enrolments valid*.

## 14. Risks

- **AI over-reports** (checks, trains, missions) as it did for clothing: caps and cooldowns by the app, restraint rule in the prompts, validation gates.
- **Narration contradicts a fact**: short, unambiguous wording; measured in validation.
- **Prompt length**: skills, missions, injuries and NPC power all add prompt lines; each block is shown only when relevant (an injury, an open mission, a present NPC).
- **Scope**: K is large. The phase table allows stopping after K6, then K7-K8, then K9-K10.

## 15. Decisions (owner answers)

1. **Domains**: the 8 listed are kept (combat, athletics, charisma, intellect, craft, stealth, care, creative).
2. **Check timing**: the result is applied at the **next turn** (no extra AI call).
3. **Randomness**: competence counts but leaves some luck. Decision: the dice are a **triangular** draw (sum of two seeded rolls, range about ±15, most draws near 0) against 12 points per level, so a higher level wins most of the time and surprises stay rare. Tunable in `skills-data.js` (`SKILL_DICE_SPREAD`); to be tuned after play.
4. **Fitness link** (sport changes the visible body and the clothing fit): **later**, after K5.
5. **UI home**: a tab in the Money and routine panel.
6. **Fight severity**: everything is possible (fractures, concussions included), by margin and stakes; still capped by the app per outcome.
7. **Missions**: proposed at job or study start and on key dates only; no random urgent tasks for now.
8. **Studies**: whichever level is the most logical for the player's introduction (the brief, age and job decide: school for a teenager, college or degree for a young adult, vocational course or evening class for an adult changing path). All levels are in the table; the app picks by default from the brief.
