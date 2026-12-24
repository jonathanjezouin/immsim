# Purple's RPG Stories — project notes

Open-world text RPG generator for Perchance.

## Where things are

`main.pjs` holds only the settings, the Perchance plugins and the **prompts**.
`index.html` holds the UI and loads the code below, in this order. These are
plain scripts: functions are global, and can use the plugins and prompts of
`main.pjs` by bare name. **All of these files must be uploaded together.**

| File in `src/` | Content |
|---|---|
| `pftexteditor.bundle.js` | vendored text editor |
| `i18n.js` | interface texts, English / French |
| `bible-lang.js` | bible labels, dates and keywords in both languages |
| `core.js` | language, error reporting, small helpers |
| `fate.js` | Fate d20 |
| `story-drive.js` | "Living world" window: hidden threads, rules of the story; small notices |
| `storage.js` | story data format, saving, switching stories |
| `generation.js` | continue, regenerate, stop, suggestions, ratings |
| `summaries.js` | background summaries of long stories |
| `bible.js` | Story Bible pages, read cursors, change notices, creation of an empty page |
| `bible-reading.js` | how the bible follows the story: AI reports changes, the app checks and applies |
| `bible-trackers.js` | tracking list: what the bible follows in each story |
| `prompt-size.js` | what is sent to the AI: pages shortened to the scene, room left for the story |
| `bible-items.js` | clothes and objects: effects, moves, story prompt and d20 bonus |
| `bible-panel.js` | Story Bible panel, tabs, editor |
| `life.js` | life clock and HUD, prompts derived from the bible |
| `sim-catalog.js` | life simulation: closed lists (55 traits, aspirations, feelings, events) |
| `sim-custom.js` | life simulation: traits and categories created for one story, usual traits reworded |
| `sim-traits.js` | life simulation: screen of the trait catalogue, reserve of the player's traits |
| `sim.js` | life simulation: rules and arithmetic, no AI and no page |
| `sim-people.js` | life simulation: what people want, remember, grant or refuse |
| `sim-world.js` | life simulation: rules of the story, initiatives, events, hidden threads, world turn |
| `sim-places.js` | life simulation: places and belongings of the hero, journeys, works |
| `sim-budget.js` | life simulation: the two sums, dated income and expenses, jobs and classes |
| `sim-budget-cards.js` | life simulation: the same on the Life page, forms and corrections |
| `sim-skills.js` | life simulation: skills, from the rules to the card |
| `sim-crew.js` | life simulation: skills and needs followed for other people |
| `sim-body.js` | life simulation: height, weight, build, endurance, marks on the body |
| `sim-visible.js` | life simulation: what can be seen of clothes, jewels and marks |
| `sim-wear.js` | life simulation: sheets of clothes and objects, purchase, resale, looks |
| `sim-wardrobe.js` | life simulation: starting wardrobe, places where things are stored |
| `sim-free.js` | life simulation: scene, availability of body and mind, impossible actions |
| `sim-story.js` | life simulation: bible pages, readings, prompts, verdict before an action |
| `sim-pages.js` | life simulation: the first pages of a story, written together in one AI call |
| `sim-carry.js` | life simulation: what the hero has on them, in hand, pocket or bag |
| `sim-cards.js` | life simulation: bar under the story, Mind / Cast / Life / World cards, needs form |
| `import-export.js` | loading a story, import, export, shared links |
| `media-theme.js` | backgrounds, colours, settings window |

A value computed in `main.pjs` (`x = [...]`) may be frozen when read from `src/`:
read the page element instead. Older notes below may say "in `main.pjs`" for
code that now lives in `src/`. Tests: `node --test tests/*.test.js`.

## v2.25.0 — Fewer AI calls for the bible

- **First text**: `ensureSimPages()` (`src/sim-pages.js`) asks Life, Hero, World, Plot and Cast in one call
  (`=== PAGE ===` titles, `parseSimFirstPages`), then the wardrobe. Only Hero and Life are asked a second time.
  The `Sheet` line of a person (gender, closeness) feeds the draw of their traits and is not kept on the page.
- **Empty World, Plot, Cast**: filled by the usual reading (`isBiblePageFollowed`), never written again each turn.
- **Late pages**: `getNextBiblePassage()` needs two calls at most (long backlogs apart). Life never reads a passage twice.
  A page further on than the others is listed in `ahead`: only a quote from what it has not read is accepted.
- **One spinner**, on the Bible button, as long as `isBibleBusy()`. Badges wait for the end of the update.
- **Shorter prompts**: about 15 to 20 % less for a reading. The rules of an identity change are only sent once the hero is
  changing. Fields of `sim` without a fact are left out of the answer, except those marked ALWAYS.
- **Body page**: the bags are looked for once per list (`getSimBags`), not once per stored object.
- Calls and spinner are checked in `tests/bible-calls.test.js`.

## v2.24.0 — Budget and commitments

- **Two sums** on the Money line of the Life page: `compte 1 420 € ; liquide 80 €`. One sum when the world has no
  bank (`sim.banks === false`). `sim.banks` is asked once; the sum of an older story goes to the account.
- **Every movement goes through `moveSimMoney()`**: card first, then cash, unless told. The reading reports them in
  `sim.money`; purchases of objects stay in `sim.trades`. `takeSimMoneyMoves()` counts once what is told twice, and
  still accepts old-style `changes`. `sim.moves` = the last 30, which the player may correct or undo.
- **Dated sums** (`sim.dues`): `settleSimDues()` applies them in order when the clock moves, even over a long jump.
  Not enough money: unpaid, taken as soon as there is enough. `auto: false` = handed over in the story (`paid`).
- **Commitments** (`sim.jobs`, jobs and classes): `recordSimPresence()` only notes facts (present, late, absent,
  excused, not noted). A passage of a day or more counts as present unless told otherwise. **No threshold is coded**:
  `getSimBudgetPrompt()` gives the facts to the AI, which plays the person in charge; `boss` reports a decision only
  when it is narrated. A dismissal ends the salary; `endSimJob()` pays the days worked.
- **New lines wait** in `sim.asks` (Life page, "To accept"). What is refused is not proposed again (`sim.noLines`).
- **Mood**: unpaid or overdrawn −10, position at risk −5, three months of bills ahead +5. `sim.living` is gone.
- `changeSimByHand(change)` now gives `change(sim, values, data)`: `getNotebookDataForScope()` returns a copy, so the
  pages must be written in this `data`.

## v2.23.0 — One gauge: mood

Mood is the only gauge of the hero. Balance, fulfilment, willpower and availability are gone; the rules of
v2.9.0 and v2.17.0 about them no longer apply.

- **Mood = 50 + every bonus and malus of the moment** (`src/sim-mood.js`, `getSimMoodLines()`), 0 to 100.
  Lines last as long as they are true (needs, clothes, home, money, late duties, close ones: computed each time,
  never saved), fade (`sim.effects`: events, pain, efforts, rules) or stay for ever (accomplished aspiration, +10).
  A category never goes beyond 20 (`SIM_CAPPED`), needs, efforts, rules and aspirations excepted.
  `sim.mood` is only the last result: call `updateSimMood(sim, data)` before reading it.
- **Who decides**: the app computes; the AI names an event and picks a strength (`SIM_SIZES`) and a length
  (`SIM_LASTS`) in closed lists; the player may correct each line (`sim.fixes` for states, the effect itself else).
