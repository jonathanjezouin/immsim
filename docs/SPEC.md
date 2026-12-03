# Immersive Simulator – Specification

Living document. Status tags: **[DECIDED]** agreed with the owner, **[PROPOSED]** suggested or implemented but not yet validated, **[OPEN]** question pending.

## 1. Goal

A first-person, text-based immersive simulator: the user writes what the hero does, the AI narrates the result, and the app keeps a reliable world state that feeds the next turn.

Reference implementation (inspiration only, not to be extended): `archive/perchance-rpg-example/`.

## 2. Platform and constraints

- **[DECIDED]** Runs on Perchance (`ai-text-plugin`). The files of this repo are later copied into the Perchance editor (pjs panel = `main.pjs`, HTML panel = `app.html`, JS files in the `src/` file area).
- **[DECIDED]** Everything in the code base is in English (identifiers, comments, prompts, UI, this spec). Conversations with the owner are in French.
- **[DECIDED]** Mobile-first interface.
- **[DECIDED]** Dropped from the example: music, backgrounds, text-to-image, themes, auto-backups, comments, share links.
- **[DECIDED]** Kept: JSON import/export of the whole game. (No other persistence: a page reload loses the game unless exported.)
- **[DECIDED]** Fixed options: replies are 1 paragraph, narration is first person. Other options are deferred.

## 3. Turn pipeline

1. **Input** – the user writes the hero's action.
2. **Narration call** (one AI call), given the action plus app data (time, Story Bible, recent turns). The reply is one paragraph:
   - 2a. the hero's action, **taken exactly as written by the user** (never refused or altered),
   - 2b. the impact on the environment,
   - 2c. the NPC reactions,
   - 2d. what happens to the hero, if relevant.

   2b–2d are unconstrained. After the paragraph, the reply carries a one-line JSON footer after a `### STATE` delimiter: the real duration in minutes and the list of Story Bible sections to update (the "routing"). The UI only shows what is before the delimiter.
3. **State update** – the app advances the clock by the duration, then runs **one AI call per flagged Bible section**, in parallel. Each call receives only the narration and the current content of its own section, and returns the updated section. A failed section is left unchanged and a warning is shown.

- **[DECIDED]** Routing is done by the narration call (step 2 flags what to update in step 3).
- **[PROPOSED]** If the footer is missing or unusable, a separate analysis call computes it from the narration. If that also fails, 1 minute is assumed and nothing is updated (a warning is shown).
- **[PROPOSED]** The history sent to the AI is capped to the last 20 turns for now (the Bible carries the long-term memory). No summaries yet.

## 4. State and modules

Two app-managed modules exist: time and the **body / mood** state (`docs/DESIGN-v1-body-mood.md`). **Everything else lives in the Story Bible** (free-text sheets updated by the AI): Hero, Characters, Locations, Plot **[PROPOSED sections, to refine]**.

- **[DECIDED]** Trackers move out of the Bible into app-managed JS objects progressively, one at a time; each migrated tracker is removed from the Bible. The app also feeds its state back into the next prompt.
- **[PROPOSED]** A module has four roles: `init`, `apply` (validated delta from the AI), `toPrompt`, `render`.

### 4.1 Time module

- **[DECIDED]** Real (Gregorian) calendar; weekday, date, hours, minutes. No manual edit of the clock by the user.
- **[DECIDED]** The first turn initialises the start date/time from the user's brief setup description. Each turn then reports its real duration, given **after** the narration.
- **[PROPOSED]** Stored as a single UTC timestamp in ms; weekday/date/time are derived. Duration is a whole number of minutes, clamped to 0..7 days. Invalid or missing start falls back to a default (Saturday 14 June 2025, 09:00).
- The prompt receives e.g. `Current time: Tuesday 14 March 1995, 08:42`.

### 4.2 Undo

- **[PROPOSED]** Each turn stores a snapshot of the state from before it ran (clock and Bible). Regenerate, delete-last and editing restore it first, so effects are never applied twice.
- **[PROPOSED]** Manual edits of the Bible by the user apply to the current state only; undoing the last turn restores the Bible as it was before that turn.

## 5. Editing and auto-completion of the narration

