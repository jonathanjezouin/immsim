# Interface, routine and calm start — design and plan

Status: **[PROPOSED]**, partly validated. **Done: U1, S1, U2a, U2b, N1, R1, R2, R3** (U2a also lists only what is within reach in the Wardrobe tab; the tap-for-details card is U2b). In S1 the app does not clamp `startDateTime`: the prompt asks the AI to open at waking up when the brief gives no time of day, and the wrap-around fix makes any early start coherent. Written after reading the current `main` (menu in `app.html`, `renderClothes` / `renderMoney` in `src/ui.js`, `src/clothing-view.js`, `src/money.js`, `Body.init`).

Four topics, in dependency order:

1. **U1 — Navigation**: Clothes and Money reachable from the main page.
2. **U2 — Clothes panel** readable (outfit first, short names, tap for details, stored items only where they are).
3. **R — Routine** (job, schedule, fixed costs) and the **Money panel** that explains itself.
4. **S — Calm start** and an **option to always show the needs**.

## 0. What is wrong today (findings)

- Clothes and Money are in the `⋯` menu (`menu` in `app.html`). Only the Bible has a button.
- The Clothes panel is one long scroll: Weather, Wearing, exposure, comfort, appearance, shop, marks, parcels, people, intimacy tone, then **every container with every garment**, even the ones that are at another place ("not here", greyed). People and intimacy are in the *clothes* panel for historical reasons.
- Garment labels are the full generated labels with notes in brackets ("creased, smelly").
- Money shows *Regular* flows (pay, rent, bills, living) and *Latest* entries, but nothing says **where they come from**. The model has `profile.job` (office / manual / retail / student / none) and `means`, and the money module pays on a day of the month — but the hero has **no schedule**. No place of work, no hours, so "income" looks arbitrary. This is a real modelling gap, not only a UI one.
- Needs chips only appear once they leave the neutral band (`BodyView.chips`: "one per tracker that is not in a neutral band").
- **Start incoherence, root cause found** in `Body.init` (`src/body.js`): `awake = (h - wake + 24) % 24` with `wake = 7 + chronotypeShift` (shift up to ±2 h). If the story starts at 08:00 and the hero's wake hour is 09:00, `awake` wraps to 23 h, is clamped to 16 h, and the hero starts at ~70 % tiredness at breakfast. Hunger has the same shape (`sinceMeal` is clamped to 6 h, so anything before the first meal looks "starving"). On top of that, **the AI chooses `startDateTime`** from the player's brief, so the hour can be anything (23:40, 05:10…), and the trackers are then drawn for that hour with ±3 jitter. They are consistent with the hour, but not with the *scene*.

## 1. U1 — Navigation: one-tap access from the main page

**Decision (owner, see §6.1): the buttons are at the top, separated from the options menu.** The bottom dock sketched below was the first proposal and is dropped; the content of this section (glance labels, shared panel CSS, trimmed menu) still applies, with the buttons in the top row.

```
[ story … ]
┌──────────────────────────────────────────┐
│ 👔 Clothes   💰 Money   📖 Bible   ⋯      │  ← dock, 44 px, always visible
├──────────────────────────────────────────┤
│ [ input………………………………… ] [➤]              │
└──────────────────────────────────────────┘
```

- Why the bottom: the thumb zone on mobile (mobile-first is decided), the top bar is already full (clock, place, trackers, shortcuts).
- The Bible button moves from the top to the dock too (the top bar keeps the clock and `⋯`). The menu keeps: export, import, new game, debug, validation.
- The dock shows a **live glance** on each button (no number for the clothes): `👔 Smart casual` (the appearance label of the current outfit) and `💰 getting by`. Tapping opens the panel. This also answers "why money": the word is visible all the time.
- Panels stay full-screen sheets (existing pattern, `z-index 25`), with one shared CSS block instead of the three copies (`#clothesPanel`, `#moneyPanel`, `#validationPanel` repeat the same rules). Small refactor included.
- Alternative considered: a tab bar swapping the story for panels — rejected, it hides the story and breaks the "story in the middle" layout decision.

## 2. U2 — Clothes panel

### 2.1 Structure: three tabs instead of one long list

Inside the sheet, a segmented control: **Worn · Wardrobe · Body**.