- **Efforts** (`SIM_EFFORTS`: 6, 10, 25, times the traits) are fading maluses, twice as fast asleep. They never
  bring mood below 20: too dear, the action is refused. From "hard" on, the player sees the price first.
  Dice: -2 below 20, -1 below 40, +1 from 65, +2 from 85.
- **Needs**: low at 25 %, very low at 10 %, with one malus each (`bad`, `worse`). Form reduced to seven fields, the
  others are folded. Shown on the Mind page; under the story, only those that lack.
- **Aspirations** have a criterion (`goal`), proposed by the AI and accepted by the player; money is checked by the app.
- **Rules** (`sim.rules`): "after this act, +3 for 3 h". Accepted once, applied the same way each time.
- **Followed items**: "Update the list" no longer applies anything by itself; everything waits under "To accept".
  A need or a mood rule may be corrected there.
- **Money**: `getSimMoneyLines()` (`src/sim-budget.js`, since v2.24.0).
- **Display** (`localStorage.simGaugeMode`): numbers or arrows.
- **Older stories** are converted when opened: traits, aspirations and needs are kept, recent causes go on fading.
- **Balance check**: `node tests/sim-days.js` (nine ways of life, 60 days).

## v2.22.0 — Clothes, places, nothing "unknown"

- **Clothes**: no state for the whole outfit any more. The old Condition line is still understood
  (`isRetiredTracker`) and removed by `tidySimPages()`; each garment has its own state, and Looks names the
  spoiled ones. Comfort (`renderSimComfort`, felt, acts on mood) is shown apart from Looks (seen) and from
  Freedom of movement (what the body can do).
- **On the hero**: pocket, else bag, else in hand (`fallback`), else beside them (`near`: heavy, or no sheet yet).
  Jeans and trousers always have pockets, unless the player unticks them (`noPockets`). Stored things are folded
  under "Elsewhere".
- **Marks**: zones written in French by the AI, older ones translated (`simZoneText`).
- **Places**: upkeep is a line like the others; below 45 a home weighs on the mood while the hero is awake there.
- **Unknown**: read a line to be shown with `lifeKnownValue()`. A missing weather is asked at each reading, without
  a quote. Weekdays follow the date (`BibleLang.fixWeekdays`), and the AI gets the coming days (`getLifeCalendar`).
- One ticked trait is enough to gain a hidden trait.

## v2.21.0 — Losing and gaining traits

- **Fighting a trait** (`simStruggleStep`): any catalogue trait can be fought. Overcome, it is simply gone
  (`SIM_FADES`); its opposite no longer takes its place. `sim.struggles` is `{from, stage, points, t}`.
- **Gaining one** (`drawSimGain`, Mind card): drawn among the traits the player ticks, hidden, and marked
  `hand` so that redoing a passage keeps it. A clash with a hidden trait is never shown.

## v2.20.0 — Trait catalogue

- **Own screen** (`src/sim-traits.js`), opened from the main page, the settings and the Mind card: every trait,
  usual or own, with search, wording, category, draw box, "give to". Creation by the AI or by hand.
- **Reworded usual traits**: `sim.traitEdits`. Read traits with `getSimTraits()` / `simTrait()`, not `SIM_TRAITS`.
  Earlier names (`was`) are still understood on the pages.
- **Saved with the story** (save, file, JSON) but kept by "Clear all"; the screen has its own reset. Every own
  trait also goes to a reserve (`localStorage.simTraitLibrary`), from which any story can take it.
- **Bar under the story**: mood, availability, willpower, body, needs. The temperature is next to the date:
  `scene.degrees` from the reading, else the Weather line (`getLifeTemperature`).
- `clearFateStatus()` takes a key of `i18n.js`, so its reason follows the language.

## v2.19.0 — Shorter prompts, faster cards

- **Pages in prompts** (`src/prompt-size.js`): `getCombinedStoryBibleText()` writes one line for each person out
  of the scene (cast of 5 or more), the last 10 finished events, and stored things by place. The pages
  themselves are never changed. The fate judge used to get the first 5000 characters, so it lost the last
  pages of a long story: it now gets these shortened pages, and if they are still too long each page is cut,
  none disappears (`max`).
- **Reading**: the lines of absent people are not sent (ids unchanged), labels already on the page have no
  model any more, except the player's trackers and rules. Object sheets, trait ids and profiles are asked only
  when the passage may need them (`mayBringNewThing`, `mayBringSomeoneNew`); what is missed is asked next time.
- **Summaries**: they start when the story AND the rest of the prompt fill the context (`getStoryTokenRoom`),
  and never touch the last 10 paragraphs.
- **Speed**: `getBibleItems()` and `normalizeForMatch()` keep their last answers.

## v2.18.0 — What is seen, other people's levels, own traits

- **Visibility** (`src/sim-visible.js`): `getSimSights()` gives each worn piece and each mark a state:
  visible, partly, almost (see-through), guess, outline, hidden. Computed zone by zone from the new sheet
  fields `layer` (0 skin to 3 coat) and `sheer` (0 to 2), the fit, and the words of the page (open, soaked,
  sleeves rolled up). Older sheets: guessed from the name. `seen` = forced by the player. Zones `face` and
  `neck` are new. Jewels and accessories: `zones` = where they are worn. A minor hero: only visible or
  hidden, nothing about underwear or intimate zones. Lace or underwear alone counts as bare skin in the looks.
- **Other people** (`src/sim-crew.js`): the player ticks the skills (`sim.npcSkills`) and needs (`need.npc`)
  to follow. A skill is a fixed level, estimated once (`profiles` in the reading, or `versusLevel` from the
  fate judge); an opponent's level goes against the d20. A need is never asked each turn: `getSimNpcNeed()`
  replays ordinary days from the last known level; `states` in the reading are facts that replace it.
  Trackers of the player: "also for the cast" makes a twin on the Cast page (`setTrackerForCast`).
- **Own traits** (`src/sim-custom.js`): several at once from one request, with categories. Use `getSimTraits()`
  and `getSimFamilies()`, never `SIM_TRAITS` alone. While a story is loaded its own traits are in
  `window.simCustomScope`. A category concerns everyone (`all`) or the people the reading says (`groups`).
  Deleting a trait removes it from the pages, the sheets and a cancelled reading.

## v2.17.1

- Pages in the order Mind, Body, Life, Cast, World, Plot (`getBibleQuickPages()`, and the icons in `index.html`).
- Body card: the condition of the outfit is shown under Worn; money is only on the Life card.

## v2.17.0 — Mind and body

- The Hero page is shown as **Mind** and the Outfit page as **Body**. The stored titles stay `<Hero>` and
  `<Outfit>`. Mind: mood, availability, willpower, traits, aspirations, skills, projects. Body: position,
  needs, build and marks, clothes, objects on the hero, stored objects. Both begin with `getSimIdentity()`:
  name, age, place, status, also when the page was written without a "Name:" line.
- Availability stays computed (`getSimFree`) and apart from mood; only the display joins them. The bar
  under the story has Mind, Body and the needs.
- **Inventory moved from the Hero page to the Outfit page.** Older stories are NOT converted: an
  Inventory left on the Hero page is plain text there, its objects no longer count as owned.