- **[DECIDED]** The narration can be edited by hand, and a small arrow after the last narration lets the AI continue the paragraph (max 3 sentences, same paragraph).
- **[DECIDED]** Editing or auto-completing must undo the effects of the turn, then re-apply them at the end.
- **[PROPOSED]** Behaviour: the first edit restores the pre-turn state (the clock is greyed out as "pending" and a notice appears). Effects are recomputed by an analysis call (duration + sections to update, then the Bible calls) when the user taps "Apply now" or sends the next action. After an AI auto-completion they are recomputed immediately.
- **[PROPOSED]** Only the **last** narration is editable for now.
- **[OPEN]** Editing an older turn would invalidate every later turn. Options: keep older turns read-only, or re-run the effects of all later turns.

## 6. Interface

- **[DECIDED]** Layout: story in the middle, input field and buttons at the bottom, trackers and shortcuts at the top.
- **[PROPOSED]** Top bar: clock (+ future trackers) and buttons for the Bible panel and the menu; below it a scrollable row of shortcut chips that insert text in the input (hard-coded for now, to be made editable). Bottom: input + send, then Regenerate / Delete last (Stop while generating). The first turn reuses the same input ("Begin"). Menu: export, import, new game. The Bible opens as a full-screen sheet with one editable text area per section.
- Text size in inputs is at least 16px (avoids the iOS zoom).

## 7. Code layout

| File | Role |
|---|---|
| `main.pjs` | Perchance panel: `$meta` and the `ai` plugin import only. |
| `app.html` | Markup and CSS, loads the scripts below in order. |
| `src/ai.js` | `AIClient`: wraps the Perchance `ai` plugin, reached as `root.ai` from external files (stop support). |
| `src/clock.js` | Time module. |
| `src/bible.js` | Bible sections definition. |
| `src/prompts.js` | All prompts and reply parsing. |
| `src/place.js` | Where the hero is (kind + name), declared by the AI in the footer and kept by the app (prerequisite of the clothing module). |
| `src/clothing-data.js` | Clothing data: zones, slots, 49 garment types, fabrics, colours, tiers, means, origins, defects, jobs, home containers (not wired yet). |
| `src/clothing.js` | Clothing module: physique sheet, item generation, starting wardrobes with containers and the outfit worn at the start, consistency check (not wired yet, milestone C1). |
| `src/clothing-wear.js` | Wearing, taking off, moving, adjusting, dressing time, exposure by zone (not wired yet, milestone C2). |
| `src/weather.js` | Weather from a declared climate, the in-story season and a seeded variation: temperature, rain, snow, indoors vs outdoors (pure, nothing to store). |
| `src/clothing-comfort.js` | Comfort of the worn clothes, temperature, wet, dirt, skin trouble, relief on removal, `playTurn` (not wired yet, milestone C3). |
| `src/appearance-data.js` | Appearance data: contexts and what they expect, how revealing zones are, tags, condition weights, looks dimensions and features, observers, grooming, milieus (not wired yet). |
| `src/appearance.js` | Outfit x context assessment, looks sheet (beauty as dimensions, features, taste), grooming and fitness over time, the hero's self view and the events it suggests (not wired yet, milestone C4). |
| `src/clothing-protocol.js` | Clothing protocol with the AI: prompt block with ids, footer `clothing` actions, tolerant reading, application with refusals as facts, first-footer fields. |
| `src/money-data.js`, `src/money.js` | Money: balance in cents, pay / rent / bills / living flows by the calendar, purchases reported by the AI and priced by the app, bands in words, prompt block, saves. |
| `src/marks-data.js`, `src/marks.js` | Body marks (C9): tattoos, piercings, scars, birthmarks; visibility from what is worn; social stance by milieu; studio and clinic actions; healing, complications, nickel allergy. |
| `src/intimacy-data.js`, `src/intimacy.js` | Intimate scenes (C10): adult gate, scene state, facts block for the AI (layers, bare zones, marks, feelings, desire), tone option. |
| `src/validation-data.js`, `src/validation.js` | Validation run (C11): the script of 25 actions and the scoring of a played game; the page lives in `ui.js`. |
| `src/shop.js` | Shops (C8): kind of shop from the words of the place name, opening hours by era, stock drawn per shop and day, prices, buying, trying on, selling, tailor and cobbler services, prompt lines. |
| `src/clothing-care.js` | Upkeep as time tasks (wash, tumble dry, iron, repair, clean, dry clean, discard) and wear and tear (defects, garments falling apart); copy-on-write on the wardrobe. |
| `src/clothing-turn.js` | Orchestrates the clothes of one turn: actions before/after the activities, relief to the body, comfort per segment with the right place, AI events, app events (pleasure from relief, looks reactions). |
| `src/clothing-view.js` | View-model of the clothes: the "Clothes" panel, comfort chips, debug text (phrases, no numbers outside the debug view). |
| `src/rng.js` | Seeded random number generator (every random draw of the simulation goes through it). |
| `src/body-data.js` | Body/mood data: trackers, signifier bands and phrases, activities, appetites and temperament tables. |
| `src/body.js` | Body/mood state, hero traits and temperament, signifiers, integration over time, appetites, sleep interruptions. |
| `src/body-view.js` | View-model of the body state for the interface (chips, notices, debug text); pure, unit-tested. |
| `src/body-protocol.js` | Body/mood protocol with the AI: prompt block, footer fields, report parsing. |
| `src/game.js` | State, turn pipeline, undo, edit/auto-completion, import/export. |
| `src/ui.js` | Rendering and events. |
| `dev/simulate-day.js` | Plays representative days through the body model and prints the trackers (tuning, M9). |
| `dev/m8-report.js`, `dev/m8-script.json` | Scores an exported game played with the M8 script (see `docs/M8-validation.md`). |
| `dev/show-weather.js` | Prints the weather of a month for a climate and a seed. |
| `dev/show-wardrobe.js` | Prints a generated starting wardrobe (clothing, C1). |
| `dev/mock-ai.js` | Local testing only: fake `ai` global. Not used on Perchance. |