- **Worn** (default): a *paper doll* list by body region, outermost layer first inside each region:

  ```
  Head     —
  Torso    Navy wool coat · White shirt · Vest
  Legs     Grey trousers
  Feet     Black socks · Leather boots
  Extras   Silver ring · Watch
  ```
  Under it, **one line of state** ("Warm enough · boots slightly tight · looks: neat, business-like"), taken from the existing comfort and appearance facts, shortened. Exposure lines move into a collapsed "What shows" row.
- **Wardrobe**: only the **containers within reach** (`ClothingWear.reachable`), as folded groups (Wardrobe, Laundry basket, Bag…) with a count. Containers that are elsewhere are **not listed at all**; a single dim line "Other places: 14 items (at home)" is shown, tap to expand if the player wants to check. This is the owner's rule: "outside their place of storage, the items are not displayed".
- **Body**: marks (tattoos, piercings…), parcels on the way, intimacy tone (adults). People move out of this panel (see 2.4).

### 2.2 Short names

Add a pure function `Clothing.shortName(item)` (no change of the stored data, no AI impact): colour + type, plus the fabric only when it is the point (leather, wool, silk, denim). Examples: "navy wool coat", "white shirt", "black boots". The long label stays for the AI prompt and the debug view. Duplicates get a discriminator ("white shirt" / "white shirt (2)", or by condition). Test: short names unique within one container for generated wardrobes.

### 2.3 Tap for details

Each garment is a row with a **state dot** (green clean, amber creased/dirty, red damaged/wet) and, on tap, an inline detail card (same pattern as `trackerDetail`):

- full label, fabric, size and fit ("a bit tight"), condition phrases (clean / creased / smelly / worn out / defects), break-in, where it is, what it covers, usual registers ("work, smart"), a price band for resale.
- **No buttons** (owner decision): the card is read-only. Every action goes through the prompt and the AI, the single path for state changes.
- Source of the data: the existing `ClothingView.conditionWords`, `Clothing.label`, `ClothingWear` rules; one new view function `itemCard(w, id, ctx)`.

### 2.4 People and intimacy tone leave the Clothes panel

They are not clothes. People get their own sheet **later** (it belongs to the NPC work); until then they stay available under **Body** so nothing is lost.

## 3. R — Routine: job, schedule, fixed costs

The gap: *money* knows a job class; *time* knows nothing about work. Proposed: a small **Routine module** that gives the hero a coherent week, shared by money, body and clothes.

### 3.1 Model (`src/routine.js`, `src/routine-data.js`, pure, seeded)

```
routine = {
  job:      { id, title, place (name), kind, pay: { every, amount }, hours: [{ days:[1..5], from:"09:00", to:"17:30" }], commuteMin, dressCode: register },
  home:     { place name, tenure: rent | owned | family | shared },
  fixed:    [{ id, label, amount, every, day }]     // rent, bills, transport pass, phone…
  habits:   [{ id, label, days, at, minutes }]      // wake, meals, bed, gym, study…
  leave:    [{ fromMs, toMs, reason }]             // holiday, sick day — rare, set by events
}
```

- **Generated from the setup** like the wardrobe: `job`, `means`, `era` and `seed` already exist; the first footer gets two optional fields (`jobTitle`, `workplace`) and the app fills the rest from tables per job class (office 9–17:30 Mon–Fri; retail rota with a late and a weekend; manual 7:00–15:30; student: classes Mon–Thu + study; none: no hours, appointments/job-search habit, or the allowance day). Retired / unemployed / freelance are variants of the same table.
- **Money stays the single source of amounts**: the Routine *describes* flows that `Money` already books (pay day, rent day, bills). Money reads its pay cadence from `routine.job.pay` — so what the panel says and what the clock does can no longer diverge. Existing saves without a routine get one derived from `profile.job` and `money` (migration, export version bump, old exports still import).
- **Schedule as a time query**, pure: `Routine.at(routine, clockMs) → { state: "work"|"commute"|"free"|"sleep"|"off", next: {label, inMin}, expected: {place, register} }` and `Routine.week(routine)`.

### 3.2 How it is used (the part that makes it matter)