- **Where things are** (`src/sim-carry.js`): the place is written between brackets at the end of the line,
  "(hand)", "(coat pocket)", "(backpack)", "(belt)". `getSimCarried()` finds a plausible one when it is missing or
  impossible, without writing it. Pockets take bulk 0 only, bags all but bulk 3. What is in hand
  comes from `sim.scene`. `moveSimBagContents()` moves the content with a bag put down or taken back.
  Searching a bag in a hurry: -2 on the dice (`dig`). Garments have `pockets` (guessed from the name).

## v2.16.0 — A world that wants something

- **People** (`src/sim-people.js`): each has a secret goal, a limit and a lever, up to 8 memories of
  the hero, and the requests already refused. The fate judge only says what is asked, its size, what
  the person gains (`gain`), whether it crosses a line, and whether a new argument is brought (`fresh`);
  `simNegotiate()` decides. The same request with nothing new: refused without dice, and the person
  takes offence. A huge request gives a part or a delay first (`step`), conditions on a partial throw.
  New kinds: `bribe`, `convince`, `threat`; an honest person who is offered a bribe may report it.
  Someone who is not on the Cast page gets a character too (`passer`). An "easy" request still rolls.
  The answer is saved with the price of the action (`pending.talk`), recorded when the scene is read.
- **Initiatives and events** (`src/sim-world.js`): after each reading the app may choose one thing to
  happen next (`sim.move`): someone acts for a goal or a memory, a thread moves, or something small
  happens. Turns count as well as hours. The next reading says whether it was told and taken up;
  what is ignored becomes rarer (`taste`). Means follow the world: messages and calls, or letters.
- **Rules of the story** (`sim.charter`): supernatural, violence, scale, contact, pace, excluded
  themes. Deduced once, corrected by the player in the 🧭 window. `breaksSimCharter()` rejects what
  the AI invents against them.
- **Threads replace the ten-step Story Drive**: 1 to 3, only the next step is written, from what really
  happened. They may move without the hero, fail or die out. Old drives are converted when loaded.
- **World turn** (`runSimWorldTurn`): one more AI call, seldom (at the start, after a jump in time, when
  a thread waits for its next step, else every 15 turns). No answer: nothing breaks, tried again later.
  Its results go away with the reading they followed.
- **Places** (`src/sim-places.js`, World card): house, ship, shop, garden, mount, with comfort, storage,
  security, space, upkeep and equipment. They act on sleep, mood, visits, break-ins, breakdowns, dice
  and practice. A mobile place travels with the clock. **Works** are priced by the AI, paid once, then
  done in sessions told by the story, or by others after some days; the effect comes at the end.
- Tests switch all of this off with `eventAt: 9e15`.

## v2.15.0 — Own traits and removed people

- A trait written in the player's own words gets the list of the traits it contradicts (`sim.own`):
  asked once in the usual reading (`opposites`), shown and corrected on the card. The word wins over
  the traits it contradicts, unless one of them is written after it. A hidden one is drawn again.
- 🗑 on the Cast card removes someone (`sim.removed`): the AI cannot add them again; a button at the
  bottom of the page puts them back with their sheet.

## v2.14.1 — Incompatible traits

- One rule, `simTraitsClash()` (`src/sim-catalog.js`): opposites, a flaw and what replaces it, and
  a short list of contradictory pairs. It is used by the start menu, the draws, the pages and the end
  of a struggle. Someone's front (`frontOf`) stays an opposite on purpose.
- On a page, the trait written last wins and the player is told. Older stories are repaired.
- A trait beaten by a struggle no longer comes back from the page.

## v2.14.0 — Wardrobe and places

- **Wardrobe** (`src/sim-wardrobe.js`): written once, after the Hero, Life and World pages: 15 to
  30 pieces with their sheets and up to 6 important objects, worn, carried (Inventory of the Hero
  page) or stored. One line per piece, so a cut answer is usable; the rest is asked once.
  A story begun before gets a button "Complete the wardrobe", once (`sim.wardrobe`).
- **Places**: a stored object ends with its place between brackets. The reading reports the
  places at hand at the end (`scene.near`) and during the passage (`reached`). Anything stored
  elsewhere cannot be put on, taken or used (reading, story prompt and fate judge).
  Without a place, or before the first scene is known, nothing is blocked.
- An object that is already owned and "added" again is moved instead of written twice.

## v2.13.0 — The story waits for the bible, and a cancelled text is cancelled everywhere

- **No submission while the bible is written or read** (`isBibleBusy`, `updateStorySubmitLock`):
  the button waits, what the player types stays. Regenerate and Delete stay possible: they drop
  the running work. An AI silent for 90 s is given up; its passage is read with the next one.
- **World and Plot are created too**; missing pages are all written at the same time.
- **Pages written after a passage belong to its reading**: regenerating or deleting that passage
  takes them back, and the drawn hero with them, unless the player has edited the page since.
- **Delete last**: "undo" restores the pages exactly, without the AI. Without undo, the text that
  remains but was in the cancelled reading is read again when the undo button goes away.
- **Story Drive**: a step judged done remembers where the story was (`at`); removing that text
  makes it the current step again.

## v2.12.0 — The bible is always followed and always sent

- The checkboxes "Auto-update" and "Send to AI" are gone: every page that has text is read after
  each passage, in one call, and a page the passage does not concern stays as it is.
- Older story with an unticked page: at most the last 9000 characters are caught up
  (`startReadingOldBiblePages`). The saved flags remain, always on.

## v2.11.0 — Body, clothes, purchases, looks, availability

- **Always on**: no switch any more. An older story is converted once when opened
  (`legacy`, `convertOldSimStory`). The Outfit page is always read, like Hero, Cast and Life.
- **Body** (`sim.body`): height, fat, muscle, endurance; weight is computed. Numbers for height
  and weight, words for the rest. The reading reports unusual meals and training; without news,
  nothing moves but training that is lost. Not human or under 18 = `plain`: no build, no parts.
- **Marks** (`sim.marks`): tattoos, piercings, wounds, hair, makeup; they heal, fade or grow out.
- The Hero page has the lines Body and Marks, written by the app and editable by the player.
- **Sheets** (`sim.things`, by object name): zones hidden, fit, occasions, warmth, comfort,
  hindrance, bulk, quality, brand, price. Filled once by the reading, corrected on the card.