### Tests

- **[PROPOSED]** `node --test "test/**/*.test.js"` (Node 22, no dependency; also `npm test`). Tests are for development only and are not copied to Perchance.
- `test/helpers/load.js` runs the scripts of `src/` (except `ui.js`) in a fresh `vm` context, in the `app.html` order. `test/helpers/fake-ai.js` is a scripted stand-in for the AI plugin, routed by the `TASK:` line of each prompt.
- Covered today: `clock`, `bible`, `prompts` (parsing and prompt content), `AIClient`, the whole turn pipeline in `game` (start, normal turn, footer fallbacks, rollback, delete, regenerate, edit, auto-completion, import/export), the body/mood modules and their view-model. `test/ui-smoke.test.js` drives the real interface in headless Chromium with the mock AI (skipped if Playwright is not installed); `SMOKE_SCREENSHOT_DIR=<dir>` saves screenshots at a phone viewport.
- Known quirk, marked `todo` in `test/ai.test.js`: if the real plugin also fires `onFinish` when stopped, a stopped call without `keepPartial` resolves with partial text instead of rejecting. To check on Perchance.

Perchance caveats: names defined in `main.pjs` (like `ai`) are not global inside `src/*.js`: use `root.ai`. The HTML panel interprets square brackets and braces in its markup, so `app.html` markup avoids them; all code is in `src/*.js`, which Perchance serves as plain files.

## 8. Import / export

- **[DECIDED]** One JSON file containing the whole game.
- **[PROPOSED]** Content: `format: "immsim"`, `version: 2`, setup description, clock, Bible, seed, random state, body state, "since last turn" info, and all turns (action, narration, real duration, sections updated, pre-turn snapshot with clock, Bible, body and random state, report, journal, interruption). Version 1 files (no body) still import: the body is created from the clock, and its hero is not considered an adult. Invalid files (including a corrupt body or random state) are rejected with a message and do not touch the current game.

## 9. Ideas for later (not designed yet)

- **Dice.** Rolls that influence the environment and NPC reactions (2b, 2c) of uncertain actions; possibly modified by hero state. Questions to settle then: visible or hidden roll, keep or re-roll on regenerate.
- **Action limitations.** The app can degrade or block hero actions from state (e.g. injured leg: "I run" cannot succeed). Idea: inject active constraints in the prompt so the hero attempts and fails, rather than refusing the action; maybe a pre-check call.
- More modules migrated out of the Bible (inventory, NPCs, injuries…). Clothing, appearance and exposure are designed in `docs/DESIGN-clothing.md` and planned in `docs/PLAN-clothing.md`.
- Summaries of old turns for long games.
- Editable shortcuts.
- Options screen (genre, style, length, perspective).