- **Prompt block** for the AI (a few lines): "It is Tuesday 08:20. The hero works at Hartley & Co, 09:00–17:30 Mon–Fri, commute about 35 min; next: leave home in 10 min." The AI is told to **mention or respect it, not to override the player**: if the player skips work, the narration shows the consequence (a late, a call from the boss — via the existing `npcs` events), never a refusal. Same principle as the rest: player action is taken as written.
- **Clothes**: the job's `dressCode` is the context default for Appearance at the workplace (the hook exists: contexts and registers in `appearance-data.js`).
- **Money**: a missed shift is an `unpaid`/`warning` consequence for hourly jobs (later, optional); holiday weeks are skipped for pay computations only when salary is hourly.
- **Body**: scheduled **sleep window** and meals feed the alarm and the "sleep interrupted" logic (an alarm exists in `Body.integrate`: `alarmMs`). A shift sets the alarm.
- **UI**: a **Schedule** section in the Money sheet (see 3.3) and, in the top bar, nothing new; the dock glance can show "💼 in 25 min" when the next obligation is close. Everything is **readable, not editable**, except through the Bible/Hero text for now (the AI can update the job later through a closed vocabulary `routine: [{type: new_job|quit|holiday|sick}]`, **not in the first version**).

### 3.3 Money panel that explains itself

Rename the sheet **Money & routine**. Order:

1. **Balance** (big) + the band in words + overdraft line (as today).
2. **Where it comes from — My job**: "Office clerk at Hartley & Co · Mon–Fri 09:00–17:30 · paid monthly on the 27th (net about £1,950)". If no job: "No regular job: allowance / benefits £… on the 1st", and what the hero is doing instead.
3. **Coming up** (next 7 days): pay, rent, bills — with dates, now linked to a source line.
4. **Fixed costs** (monthly table): rent/mortgage, bills, transport, phone, with the *total* and the *left over per month* ("+£180 / month"). This explains income vs expenses and replaces the old unexplained "Regular" list.
5. **This week**: a 7-day strip (work blocks, free days, pay day marker).
6. **Latest** entries, grouped by day, with the reason in words.

## 4. S — Calm start and "always show needs"

### 4.1 Calm start (decision: *calm by default*, interview optional)

Recommended path, in two steps; only the first is needed to fix the reported problem:

**S1 — Calm initialisation (small, no UI change).**
- Two knobs in `Body.init`:
  1. **Fix the wrap-around**: awake time is computed from the hero's *own* wake hour and is `0` when the hour is *before* it (not 24 − x). Same for meals: before the first usual meal, `sinceMeal` is measured from the previous evening meal (≈ 10 h), but capped so that morning hunger is at most "peckish".
  2. **Calm profile**: the starting values are drawn in a narrow, low band (needs mild or neutral, mood neutral to slightly positive, stress low, willpower high), with an **override only when the setup text implies otherwise** — the AI already reports the scene in the first footer, so add an optional `startState: "calm" | "rushed" | "tired" | "hungover" | "ill"` (default `calm`; the AI is told to use anything else only if the player's brief clearly says so: "after an all-nighter", "I'm starving").
- **Anchor the first scene**: the opening prompt asks the AI to start **at waking up or early in the morning at home** unless the brief gives a time/place. Cheap, and it aligns the clock with the body model's `usualWakeHour`. The app keeps `startDateTime` from the AI but, when the brief gave no time, clamps it to the hero's wake hour + 0–30 min.
- Tests: distribution over 2,000 seeds × 3 chronotypes: at start no need above band 1 in `calm`; with a 08:00 start and +2 h chronotype, tiredness stays low. (Extends `body-day.test.js`; `dev/simulate-day.js` shows the morning.)

**S2 — Guided introduction (optional, later).** A short setup form *before* the first AI call: era / place, name & age, job (list incl. none), means, how the hero feels today (calm / rushed / tired). It fills the same `profile` and `startState`, and generates the brief text sent to the AI. Skip button keeps the free-text path. Do it only if S1 + the free text still feel thin after play. I recommend **S1 now, S2 on demand**: the free-form brief is the product's charm, and the real defect is the arithmetic above.

### 4.2 Always-visible needs

- A setting **"Needs display": `When it matters` (today) | `Always`**, stored in the game export (it is a view preference, not world state; it is also kept in the browser while the page is open, like the debug-numbers option), toggled from the `⋯` menu and from a long-press on the trackers row.
- `BodyView.chips(state, info, { all: true })` also returns the neutral trackers, with a quiet tone ("Hunger — not hungry", "Tiredness — fresh"). Same chip component, `t-ok` style (neutral border, dim text), so the problematic chips still stand out.
- **Layout for 14 trackers**: the single scrolling chip row becomes, in `Always` mode, a **collapsible 2-row grid** (tap the row to expand/collapse), grouped *Body* (hunger, thirst, bladder, tiredness, discomfort) / *Mind* (mood, stress, boredom, willpower) / *Wants* (craving, desire, company, solitude, habit). The hero-specific appetites that the hero doesn't have stay hidden (`hasAppetite`).
- Tapping a chip still shows the phrase; with debug numbers, the value. A small legend line on first activation: "Chips show how the hero *feels*, not exact numbers".
- Test: UI smoke screenshot in both modes at phone viewport; unit test on `chips({all:true})` returns every tracker the hero has, and none of the hidden appetites.

## 5. Plan

All steps keep old exports importable, add tests with the same gates as earlier milestones, and update `SPEC.md` (code layout and §6 interface). Order is chosen so that **each step is shippable and the biggest readability wins come first**.

| # | Milestone | Content | Test gate |
|---|---|---|---|
| **U1** | Top navigation | Top row with Clothes / Money / Bible (+ glance labels), `⋯` options menu alone and styled differently, menu trimmed, shared panel CSS, panels keep their render functions | UI smoke at phone viewport: buttons visible and distinct from the options menu, each panel opens/closes, menu no longer lists Clothes/Money |
| **U2a** | Short names + Worn tab | `Clothing.shortName`, paper-doll "Worn" grouped by region, one-line state, tabs Worn / Wardrobe / Body | `shortName` unique per container on generated wardrobes, no long label in the Worn tab, view-model unit tests |
| **U2b** | Wardrobe tab + item card | Only reachable containers shown, "other places" collapsed, tap-for-details card, action buttons that fill the input | Items outside reach never listed by default; card for every item type renders without throwing (all 49 types); buttons only for legal actions |
| **S1** | Calm start | `Body.init` wrap-around fix, calm profile, `startState` in the first footer, opening anchored at waking up unless the brief says otherwise | Seeds × chronotypes distribution; 08:00 start with +2 h chronotype not tired; footers with unknown `startState` fall back to `calm`; prompt test |
| **N1** | Always-show needs | `needsDisplay` setting, `chips({all})`, grouped collapsible grid, menu toggle | `chips` unit tests; smoke screenshots in both modes; setting survives export/import |
| **R1** | Routine module (pure) | `routine-data.js` tables per job class and era, `routine.js` (`generate`, `at`, `week`, sanitize, migration from profile + money), tests | Determinism by seed; every job × means × era gives a plausible week (no 0-hour work week, no pay before the 1st); `at()` over a full week is consistent; old saves get a routine |
| **R2** | Routine wired + Money & routine panel | Money reads pay cadence from the routine, prompt block, dress code as workplace context, alarm from the schedule, new panel (job, coming up, fixed costs with leftover, week strip), export version bump | Panel and ledger agree (pay day shown = pay day booked); prompt block has no internal numbers; undo/regenerate replay exactly; export round trip |
| **R3** | Appointments, consequences, AI vocabulary | `routine` footer actions (`appointment`, `new_job`, `quit`, `holiday`, `sick`), friendly and official appointments in the schedule and prompt, missed shift or appointment consequences via NPC events, mood and money (hourly jobs), raises | Fuzzed footers never throw; refusals come back as facts |
| **S2** | Guided introduction (optional) | Setup form that fills `profile` + `startState` and writes the brief | Form output equals what the free-text path produces; skip works |

Suggested sequence: **U1 → S1 → U2a → U2b → N1 → R1 → R2** (R3 and S2 after a play-test). U1 and S1 are small and visibly fix two of the complaints at once; R1–R2 are the largest piece and open the "schedule" topic you flagged as relevant.

## 6. Decisions (owner answers)

1. **Navigation**: the buttons go **at the top**, visually separated from the option menu. Layout: a "world" group on the left of the top row (👔 Clothes, 💰 Money, 📖 Bible, with the glance label under or beside the icon) and the `⋯` options menu alone on the right, in a different style (plain icon, no label, no background) so it is not mistaken for a panel. The bottom dock of §1 is dropped. If the top row gets crowded on a small phone, the glance labels are hidden and only the icons remain.
2. **No action buttons anywhere in the panels** [DECIDED by the owner]: tapping an item never acts and never writes in the input. Every action goes through the prompt and the AI's reply. The item card of U2b is **read-only** (details only).
3. **Routine scope**: obligations only (work, classes, family duties) **plus scheduled appointments, friendly ones included** (coffee with a friend on Friday at 19:00). Appointments are a list `appointments: [{ id, label, withNpc?, place, startMs, durationMin, kind: work|admin|family|friend|medical|other }]`, created by the AI in the footer (`routine: [{type: "appointment", ...}]`, closed vocabulary, R3) and shown in the schedule strip and in the prompt ("Friday 19:00: coffee with Sam at the Corner Cafe"). Recurring ones (weekly class, Sunday lunch at the parents') can be generated by R1. A missed appointment is a consequence (see 5), never a refusal.
4. **Everything follows the description when given**: job, workplace, hours, means, housing, clothing style, all drawn from the brief; the app fills only the gaps from tables and the seed. Not too demanding: it is the existing mechanism (first footer, `ClothingProtocol.parseInit`) with a few more optional fields (`jobTitle`, `workplace`, `hours`, `housing`). Rule: every field is optional and validated against closed vocabularies; an unusable field falls back to the table, so a weak reply never breaks the start. A hero with no job stated gets one drawn from the means (as money does today), and the Bible Hero sheet is told about it so the narration stays consistent.
5. **Missed work and appointments have consequences** (R3): narrative (boss, friend reacts through NPC events, mood and stress events) and, for hourly jobs, money. **Work evaluation, skills and dice are a new topic**, see §7, kept out of this plan.
6. **Calm start**: when the brief gives no time, the scene starts at waking up at home, unless the brief says otherwise (`startState`).
7. **Needs display**: `Always` is the default for a new game; `When it matters` stays as the immersive option.

## 7. New topic to open later: skills, evaluations and chance (K)

Not designed here, only framed so that R does not close the door:

- **Skills sheet** per hero: a few domains tied to the job and hobbies (craft, social, physical, intellectual, domination/leadership...), levels in words in the UI, numbers in the debug view, slow progression by practice.
- **Checks** on selected turns: the app rolls (seeded `Rng`, so undo/regenerate replay identically) skill + context vs difficulty, and gives the AI the **result as a fact** ("the pitch went well / badly"), the same pattern as refusals today. The player's action text is still never altered.
- **Work evaluation**: periodic review built from the checks of the period and the attendance (from the routine), by a boss NPC (hierarchy as a relationship attribute in the NPC module: power, respect), with consequences on pay, mood and the relationship.
- **Social dynamics** (dominance, hierarchy) belong to the NPC module as extra relationship dimensions; they need R1 (who is the boss, where) before they make sense.
- Prerequisites: R1-R2 (job and schedule), NPC roles. It deserves its own `DESIGN-skills.md` once R2 is played.

## Implementation notes (R1, R2)

- **Done**: `src/routine.js` and `routine-data.js` (job classes office / manual / retail / student, rota patterns, commute, regular commitments, a day structure for "no job", sleep window placed before the first duty, `at`, `week`, `alarm`, `panel`, `toPrompt`, `sanitize`); game wiring (first footer `jobTitle` and `workplace`, snapshots and undo, export version 6, old saves get a routine drawn from the profile, prompt block, alarm passed to the body so that a sleep is cut on a working morning, appointments pruned after their day); the "Money and routine" panel (job and income, coming up, fixed costs with the monthly left over, the week, latest entries).
- **R3 (done)**: footer `routine` (at most 3 actions: `appointment`, `cancel`, `holiday`, `sick`, `new_job`, `quit`; closed vocabulary, refusals come back as facts at the next turn). A new job redraws the routine's job, hours and sleep, and the money follows (`Money.changeJob`: new income and cadence) and the profile job (clothes). **Missed duties**: `Routine.settle` compares the hero's places at the start and the end of each turn with the work blocks and the *placed* appointments that ended during the turn. Attendance carries over turns (`seen`), a long turn reports each missed shift once (the last 15 days are looked at). A miss gives the body a `worry` (stronger from the third miss in 30 days), a strike (30-day window, the AI is told the employer has noticed), pay docked pro rata for weekly-paid jobs (manual, retail), and a fact for the AI at the next turn so that the people concerned react in the story. Leave (`holiday`, `sick`) excuses the duties of its days; `sick` covers the day it is declared. Unplaced appointments are not judged. Limits: attendance relies on the place the AI declares each turn; a salary is never docked.
- **Not wired on purpose**: declared hours and housing from the brief (only title and workplace are read; hours come from the job class table); the dress code of the job already reaches the clothes through `profile.job`, so no second path was added.
- A bug of the old Money panel is fixed on the way: a weekly pay was shown with the monthly amount.