- **Trades**: `prepareSimTrades` runs before `applyBibleReading`. An object enters the pages only
  with a source told by the story (not by the player's own line) and enough money; the app moves
  the money once. What is refused goes to `sim.denied`, so that the next text corrects it.
- **Looks** (`getSimLooks`): suitability, bare skin beyond what the place accepts, harmony,
  condition, fit against the body. Felt once per scene, through traits (`SIM_LOOK_TRAITS`).
  Seven new traits. Other people have a taste, always the same for one name.
- Under 18 (age or words of the look line, else of the overview): no remark on parts of the body
  or attractiveness. Attraction is only between adults, in every story.
- **Availability** (`getSimFree`): scene reported at the end of each passage (place, eyes,
  position, hands, load, bonds, drunkenness, pain, worry) + clothes, needs, mood. The fate judge
  says what the action requires; full hands, bonds, no money or a missing object stop it.

## v2.10.0 — Skills: learn, practise, forget

`src/sim-skills.js`.

- A skill = `hours` learned (half is never lost) + `form` (rusts in weeks, returns in a few
  hours). Nothing ticks: `getSimSkillState(skill, t)` computes both from the last practice.
- The reading reports `practice` (skill, minutes, how, quote); the app computes the progress:
  each hour teaches less, 4 useful hours a day, a teacher or a real test helps, traits and mood
  count, relearning is three times faster. A new skill joins by itself.
- The Hero page has one line written by the app, `Compétences : Cuisine (correct) ; Piano
  (solide, rouillé)`. The player may edit it; old `Cuisine 2` lines are converted.
- The fate judge names the `skill` used, the app adds -1 to +5.
- `rev` counts the player's own changes: cancelling a reading never undoes them.

## v2.9.1 — Clearer hero, firmer point of view

- Trait names describe the person and agree with their gender (`"Prudent|Prudente"` in the
  catalogue; `hero.gender` / `npc.gender`: f, m, x or unknown). Older names are still read.
- The point of view (first / second / third person) is `getPerspectiveRule()`, always the
  last line before the text to write; it is no longer in the prompts of `main.pjs`.
- With the simulation on, the life prompt no longer repeats what the pages already say.

## v2.9.0 — Life simulation

The app computes and decides; the AI only spots facts (with a quote) and narrates.
Always on since v2.11.0. Everything is
saved with the story as `lifeSim` (`normalizeLifeSim`).

- **Traits** come from a closed list; the AI answers with ids. Hero: 3 known + 2 hidden,
  1 known aspiration (may be an illusion) + 1 hidden (v2.9.2; older stories keep their 3). People of the Cast page: drawn
  by the app, hidden, except what the scene shows. Secrets are never on a page: `?` there.
  Writing a trait of the list on a Traits line makes it known; erasing it forgets it.
  Clues with quotes: hidden, suspected, found (3 different moments; a flaw needs trust).
- **Needs** belong to the player: none by default, no template, never created by the AI.
  Their speeds, thresholds and effects are in the form of the Hero card; their levels are
  on the Needs line of the Hero page. Needs never act on each other, only through mood.
- **Mood** (hours) goes back toward **balance** (weeks), lifted by **fulfilment** (months).
  Repeated pleasures fade, bad things weigh less and less near the bottom. Each move keeps
  its cause; a cause due to a hidden trait reads "something else weighs on you".
- **Willpower** pays for hard actions. Too little left: give up, go half-heartedly or force
  oneself. The price is `pending` until the scene is read. Regenerating keeps the verdict.
- **Reading**: hero, cast and life are always followed; a turn always takes some minutes
  (`SIM_MINUTES`). Extra `sim` field in the answer: `getSimReadingPart`, `applySimReading`.
  `lastBibleReading.sim` holds the state before it, so a cancelled reading restores it.
- **World**: refusals by trust, fronts, unplanned events drawn by the app, short texts.
- **Balance check**: `node tests/sim-days.js` plays 60 days of eight ways of life; after a
  change of the numbers in `sim.js`, no simple recipe may win and each must stay playable.

## UI language — English (default) / Français (post-v1.9.0)

App-global setting (`localStorage.uiLanguage`, default `en`; not per-story, not
in save files), chosen in Story Settings → **Interface language**. All UI
chrome is translated via `src/i18n.js` (`window.__uiT`, wrapped as `uiT()` in
`main.pjs`): static HTML uses `data-i18n` / `data-i18n-html` / `-ph` / `-title`
/ `-aria` attributes applied on the (emulated) `DOMContentLoaded`; JS-rendered
strings (Fate status, Life HUD, Story Drive modal/HUD/notices, suggestions,
confirms/alerts, bible placeholders) call `uiT(key, params)` at render time.
`refreshUiLanguageDynamicTexts()` re-renders dynamic texts after a switch.

**Change gate:** the select is disabled unless *everything* is empty —
overview, story text, "what happens next", story-arc instruction, every bible
tab (including unsaved editor text), shared intro and Story Drive
(`isCurrentStoryEmptyForUiLanguage`, re-checked on input and on modal open).
Attempting a switch while locked reverts + explains. **🧹 Clear All** (same
section, enabled only when locked) confirms, then loads a blank story while
preserving settings (perspective/difficulty/style/length/custom style,
welcome flag, bible auto-update flags), clears the Drive/Fate state and
re-saves — after which the language can be switched.

**Always English (internal only, never shown):** bible tab ids (`<Hero>` …),
Fate/Drive/summary JSON keys, stop sequences and `SUMMARY^` markers. The Story
Bible itself is fully French in French mode, see v2.5.0 below. Since v2.0.0 there are **two full story-generation
prompts** (`sharedInstructionPrefix` / `sharedInstructionPrefixFr` + matching
task prompts, opening and inline texts, and language-aware Life/Becoming/Drive/
difficulty builders), selected by UI language — French prose is produced by a
French prompt, not by an English prompt + language lock (the old leak-word
safety net was reduced to a micro-fix for the invented pseudo-word « owné »), as are the auto-generated story title, the Fate judge
reasons, Story Drive step values and "ideas" suggestions (JSON keys stay
English). The opening paragraph's forced first word is localized too (Je/Tu;
third person is left empty so the model picks il/elle).
Since **v2.2.0** the same dedicated-prompt treatment covers summaries, style
instructions, the Fate judge, Story Drive, ideas and the auto title. The
bible reading prompt has both languages; its JSON keys stay English.

To add a language: add a locale to `UI_I18N` in `src/i18n.js`, its bible
vocabulary in `src/bible-lang.js`, add the
`<option>`, and extend `getUiLanguage()`/`onUiLanguageSelectChange` (currently
`fr` vs `en` only).

## v2.8.1 — Error fix: src/ scripts can now see main.pjs names

Reported: the app threw errors on load (`codeDebug is not defined`,
`kv is not defined`, `storySoFarEl is not defined`, `icon is not defined`, …)
and the story editor never appeared. Cause: external classic scripts in
`src/` do **not** get Perchance's inline-script scope proxy, so bare
`main.pjs` names (`codeDebug`, `kv`, `ai`, `icon`, `roll`, the `*_KEY`
constants and the prompt lists) are undefined there — they only exist as
`root.<name>`. The first throw (`codeDebug` inside
`getStoryTextStyleRules()`) happened while creating the story editor, so
`storySoFarEl` was never created and every later use failed too.

- **Bridge** (first script in `index.html`, re-run at the top of
  `src/core.js`): copies the `main.pjs` names listed above from `root`
  onto `window`, so the existing bare calls throughout `src/` work
  unchanged. Idempotent and quiet if `root` is not ready yet.
  A new `main.pjs` name used in `src/` must be added to its list:
  `tests/pjs-bridge.test.js` fails otherwise.
- **Editor creation is now failure-proof**: a theme/rules error can no
  longer stop it; a plain textarea is guaranteed as fallback and the
  placeholder is always replaced.
- The Tab-to-continue button block guards `.view.scrollDOM` /
  `.caret.observe` (absent on the textarea fallback).
- `src/core.js` reads `window.storySoFarEl` in the language gate and the
  dynamic-text refresh (bare `storySoFarEl?.` still throws when the
  variable itself does not exist).
- Fixed the Fate dice button showing the literal text "undefined" on
  story load (`src/import-export.js`): string concatenation bound tighter
  than `||`, so an unset `localStorage.dieRoll` was concatenated as the
  text "undefined" instead of falling back to just the icon.