## 10. Decision log

- Archived the Perchance example under `archive/perchance-rpg-example/`.
- Hybrid approach: keep the Story Bible, migrate trackers to JS objects progressively. Time is the first.
- Time: real calendar, no manual edit, duration reported after the narration.
- Dice and action limitations are postponed. The user's action is narrated as written.
- First version built (v0.1): time module, Bible with 4 sections, narration/update pipeline, edit + auto-completion with undo, import/export, mobile layout. Tested locally with a mock AI only; not yet tried with the real Perchance AI.
- Added a Node test harness (milestone M0 of `docs/PLAN-v1-body-mood.md`): fake AI plugin, vm loader, baseline tests of the existing code. No change to the app.
- M1 of the body/mood plan: `rng.js`, `body-data.js`, `body.js` and their tests. Not loaded by `app.html` yet (done in M6), so the app is unchanged.
- M2 of the body/mood plan: activity catalogue (24 activities), circadian rhythm for the felt sleepiness, `Body.integrate` (sub-steps of 15 min, seeded variance, threshold crossings, journal). Still not loaded by the app.
- M3 of the body/mood plan, with a design change: the craving is now a generic **appetite engine** (food, sexual desire, contact, solitude, vice) driven by a per-character **temperament sheet** drawn by the app (levels none..obsessive, at most one obsessive, rare). Sexual desire is internal intensity only and **adults only**; target, consent and explicit scenes are left to the NPC / clothing modules. Willpower drains while resisting; "can no longer hold back" is sent as a fact at zero willpower; sleep is cut by bladder, hunger, alarm or being rested.
- M4 of the body/mood plan: 20-event catalogue, `Body.applyEvents` (max 3 events, caps, decay by half-life, repeat dampening, fatigue/stress amplification, hero reactivity, perception masks), derived mood (offsets minus need pressure). The app side of the AI protocol (M5) is next.
- M5 of the body/mood plan: `BodyProtocol` (prompt block with the felt state, pressures, changes since last turn and the id vocabulary; JSON footer fields `segments` and `events`; tolerant parsing with reconciliation and a safe default), optional `body` argument of the narration and analysis prompts (prompts are unchanged without it), mock AI emitting the new fields. `normalizeFooter` is unchanged: the game keeps working with legacy footers until M6 wires the body in.
- M6 of the body/mood plan: the body state is part of the game. The first turn creates the body (and the seed/random state of the game) from the start time; every later turn integrates the segments and events reported in the footer, and the clock advances by the REAL elapsed time (a sleep can be cut short; the next prompt says why). Snapshots, regenerate, delete, edit and auto-completion restore body and random state, so replays are exact. The hero is an adult only if the AI says so in the first footer (default: not an adult, hence no desire). Export version 2; version 1 still imports. The body is not displayed yet (M7).
- M7 of the body/mood plan: the top bar shows a row of **chips** for the non-neutral trackers (icon, name, colour by band, trend arrow after a change; tap for the signifier phrase; never numbers). A **Debug view** (menu) shows the seed, hero sheet, every tracker with value / felt / band (masked or not), active mood offsets, masks and cues, and the journal of the last turn; an option there puts the numbers on the chips. Nothing of the debug state is saved. After a turn, a short info notice reports a sleep cut short and what has become noticeable.
- M8 prepared (`docs/M8-validation.md`): a script of 27 actions (`dev/m8-script.json`) with expectations, `dev/m8-report.js` that scores an exported game (usable footers, fallbacks, unknown ids, activity and event hits, number leaks, adult flag, start date) against the gates of the plan, and the decision table. Turns now keep what the AI actually returned (`footer`, `footerSource`) in the export for this purpose. The run on the real AI is not done yet.
- M9 of the body/mood plan: tuning on simulated days (`dev/simulate-day.js`, regression tests in `test/body-day.test.js`, reasons in `docs/TUNING-v1.md`). Found and fixed by it: sleep that ended too early (recovery rate, waking rule based on the felt sleepiness so that the body clock holds a night sleeper), thirst never quenched by meals, hunger saturating too fast (plateau), desire building too fast, no way to relieve a desire or vice (new event `indulgence`). Not yet re-tuned with the real AI.
- A stand-in relief for taking clothes off (`ease` on `undress`) was added in M9 and removed again: it belongs to the clothing module (`docs/DESIGN-clothing.md`).
- Clothing P1/C0: the hero's **place** (`{ kind, name }`, kinds home / work / street / transit / shop / venue / outdoors / other) is declared in the footer of every turn, kept by the app, shown under the clock, restored by undo and exported (export version 3; versions 1 and 2 still import).
- Clothing C1: garment **catalogue** (49 types in 14 families, with layers, zones, registers, formality, warmth, stiffness, heel, dressing time, care, durability, price, era of availability and pools by presentation), **fabrics**, colours, brand tiers, means, origins and defects; a **physique sheet** (declared by the setup when stated, drawn otherwise; "mixed" pool when presentation is not said, no assumption); items **drawn by the app** (wear, defects, size misfits, price, origin); **starting wardrobes** from the hero's profile (means, job, age, era) with containers at home (wardrobe, drawers, shoe rack, laundry basket, chair, floor), dirty items in the basket, a coherent outfit for the start; a consistency check (every item in exactly one place, capacities, slots). Pure module, not yet wired into the game: that is C5-C6.
- Clothing C2: `ClothingWear` works on a copy of the wardrobe and returns `{ ok, state, minutes, reason }` (a refusal leaves the state untouched and says why, so that the AI can be told). Rules: an item is reached only if its container is in the hero's place (or carried in the worn bag); one item per slot; nothing goes on or comes off under a worn item of a higher layer that covers the same zones (no socks under shoes, no shirt under a jacket, no trousers under a belt), unless `auto` clears the way outermost first; what is taken off goes to a sensible container (basket for underwear and dirty things, rack for shoes, hanger for coats, chair…) and, away from home, into the bag or onto the floor of that place, where it stays. Times: base + access cost + items on top in a pile or drawer, times a fit factor (snug 1.25, too small 1.8); removing takes half of dressing. Adjustments (buttons, sleeves, tucked) change the exposure. Exposure by zone (bare / sheer / partly / covered) and a summary level (nude, underwear, partly clothed, clothed). Not wired into the game yet.
- Clothing C3: **weather** (climate declared in the first footer, season from the in-story calendar, seeded variation, daily cycle, rain episodes; pure function of climate, seed and clock), **comfort of the worn clothes** (tightness, fit, stiffness while new, itch, heels, posture) as extra rates of the body's `discomfort` and `stress` through the new `options.environment` of `Body.integrate`, temperature (insulation, activity, extremities, wet), dirt, smell, creases, wet and dry, skin trouble (sore, blistered), and the **proper relief when a garment is taken off**: each garment keeps the discomfort it caused (`strain`) and `ClothingWear.remove` returns it as `released`; `ClothingComfort.applyRelief` gives it to the body. `ClothingComfort.playTurn` is the entry point of C6. Not wired into the game yet.
- Clothing C4 (and the owner's request for beauty criteria): `Appearance` reads an outfit in a **context** (from the place kind, job, company and the words of its name: wedding, interview, gym, beach, club...) as impression **tags** with a strength (well turned out, polished, underdressed, overdressed, out of place, put together oddly, neglected, unkempt, too revealing, dressed wrongly for the weather), from formality, registers, coherence, how revealing it is zone by zone and the condition of the pieces. **Beauty is not one score**: a looks sheet per person (face, body, skin, bearing; distinctive features, assets, flaws and neutral ones; fitness; grooming), a wide anti-cliché bell, and an **observer's taste** (weights, preferred builds, neutral features), so the same person is not equally attractive to everybody; the overall appearance adds the effect of the outfit; the hero's own view differs (self-esteem, vanity). The hero sheet also holds modesty, body shame by zone and knowledge of the codes of each milieu; it suggests body events (shame, pride, worry). Grooming moves with showers, hours, sleep, sweat and rain; fitness slowly with exercise. Pure module, not wired into the game yet.
- Clothing C5: `ClothingProtocol`: a prompt block (weather, what is worn and within reach with ids, exposure, comfort, appearance, refusals of the last turn, rules; no numbers except ids), footer `clothing` actions (wear, remove, move, adjust, undress, dress) read tolerantly and applied in order through `ClothingWear`, with every refusal told back as a sentence at the next turn, and the first-footer fields `climate`, `physique`, `means`, `job`. The mock AI reads the ids in the prompt and emits valid actions. Wired into the game by C6.
- Clothing C6: the clothes are in the game. The wardrobe, looks sheet, climate and profile are in the snapshots (undo, regenerate, edit, delete restore them exactly), in the journal and in the export, which is **version 4** (versions 1-3 import with a default wardrobe drawn from the game seed). The first footer fixes climate, physique, means and job. At each turn `ClothingTurn.run` applies the footer `clothing` actions (`when`: before the activities by default, `after` for what happens on arrival; an out-of-reach item is retried at the place where the hero ended up), gives the relief of removed garments to the body (and a `pleasant_sensation` app event), computes comfort per segment with the place of that segment (walk is the street, transit is transit), applies the AI events, and gives the hero a reaction to their looks only when the outfit or context changed. Refusals are stored in `clothingInfo` and told at the next turn. The interface has a **Clothes** panel (weather, wearing, feel, looks, other clothes and where they are) and comfort chips next to the body chips; the debug view shows every number. Open: each snapshot carries the whole wardrobe (about 15 KB), so exports grow with the turns.
- Clothing C7: **upkeep and damage** (`ClothingCare`). Tasks are actions of the footer `clothing`: `care` with a `task` (wash, hand_wash, tumble, iron, repair, clean, dry_clean) on ids or on the laundry basket, and `discard`. The wash and the dryer are **machine tasks with a delay** (about 95 and 70 minutes): the garments go into the washing machine, are unavailable (`busy`) until the clock reaches the end, then come out clean, soaked and creased, to be moved to the drying rack with the existing `move`; the dry cleaner takes two days and costs. Ironing, mending (what a needle does: thread, button, hole, seam, scuff), cleaning (stains, scuffs, smell, not always successful) and hand washing take hands-on time. Washing needs the hero's home; a zip, a heel or a sole needs a specialist (C8); leather and shoes refuse the machine; a dry-clean-only garment in the machine may shrink. **Wear and tear** is rolled by the app each turn from the time worn, how far the garment is in its life, how it fits (too small is worse), the posture and existing flaws: a loose thread, a button, a hole, a split seam, a worn heel, a torn sole, and past its life a garment falls apart and is gone. What the app did while the AI was writing (washing done, a seam split) is told at the **next** turn as `notes`. Costs are returned (`cost`) but not charged until the money module (C8). Containers `c_machine` and `c_rack` are added to old saves on the fly.
- Money P2: see `docs/DESIGN-money.md`. Export is now **version 5** (money and its ledger in the state, the snapshots and the turns; versions 1-4 import with a default money drawn from the seed). The footer has `money` (purchases and income) and the first footer `currency`. The dry cleaning of C7 is paid and refused when unaffordable.
- Clothing C8: **shops and buying** (`Shop`). A place is a clothes shop by the words of its name (clothes shop, department store, boutique, shoe shop, sports shop, market stall, second-hand shop; tailor and cobbler for services); an unrecognised place sells nothing and the AI is told so. Each shop has **opening hours** (retail Mon-Sat 9:00-18:30, Sundays from 1994, markets on Wednesday, Friday, Saturday and Sunday from 1980, craftsmen weekday office hours), a **stock drawn per shop and day** from the seed (same visit, same stock; sizes fit the hero, tiers and origin follow the shop, sales at 70 %), prices = garment price x era x markup, and a per-game **log of skus already bought**. Footer actions: `buy` (sku, optional `wear`), `try` (how it fits, told as a note), `sell` and `donate` (second-hand shops only; the value follows the condition), and `care` task `pro_repair` at a tailor (zip, hole, seam, button, thread, size alterations up to two sizes) or a cobbler (heel, sole, scuffs): three days, priced, back at home. What is bought goes in a **shopping bag** (`c_shopping`, reachable everywhere) until put away. Everything is paid through the money module and refused when closed, not in a shop, sold, unaffordable or when the bag is full. The Clothes panel lists the stock. Not yet: online orders and deliveries.
- Clothing C9: **body marks** (`Marks`, `marks-data.js`). The hero has a list of marks (tattoo, piercing, scar, birthmark; zone, side, size, motif, why, state healed/healing/inflamed, faded by laser). The AI cannot invent them: the first footer may state those of the setup (`marks`, kept if the age allows), otherwise they are drawn from the seed, age, presentation, means and job. Footer `marks` actions: `tattoo`, `piercing` (only in a tattoo studio, open, hero old enough, enough money, spot free; charged to the money, with time and a sharp pain event), `scar` (at most one per 5 days, never from a studio), `tend`, `remove_piercing`, `laser` (clinic, spaced sessions, fades then removes). Refusals are told to the AI at the next turn. Healing and complications (inflammation, less likely when tended) run by day; a nickel allergy gives a rash after hours of cheap jewellery. What shows depends on what is worn (`ClothingWear.exposure`); `Appearance.assess` adds an impression by milieu (`MARK_STANCE`: private, professional, trades, youth, street, upscale) and the tags tattooed/pierced/scarred; the hero sometimes feels regret or pride about a visible mark. Tattoo studios and clinics are shop kinds with their own hours. Jewellery may carry a meaning (heirloom, gift) and can be lost through `ClothingCare.damage`. Marks are in the snapshots, the export (`marks`, per-turn `before.marks`; corrupt marks are rejected) and the Clothes panel; older exports get marks drawn from the seed.
- Clothing C10: **intimate scenes** (`Intimacy`). Explicit scenes are allowed for adults only; the app keeps the facts and the AI writes the scene. The gate has three locks: the hero's `adult` flag (set once by the first footer, never by later turns, and forced to no scene on import), the footer field `intimacy` is not even asked of a hero who is not an adult, and a scene begins only if the AI states `partner_adult: true` (otherwise it is refused and the AI is told at the next turn). `intimacy` is `{scene: begin|end|none, partner_adult, partner}`. While a scene is active the prompt carries a facts block: the partner, the rules (both willing, nobody under 18), the tone, the worn garments outermost first (a garment cannot come off while another over it covers the same place), the bare and see-through zones, the marks in view and those the clothes hide, how the hero feels about their body (self-conscious, at ease, modest or uninhibited, from the looks sheet) and the desire phrase; no number. Clothes come off with the usual clothing actions so the state stays true. **Tone option** (owner's setting, kept across games, default `explicit`): `veiled` (fade out), `sensual` (heat without an explicit description), `explicit`; set in the Clothes panel (adult heroes only) and by `Game.setTone`. The state `{tone, scene}` is in the snapshots, the export (`intimacy`, per-turn `before.intimacy`; corrupt state is rejected; older exports get a default). The other person's own state and consent belong to a later NPC module.
- Clothing C11: **validation tooling** (no change to the game). `src/validation-data.js` (the setup and 25 actions over clothing, money, marks and intimacy, with expectations), `src/validation.js` (scores a game export with the app's own parsers: usable footers, expected vocabulary used, ignored share, refusals by reason, scenes by a non-adult hero), a discreet **validation page** in the menu (sends the actions through the normal game flow, shows the scores live, collects the owner's verdicts and exports one JSON bundle or a Markdown report; `test/ui-validation.test.js`), `dev/c11-report.js` (the same report from a file; `test/c11-report.test.js`), `dev/simulate-month.js` (weeks of life through the real game with a flawless scripted AI) and `docs/C11-validation.md` (procedure, gates, decision table, simulation findings: no parameter changed). The run with the real model is the owner's.
- Clothing C8b: **ordering from home** (`Shop.onlineMode/deliveryFee/arrival/deliver/onlineBlock`, `CLOTHING_ONLINE`). By the web from 2000, from a mail-order catalogue between 1950 and 1999 (7 to 14 days), nothing before. The app offers the day's online stock (a kind of shop, `online`, never recognised from a place name) in the prompt only when the player's action talks about ordering (order, online, website, catalogue, delivery, parcel...); the parcels on the way are always told. The clothing action `order` with a sku charges the price plus a delivery fee (free over a threshold, scaled by the era) at once, cannot try on, and puts a parcel in `game.orders` (kept in the snapshots, the export `orders` and per-turn `before.orders`; malformed orders are dropped on import). The parcel arrives 2 to 5 days later (daytime) in the new container `c_parcel` ("parcels by the door", or the shopping bag or the floor when it is full), 12 % of the time one size off for what is bought unseen; the AI is told at the next turn. The Clothes panel lists the parcels on the way. Also fixed here: the money import rejected any ledger entry dated after 2001 (timestamps exceeded the integer cap), so a played game could not be re-imported. Left out: returns, refunds, cancelling an order.