- Note: `src/ai.js`, `src/clock.js`, `src/game.js`, `src/prompts.js` and
  `src/ui.js` are NOT loaded by `index.html` (leftovers from a different
  app). They are untouched; delete them if you no longer need them.

## v2.8.0 — Proposals, clothes and objects with effects

- **Proposals**: only made when the player presses "Propose" in the Track window (since
  v2.9.0 nothing is proposed by itself). They wait there until accepted or refused; a
  refused name is not proposed again. Saved as `trackerSuggestions` `{pending, refused}`.
- **Objects** (`src/bible-items.js`, type `item`: Wearing now, Stored, Inventory and the
  player's own lists): one line per object, `Cape : usée ; Discrétion +2`. Older
  one-line outfits still work and open into a list when an object moves.
- The reading reports `moves` (put on, take off, lose): the app moves the whole line, so
  its details are never retyped.
- Numeric effects (max +/-5): the AI may write them only where the "numeric effects"
  option of the tracker is on, with a quote about the object. The player always can.
- The fate judge only names the effects that apply; the app adds them to the d20. Worn
  and carried objects count, stored ones do not.
- `getItemsPrompt()` (main.pjs) tells the story what is worn, and that its suitability
  depends on place, weather and occasion.

## v2.7.0 — Tracking list: free choice, strict updates

`src/bible-trackers.js`, « Suivi » / "Track" button. Each story has its own list
(`bibleTrackers`, saved with it). A tracker = page + label + type + optional rule;
its value stays a normal line of the page.

- The usual fields are trackers too (`BIBLE_BASE_TRACKERS`) and can only be paused.
  Paused: line kept, never changed by the AI nor by the clock. Name and Clock are
  always kept.
- Types: text, list, gauge (0-100 %, optional change per day), level (+/-1 per
  report), amount. For numbers the AI reports a difference (`changes`), the app computes;
  gauges and levels cannot be edited as text. Skills use one level line:
  `Compétences : Cuisine 2 ; Épée 4`.
- The reading refuses anything paused or with a label outside the list. World
  and Plot entries, and items under a followed list, are free.
- Filled by a sentence (AI call, validated by the app) or by hand. On <Cast> a tracker
  gives one line per person.
- Older stories: labels the player wrote on Hero, Cast, Outfit and Life join the
  list by themselves (`auto`), pages are not modified.
- `bibleSectionFormat()` = usual labels (`bibleSectionBaseFormat`) adapted to the list.

## v2.6.0 — The bible follows the story strictly

Pages used to be rewritten whole by the AI, after a triage call. Results varied,
lines vanished, the clock went backwards, and passages were read twice or skipped.
Notes on older versions below about triage, rewinding cursors or reverting
updates no longer apply. Now (`src/bible-reading.js`):

- **One AI call per turn** reads the unread passage (the player's action included)
  and returns JSON: elapsed time, small line edits, new lines. Lines are numbered
  (`L5`), so lines written by the player are followed too, whatever their label.
- **The app applies.** Each change needs a quote found in the passage. Refused:
  clock edits, unknown or ambiguous text, duplicate people or labels. Refusals are
  listed in the browser console. Everything not reported stays identical.
- **Time**: the AI gives a duration or an arrival hour; `moveBibleClock` computes the
  clock, needs in %, ended statuses and overdue duties (same code as the buttons).
  A jump of more than a day needs a quote.
- **Each passage is read once.** A backlog is read in parts of 9000 chars, 4 calls
  per turn at most; the rest waits. No usable answer (2 tries): passage stays unread.
- **`lastBibleReading`** (saved as `bibleLastReading`) keeps the pages before/after.
  Refresh, regenerate and delete-paragraph first cancel that reading, line by line,
  keeping the player's own edits. Only the latest reading can be cancelled.
- The next story generation waits for the reading (30 s at most).
- `bibleAutoUpdatePrompt` is only used to create an empty page (Generate button).

## v2.5.0 — Story Bible fully in French

French bibles used to mix French values with English labels, dates and keywords
(`Status: Ivre (until Tue 3 Jun…)`), because the parsers only read English and
the French prompt had to demand it. Notes on older versions below that say
"labels stay English" no longer apply.

- `src/bible-lang.js` owns the vocabulary (`LABELS_FR`), dates and clock ticks.
  **Reading is always bilingual**; a tick keeps the language of the line.
- In French mode the prompts ask for French only, and `localizeBibleText()`
  converts any English label/date/keyword left in an AI answer, in existing
  content before it is sent to the AI, and in an older French story on opening.
  Stories written in English are not altered on opening.
- The page dropdown shows translated names; code uses `getActiveBibleTitle()`,
  never the dropdown text.
- Fixed: the bible text cache could send the story AI an outdated bible after an
  update. The cache is gone (it only saved a string join).
- Tests: `node --test tests/*.test.js` (runs the real `main.pjs` functions).

### Cleanup after v2.5.0 (no behaviour change)

Removed unused functions, globals and commented-out code. Bible pages are listed
once (`getBibleSectionTitles()`), as are the auto-update checkbox fields
(`getBibleAutoFields()`), tab switching (`switchNotepadTab()`) and the end of a
manual/automatic generation (`saveGeneratedBibleTab()`, `finishBibleGeneration()`).
Kept on purpose although nothing calls them: `runObserver`, `commentChannels`,
`defaultCommentOptions` (holds the banned users list).

### Errors are no longer hidden

Errors the app survives go through `logIgnoredError(e, "functionName")`: shown
once in the browser console, counted in `window.ignoredErrors`. A silent catch
must contain a comment saying why the failure is expected (checked by a test).

## v2.4.0 — Core Traits for NPCs (<Cast>)

Requested from v2.3.0: NPCs had no equivalent of the Hero's core `Traits:`
line — a Cast entry recorded relation/want (and optional group/stance), so
an NPC's disposition lived only in prose memory. `<Cast>` now gains an
**optional `Traits:` line per person** (between `Look:` and
`Relation / want:` in `bibleSectionFormat`, EN + FR mirrors):

```
Name: Maya
  Status: active
  Look: tall, scarred cheek
  Traits: Brave; stubborn
  Relation / want: friend; wants to earn back trust
```

- **Shown-only, slow core** (same semantics as Hero Traits, via the Cast
  branch of `bibleBecomingInstruction`): add Traits only when the overview
  or story shows a core disposition — repeated behaviour/words/choices or
  an explicit description — as one short semicolon line. Omit the line
  entirely when nothing is shown (never `none`); one brave act, angry
  outburst, kind gesture or nervous moment is a moment, not a trait, and
  must not add/rewrite Traits. Existing traits are preserved unless
  repeated evidence over time or an explicit identity-shattering event
  contradicts them; never invent traits for absent/inactive/merely-
  mentioned people or infer them from role/faction/name/look/stance, and
  keep a person's Traits when they go inactive. Traits ≠ relation/want,
  mood, stance toward the hero's change, or group role — each lives in its
  own clause; a person's Traits live only in their own `<Cast>` entry,
  never inferred from their group in `<World>` (rule 3 of both bible
  auto-update prompts). NPCs still never get Becoming/Pull/Tastes.
- **Story generation** (`getNpcTraitsPrompt()`, after
  `getBecomingPrompt()` in both shared prefixes and the opening
  instruction): `parseCastTraits` best-effort extracts `Traits:` lines
  (dedicated line, bare-heading blocks, and the one-line entry form;
  `none`/empty skipped, deduped, capped at 12) and lists them for the
  story AI to play silently through behaviour/word choice/choices —
  dispositions, not costumes (a brave NPC still hesitates), never
  announced as labels, only for present NPCs where it naturally surfaces.
  No traits recorded anywhere ⇒ `""`, so untouched stories are unchanged.
  The triage judge owns Cast trait establishment/changes (repeated
  evidence only), and the Fate judge's bible blurb now names hero *and*
  NPC core traits.
- French mirror throughout: `Traits:` label and protocol stay English,
  values are French (`Traits: Courageux ; têtu`); Cast placeholder and
  quick-bar title updated in both languages. No storage change — traits
  live in the existing Cast tab text, so old saves and bible cursors are
  unaffected; existing entries gain Traits only when a later update shows
  a core disposition (or the user writes the line themselves).
- Version → v2.4.0. Verified by `scratch/test-npc-traits-v24.js`
  (parser forms, EN/FR format/rules/prompts, empty gating, shared-prefix
  integration) plus the v2.2/v2.3 regression suites.

## v2.3.0 — Bible update cursors replace in-text `<update_marker_*>`

Reported from v2.2.0: errors when clicking the empty-looking lines at the top
of the story editor. Cause: each bible section's update marker lived **inside
the story text** (`<update_marker_hero>` …), hidden with `display:none`.
A marker alone on a line (seeded at the top of a new story) rendered as a
fully hidden line; clicking it made CodeMirror/pftexteditor throw an uncaught
"Script error." The markers also mutated the story constantly (inserted/moved
before every generation, stripped for prompts, moved to the end on every bible
update), leaked into saves/exports, and broke whenever text around them was
edited, regenerated, deleted or summary-spliced.

Replaced with **per-section cursors kept in the story data**
(`bibleCursors`, sibling of `storyDrive`):

```js
{ "<Hero>": {offset, anchor, len}, … }   // one entry per bible section
```

- `offset` = chars of `storySoFar` that section has consumed; `anchor` = the
  last ≤120 chars ending at `offset`; `len` = story length at consumption.
  Delta for an updater = `storySoFar.slice(resolvedOffset)`, capped as before
  (`capNewEventsForBible`, ≤40 paragraphs / 9000 chars).
- `resolveBibleCursor` tolerates drift: exact anchor at `offset`, else the
  anchor (or its 60/30/12-char tail) nearest the expected position — so user
  edits, summary insertions, dash sweeps and renormalisation before the cursor
  are absorbed. Anchor entirely gone (history rewritten, tail deleted) ⇒
  offset 0 = re-read the capped recent story: safe, only costs tokens.
- A section's cursor advances to the end of the **snapshot its delta was read
  from**, and only after a successful generation (auto-update and manual
  Generate; regenerations reuse the cached delta and advance nothing). On
  error/stop the delta stays unconsumed — previously the marker moved *before*
  the AI call, so a failed update silently lost its events.
- The old pre-generation marker shuffle (seed/move marker to just before the
  last paragraph) is now `rewindBibleCursorBeforeLastParagraph`: pure
  bookkeeping, same semantics (the last paragraph is re-fed as startWith, so
  its final form is in the next delta), zero text mutation. The marker
  re-insert/remove dance in `getPreprocessedStoryText` and the marker chunk
  fusion in `continueStory` are deleted.
- **Legacy migration** (`migrateLegacyBibleMarkers`, run inside
  `normalizeStoryData`): loaded pre-v2.3.0 saves have every `<update_marker_*>`
  stripped from `storySoFar` (leftover blank-line runs collapsed, ends
  trimmed) and each marker's position (last occurrence per section, as the old
  `lastIndexOf` delta) converted to a cursor in the cleaned text. Idempotent;
  current-format data is untouched. Old exports also still open: their markers
  migrate the same way on import.
- Regen/Delete-last-paragraph roll cursors back with the text: a cursor
  snapshot is taken alongside `storyTextBeforeLastGeneration` and restored by
  `regenerateLast` (its no-snapshot branch rewinds before dropping the
  paragraph); `deleteLastParagraph` snapshots cursors for undo and clamps
  cursors that pointed into the dropped tail to the new end. Typing in the
  story editor clears the regen cursor snapshot, like the text snapshot.
- `bibleCursors` plumbing: `normalizeStoryData`, both story-data collectors
  (storage + export file; the export's value is rebased to its trimmed text),
  `loadChatDataIntoInputAreas`, Clear All / blank stories ({}). The
  `display:none` text-style rule is gone (any `<…>` a user/AI writes is just
  dimmed and stays clickable); `stripBibleUpdateMarkers` remains only as a
  prompt safety net for stray literals. `getCombinedStoryBibleText(true)` no
  longer returns a `marker` field.
- Defensive local patch to the vendored editor (`src/pftexteditor.bundle.js`):
  the caret observer's `getObservation()` now guards `coordsAtPos()` returning
  null/throwing and a missing first `.cm-line`, instead of letting it escape
  a MutationObserver as an uncaught error on empty-line clicks.

## v2.2.0 — French Story Bible + dedicated French prompts everywhere visible

Requested from v2.1.0: with Français selected, the Story Bible (and the story
prompt) still came out in English. Story generation already had full French
prompts since v2.0.0; the Bible updater did not. Now, selected by
`getUiLanguage()` exactly like the story prompts, with the English originals
byte-untouched:

- **Bible:** `bibleAutoUpdatePromptFr` (full mirror: LANGUE rule, rules 1–6,
  Life rules, guidelines, task) via `getBibleAutoUpdatePrompt()`, wired into
  BOTH `autoUpdateBibleSection` and manual `generateBibleSection`.
  `bibleTimeTickInstruction`, `bibleBecomingInstruction` and
  `bibleSectionFormat` have French branches. Policy: **values in French,
  protocol in English** — labels (`Clock:`/`Needs:`/`Status:`/`Becoming:`/
  `Pull / friction:`/`Tastes:`/`Done:`/`Open:`/…), canonical
  `Energy/Food/Hygiene` need names, EN stored dates (`Tue 3 Jun 2026, 14:00`
  in Clock/`until`/`due`) and `until/due/(overdue)/(Xh left)/none` tokens are
  reproduced verbatim because `lifeLineValue`, `parseLifeClock`,
  `parseBibleDateTimeText`, `tickStatusValue`/`tickDutiesValue` and the HUD
  parse them. Rule 5 gains one exception: an older English section is returned
  translated (same facts/lines/labels) instead of word-for-word English, so
  existing French stories migrate section by section when next rewritten —
  nothing is translated retroactively on its own, and the v2.1.0
  identical-text write gate / triage / unseen notices work unchanged.
- **Remaining visible-output prompts** get dedicated French variants (JSON
  keys, stop sequences and marker protocols unchanged): Fate judge
  (`buildFateJudgeInstruction` FR + localized fallback reasons and difficulty
  shift labels), Story Drive generation (`buildStoryDriveInstruction` FR) and
  completion judge (+ FR fallback evidence), ideas
  (`whatHappensNextInstructionFr`), summaries (`summaryPromptInstructionFr`,
  repetition-fix instruction, startWith tail; `>>> FULL TEXT`/`>>> SUMMARY`
  markers and `no_repetition` token stay English), auto title (French
  instruction; internal `Story Name:` startWith/strip unchanged).
- **English fragments inside French story prompts removed:**
  `styleInstructionsFr` (was: English style text verbatim),
  French combined-bible block header/titles in `getCombinedStoryBibleText`
  (with a `bibleCacheLang` guard so a cached block can't leak across a
  language switch), `Résumé (événements précédents) :` for the `SUMMARY^`
  prompt label, and French clock-tick notes (`applyLifeClockTick`/
  `advanceLifeClock`).
- **Deterministic parsers accept French additively:** `tickNeedsValue`
  (`énergie/faim/nourriture/hygiène/propreté/lavé…`), `lifeWeatherEmoji`
  (`pluie/neige/brouillard/vent/soleil/couvert/orage…`), and `aucun` wherever
  `none` is checked. English values tick exactly as before.
- The internal bible-triage judge stays English in both languages on purpose:
  it emits only parsed JSON titles (its `reason` is log-only), so there is no
  user-visible text to localize and no reason to risk judge drift.
- The old EN-instruction + `*.langLine` value-localization keys remain in
  `src/i18n.js` as harmless fallbacks (the English builders only run in
  English mode now, where those lines are empty).
- Language-gate hints updated (menus + newly generated story/bible text follow
  the language; protocol labels stay English). Version → v2.2.0.

## v2.1.0 — Bible updates only when needed + unseen-change notices

Requested from v2.0.0: the bible should update only when needed (guided by the
AI answer/storytelling), and an updated item's icon should notice it with the
changes highlighted until the page is opened. Coherent, and built like the
existing Fate/Drive judges (AI judges, code applies deterministically):

- **One triage judge per generation** (`planBibleAutoUpdates`, strict JSON,
  `parseBibleTriageJson`): after the prose is written, a single small AI call
  reads ONLY the just-generated passage plus a compact digest of each
  auto-checked, non-empty section, and plans which sections it truly touches
  (new/changed fact in that section's ownership — mere mentions don't count;
  `<Life>` only when a real time boundary is crossed — hours, a scene break,
  sleep, a new day; mere minutes in one scene are skipped and accumulate via
  the kept marker — or money/duties/weather move). Only planned
  sections run their full updater, serialized on `bibleAutoUpdateChain`.
  Skipped sections keep their `<update_marker_*>`, so their delta is still
  available next turn — skipping loses nothing. Unreadable judge answer →
  fall back to updating all auto-checked sections (old behaviour).
- **Identical-text write gate** (`applyBibleTabContent`, used by both the auto
  updater and manual Generate/Regenerate): if the AI returns the section
  unchanged (trimmed equality), nothing is written — no content rewrite, no
  `lastEditedTime` bump, no revert snapshot — plus prompt rule 5 now demands
  a word-for-word identical return (no rewording "improvements").
- **Unseen tracking**: a real change computes its changed lines (LCS line
  diff, `getBibleChangedLines`) and stores them on the tab
  (`unseenLines`/`unseenAt`, preserved by `normalizeNotebookData` and saved
  with the story). The quick-bar icon gets a pulsing count badge (1–9, `9+`),
  an accent border and a "• updated" title suffix; the Bible label button
  shows an aggregate dot. The deterministic Life-clock tick
  (`advanceLifeClock`) records its changes the same way; reverting an auto
  update clears the notice.
- **Open clears the notice, highlights for that viewing**: opening a page
  clears its badge immediately, but the changed lines stay highlighted in
  the editor (whole-line text-style rules) with a "● N changed line(s)"
  notice in the panel. Highlights (and the notice) clear when the panel
  closes, when switching to another page, or when the text is first edited —
  by then the change has been seen. A manual Generate while viewing
  highlights its changes live instead of setting a notice. Empty sections
  stay manual-only (Generate button), as before.

## v2.0.0 — Dual-language story prompts + Writing Style restored

- **Two story prompts, switched by UI language.** `sharedInstructionPrefixFr`,
  `consequencesOfActionTaskInstructionFr`, `continueWithoutActionTaskInstructionFr`,
  the French opening/inline texts, and language-aware `getLifeRhythmPrompt` /
  `getBecomingPrompt` / `buildStoryDrivePrompt` / `getDifficultyModifiers` /
  `getStoryPrefixData` / `getSelectedWritingStyleInstruction` /
  `getExtraSharedInstructionPrefixStuff` are used when French is selected; the
  English originals are untouched otherwise. Only the *instruction prose* is
  translated — bible content, protocol labels/tokens, JSON keys and stop
  sequences (`# Ambient Outro`, inline `\n\n`, opening `\n`) stay byte-identical.
  Replaces the v1.9.x English-prompt + LANGUAGE LOCK + leak-word safety net,
  except a micro-fix for the invented pseudo-word « owné » (still occasionally
  produced in openings despite the French prompt; see `onFinish`).
- **Writing Style is a real settings choice** (Story Settings): **Novel Style
  (Default)**, **None** (new — injects no style line anywhere), Custom (+ its
  response/instruction fields), and Descriptive, Epistolary, Gothic,
  Journalistic, Local (Learned), Minimalistic, Modernist, Naturalist, Poetic,
  Realist, Romantic, Satirical, Stream of Consciousness, Wonderous. Sent via
  `getSelectedWritingStyleInstruction()` on every story path (opening / plain
  Continue / consequences / inline). (Fixed a `value_l` typo that had silently
  broken the Realist option.)
- Version label bumped to v2.0.0.

## v1.9.0 — Settings cleanup: only Perspective / Difficulty / Style / Length

The Story Settings modal now contains just four controls (plus the Custom
Writing Style fields that belong to Writing Style):

- **Perspective** — unchanged options, but **First Person is the default**
  (HTML `selected` + `loadChatDataIntoInputAreas` fallback). An existing
  story's saved perspective is still honoured when it is loaded.
- **Difficulty** — unchanged options, but **Realistic is the default**
  (same two places). A saved `""` (old 🌱 Default) now loads as Realistic;
  an explicit saved choice is kept.
- **Writing Style / Writing Length** — the selected style is sent on every
  story path (opening, plain Continue, action consequences, inline) via
  `getSelectedWritingStyleInstruction()`, including **Novel Style (Default)**
  (`styleInstructions.default`: clear, balanced, engaging novelistic style).
  Previously that default bullet existed in the list/UI but was skipped by
  `getStoryPrefixData`, and the opening/plain-Continue paths sent no style.

Removed from the menu (UI + dedicated code; fixed behaviour is the old
default, and the storage fields stay in `normalizeStoryData`/collectors with
fixed values so old saves and imports load cleanly and migrate):

- **Genre / Sub-genre** (+ custom inputs, `storyGenres`/`populateGenres`/
  `genreInstructions`) — no genre lines are sent anymore; put genre in the
  Overview/bible as before.
- **Game Mode** (Story/Game) — see below; button is always "Continue Story".
- **Fate Rolls toggle** — fate rolls are simply always on:
  `isFateEnabled()` returns `true`, the d20 button is always visible.
- **Naming Conventions** — the prompt line is gone (default naming).
- **Formatting (allow dashes)** — em/en-dash cleanup in `onFinish` is now
  unconditional (still gated on the welcome being completed, as before).
- **Global Settings** (save-file timestamp/suffix, welcome-reset link) —
  "Save story" always uses the `pfstory` suffix + timestamp, the old defaults.

### What Game Mode meant in v1.8.0 (asked by the user)

Almost nothing — it had no mechanics of its own:

- Its only prompt effect was one line in
  `getExtraInstructionsForConsequencesOfAction` ("sometimes note any
  interactable objects/items/exits… in typical text game style") — and the
  identical advice is *already* an unconditional tip in
  `sharedInstructionPrefix`, so Story mode got it too.
- Its only other effect was cosmetic: the generate button read
  "Continue Game" instead of "Continue Story".
- Fate rolls, difficulty shifts, bible updates and Story Drive behaved
  identically in both modes. Removing it therefore only loses the button
  rename.

## v1.8.0 — Becoming: identity change inside <Hero> (no new tab)

Identity change (normal → sportive/edgy/whatever, joining or leaving a
group, shifting tastes/habits) can be a story's main theme or barely
present — so it lives in optional lines, never a new bible page:

| Hero line (omit unless established) | Owns |
|---|---|
| `Becoming:` | direction in the hero's words; stage; private/public + known-to; competence |
| `Pull / friction:` | pull (curiosity, envy, attraction, boredom…) vs friction (shame at being seen trying/being bad, mockery, betraying an old group, gatekeeping, time/money/body cost) |
| `Tastes:` | now / drifting from / curious about / still likes privately |

- **Four asynchronous clocks** (want/taste, do/competence+habit, show/
  presentation, belong/recognition): claiming ≠ competence ≠ belonging ≠
  habit. Stage vocab: curious → secretly trying → intermittent →
  half-claimed → public → integrated, plus leaving/given up at any point.
  Gaps are recorded plainly (presentation ahead of taste, secret at home).
- **Cost is the point:** awkwardness/shame/dread/avoidance accumulate.
  One slip ≠ quitting; a shown pattern (skips, cancels, hides gear, relief
  at stopping) steps the stage back to intermittent/leaving/given up with
  residue (former tastes/loyalties/skills remain, relapse under stress).
  The story prompt also dramatises drift/relapse/temptation to quit, but
  never permanently surrenders a change the player is actively pursuing
  on the player's behalf in one scene.
- **Updater** (`bibleBecomingInstruction()`, section-scoped): Traits is
  the slow core — new behaviour goes to Becoming, not Traits. At most one
  stage step per update unless the Life clock shows a days/weeks skip.
  Intention ≠ fact (buying gear = still curious). Body cost stays in
  Needs/Status, clothes in Outfit, money/schedule in Life.
- **Hero only.** NPCs never get Becoming lines: Cast gains only optional
  shown-only clauses (`group: …; stance toward hero's change: …`), and
  World `Factions / rules` became `Groups / factions / rules` (what a
  group admires/does, belonging demands, mocks/rejects). Life Schedule
  gains a practice/meeting only once recurring/established. Plot records
  identity moments as events, never the state.
- **Story generation** (`getBecomingPrompt()`, after
  `getLifeRhythmPrompt()` + in the opening instruction): returns `""`
  when the lines are absent/`none`, so untouched stories are unchanged.
  Otherwise stage-gated, audience-aware (NPCs only react to what they
  know/can see), silent shaping — never announced, never a stat dump.
  The Fate judge's bible blurb now names becoming/competence/friction,
  so "complete beginner (harder)" / real practice feed the modifier.
- Legacy saves: old Hero pages without the lines keep working; the
  updater adds them only when overview/story establishes a change.

## v1.7.0 — Needs/Status separation + clock tick

One home per fact in the Story's Bible (the main readability rule):

| Page | Owns (only here) |
|---|---|
| Hero | identity/traits/inventory/where + **Needs** + **Status** (temporary conditions, each with an until-time) + Now (mood only) |
| Life | Clock/Weather/Schedule/Today/Duties/Money — the clock that *ticks* the others, never stores needs/status/condition |
| Outfit | Wearing now + Condition snapshot now + Stored |

- **Deterministic tick** (`applyLifeClockTick`, run by the HUD +1h/+4h/🌙 buttons):
  numeric Needs decay awake (Energy −4/h, Food −6/h, Hygiene −2/h) or restore asleep
  (+12/−3/−1 per h); Status entries expire at `(until <date, HH:MM>)` or count down
  `(2h left)`/`(3d left)`; Today clears on date rollover; Duties with a parseable
  `due <date, HH:MM>` gain `(overdue)`. Prose needs/outfit/money are never guessed in code.
- **AI tick**: `bibleTimeTickInstruction()` is injected into `bibleAutoUpdatePrompt`
  for Hero/Life/Outfit only, with the current Life clock + manual-advance note.
  Hero decays prose needs, expires/heals statuses, restores only on shown
  sleep/food/wash/treatment, and migrates legacy `Now:` body wording into
  Needs/Status. Outfit worsens Condition with wear/weather/travel, resets only on
  shown washing/changing. Life rebuilds Today, carries duties over overdue.
  Story generation reads Hero Needs/Status read-only via `getLifeRhythmPrompt`
  (shape the body silently; never restore/expire without the story showing it).
- HUD shows the active Hero status + lowest need (<35%) as text chips:
  `status: … · needs: Food 20%`. Legacy free-text `Now:` still works; it migrates
  to Needs/Status on the next Hero auto-update.

## v1.6.0 — removed unused UI

Removed at the user's request (UI + dedicated code; underlying engines kept
only where kept features depend on them):

- **Stories manager** — "Stories" button, drawer (search/folders/pin/export/
  import/delete-all), per-story "…" menu (rename/duplicate/folder/delete) and
  the export modal are gone. KV storage still auto-loads the active story on
  boot and `Load` (import file/URL) still creates+switches internally, so the
  workflow is now single-story via **Save story** / **Load** files. Previously
  stored KV stories are untouched but no longer browsable in-app.
- **Theme choice** — Theme button/modal and all modal-only theme functions
  deleted. The theme *engine* (`applyThemeSettings`,
  `getEffectiveThemeSettings`, `getStoryTextStyleRules`,
  `buildThemeAdvancedTextRules`) is kept, so a previously saved theme (and the
  default light/dark look) still applies; it just can't be edited anymore.
  The page-background picker lived in the theme modal, so it's gone too —
  a saved background visual still applies via `updateBackgroundVisual`.
- **Notes** — "Notes/Notebook" button and the Story Notes / General Notes
  scopes deleted; the panel is now Story-Bible-only (scope forced to
  `bible`). Notebook tab data is still preserved in save files.
- **Tools** — menu deleted with all its functions: copy story (with/without
  summaries), audiobook/image external links, delete-story-text (+undo).
- **Shortcut buttons** — lightning (⚡) button, editor, buttons row and the
  `shortcutPromptText` plumbing deleted (`prompt2` import dropped).
- **"Do not add input to story"** — checkbox removed; behaviour is now always
  the unchecked one (input is appended to the story as `> …`). Saved files
  always write `toggleSendStoryInput: false`.
- **Share** — button/modal/link generation deleted (`upload` import dropped).
  Receiving still works: Load-from-URL accepts old share links and
  `applySharedPresentation` still shows shared intro messages.
- **Show Info** — button + info panel + changelog fetch deleted.
- **Show Backups / Show Music** — buttons deleted. Auto-backups are still
  created silently (no way to view/restore them now); music was hidden
  then, and later removed entirely (player, tracks, saved music fields).
- Unused imports dropped: `prompt2-plugin`, `upload-plugin`,
  `text-to-image-plugin` (was never called).
