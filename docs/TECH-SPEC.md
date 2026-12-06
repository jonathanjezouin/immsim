# Technical specification — the generic immersive simulator

Status: **reference for the rebuild**, written from `docs/CHARTER.md`. Nothing here is implemented in this shape yet; §18 maps the existing code onto it.
Conventions: code, identifiers, prompts, UI and docs in English; conversations with the owner in French. Statements about Perchance are tagged **[verified]** (used by the current code or the archived example) or **[to verify]** (to check on Perchance before relying on it).

---

## 1. Scope

What the app must contain to implement the charter: platform and Perchance methods, file layout, data model, the core engines (state, trackers, objects, dice, time, norms, context), the AI contract and calls, the turn pipeline, initialisation, persistence, interface, safety, tests and validation, budgets, deployment.

## 2. Platform: Perchance

### 2.1 How a Perchance generator is made
- A generator has two panels **[verified]**:
  - the **list / code panel** (here `main.pjs`): Perchance syntax; `$meta` block; imports of plugins as `name = {import:plugin-name}`; lists and functions;
  - the **HTML panel** (here `app.html`): the page markup, CSS and `<script>` tags. It is processed by the Perchance engine: **square brackets and braces in the markup are interpreted** as Perchance syntax, so the markup must avoid them (or escape them with `literal-plugin`) **[verified]**. JavaScript is kept out of the markup, in script files.
- **Names declared in the code panel are not globals** inside external script files: they are reached through **`root`** (e.g. `root.ai`) **[verified]** (`src/ai.js`).
- **Serving the `src/*.js` files**: the current SPEC states that the JS files are put in the generator's file area and loaded by `<script src="src/…">` **[to verify on the live generator]**. Fallback that does not depend on it: a **build step** (`dev/build-perchance.js`, §17) that concatenates every module in load order into one `bundle.js` (or inlines it in a single `<script>` in the HTML panel, after checking that the bundle contains no sequence Perchance would interpret). The bundle is the deliverable; the source tree stays modular.
- No server: everything runs in the browser. No secrets, no back end, no shared state between players.

### 2.2 Plugins

| Plugin | Import line (code panel) | Use here | Status |
|---|---|---|---|
| `ai-text-plugin` | `ai = {import:ai-text-plugin}` | every AI call (§9) | **[verified]** in use |
| `kv-plugin` | `kv = {import:kv-plugin}` | autosave and the list of saved games, in IndexedDB; namespaced stores used as `await kv.<store>.get(key)` / `await kv.<store>.set(key, value)` | **[verified]** in the archived example; quotas **[to verify]** |
| `upload-plugin` | `upload = {import:upload-plugin}` | optional: share a game or a universe by URL (`await upload(blob, {expires})` → `{url, error}`) | **[verified]** in the archived example; optional |
| `literal-plugin` | `literal = {import:literal-plugin}` | only if text with brackets must be rendered by the Perchance engine; avoided by keeping all text in JS | optional |
| `dice-plugin` | — | **not used**: chance must be seeded and replayable (`src/rng.js`) | rejected |
| `text-to-image-plugin` | — | out of scope (charter: no images for now) | rejected |

### 2.3 The `ai` call (ai-text-plugin)
Observed call shape **[verified]**:

```js
const handle = root.ai({
  instruction,          // string (or function returning a string): the whole prompt
  startWith,            // string: forced beginning of the reply (e.g. "{" for JSON)
  stopSequences,        // array of strings that end the generation
  onStart, onChunk,     // onChunk(data): data.textChunk, data.isFromStartWith
  onFinish,             // called at the end
});
handle.stop();          // stops the generation
const result = await handle;   // awaitable: result.generatedText
```

Constraints:
- **One instruction string**; there is no separate system/user role. Structure the prompt with headings and tags inside the string.
- **Model, context length and output length are not ours** and may change **[to verify periodically]**. The app sets a **conservative prompt budget** (§10, target ≤ 6 000 words per call, tunable) and output caps (by instruction and stop sequences).
- **No guaranteed JSON mode.** Use `startWith` (`"{"` or a delimiter) + stop sequences + a **tolerant parser** (`§9.4`) + one repair retry.
- **Latency**: each call takes seconds; calls may run **in parallel** (the current pipeline already runs Bible updates in parallel) **[verified]**; rate limits **[to verify]**.
- **Stop** must be supported everywhere (the user can interrupt); the wrapper (`AIClient`) tracks in-flight calls.
- **Content limits** of the model apply on top of the app's own safety locks (§14).

### 2.4 Browser constraints
- Mobile first: 16 px inputs (no iOS zoom), touch targets ≥ 40 px, one column.
- Memory: the whole game state is in memory; snapshots for undo are bounded (§12).
- Storage: IndexedDB through `kv-plugin` for autosave; JSON file export/import (download / `<input type=file>`) as the durable copy **[verified]** (current export).

## 3. File layout

Plain scripts (no bundler at runtime, no modules syntax): each file defines one global namespace object (`const Trackers = (() => { … })();`), loaded in dependency order. Pure logic never touches the DOM or `root`.

```
main.pjs                     code panel: $meta, plugin imports only
app.html                     HTML panel: markup + CSS, <script> tags in load order (no brackets/braces in markup)

src/core/
  rng.js                     seeded PRNG, fork(label), state save/restore
  clock.js                   story time, calendars (real or universe-defined), durations
  ids.js                     id generation, slug/alias normalisation
  schema.js                  tiny validator for closed formats (types, enums, bounds)
  state.js                   GameState container, accessors, snapshots (copy-on-write)
  entities.js                entities (character, place, object, group), facts, permanence
  trackers.js                tracker library: behaviours, definitions, instances, integration
  objects.js                 object model: schema-driven properties, placement (worn/held/stored), modifiers
  dice.js                    seeded roll, outcome table, adherence check
  time.js                    turn time: segments, integration, threshold scan, cut turns, scheduled items
  norms.js                   three layers of norms, acts, legal/social/intimate consequences, tensions
  agenda.js                  characters' goals and clocks, initiatives, quests, scenario triggers
  context.js                 relevance scoring, budget, prompt blocks assembly
  safety.js                  locks (minors, consent, adult gates), applied to formats and prompts
  settings.js                difficulty profile, visibility, undo policy, active modules
  modules.js                 module registry and lifecycle hooks (§4)
  persist.js                 export/import, versioning and migrations, autosave via kv
src/ai/
  client.js                  AIClient: root.ai wrapper, stop, retries, parallelism cap, logging
  formats.js                 the closed formats of every AI output (schemas + examples)
  parse.js                   tolerant JSON/footer reading, repair, unknown-entry filtering
  prompts.js                 prompt builders for every call (§9)
src/engine/
  init.js                    initialisation flow (universe sheet, character, validation, summary)
  turn.js                    turn pipeline (§8), undo/regenerate, edit/continue
src/modules/
  body/                      realistic human body (existing body*.js), as a module
  clothing/                  clothing and appearance (existing clothing*.js, appearance*.js, marks*.js)
  money/                     money and prices (existing money*.js, shop.js)
  schedule/                  schedules and obligations (existing routine*.js)
  duel/                      exchanges in rounds: fights, verbal jousts
  magic/                     resources and effects of magic (later)
  intimacy/                  adult scenes (existing intimacy*.js), behind safety.js
src/content/
  presets.js                 difficulty presets, tracker presets, universe templates
  library-trackers.js        named tracker presets (hunger, fatigue, stress, mana…)
src/ui/
  dom.js                     small helpers
  screens/                   creation menu, summary, play screen, settings, saves, validation page
  panels/                    character, state, people, places, objects, norms, threats, journal
  render.js                  story stream, input, top bar, chips
dev/
  mock-ai.js                 fake root.ai for local runs
  build-perchance.js         bundle builder and markup checker (§17)
  report.js                  validation report from an exported game
  simulate.js                headless runs of the engines (no AI)
test/
  helpers/load.js            loads src files into a vm context
  helpers/fake-ai.js         scripted AI replies
  *.test.js                  unit and pipeline tests; ui-smoke with Playwright
docs/
  CHARTER.md, TECH-SPEC.md, design notes per module
```

Load order in `app.html`: `core/rng, clock, ids, schema` → `core/state, entities, trackers, objects, dice, time, norms, agenda, safety, settings, modules, context, persist` → `ai/*` → `content/*` → `modules/*` (each registers itself) → `engine/*` → `ui/*`.

## 4. Module interface

A module is a plain object registered with `Modules.register(def)`. The core calls its hooks; a module never calls the AI directly.

```js
{
  id: "body", version: 1, requires: ["core>=1"], optional: true,
  defaults(settings, universe) -> moduleState,            // new game
  migrate(oldState, fromVersion) -> moduleState,
  trackers(universe, character) -> [TrackerDef],           // definitions it contributes
  objectSchema?: { kinds, properties, slots },             // extends the object model (clothing)
  formats: { footer?: FormatDef, extract?: FormatDef, init?: FormatDef },
  promptBlocks(ctx) -> [{ id, lines, score }],             // candidates for the context (§10)
  applyFooter(state, data, rng) -> { facts, refusals },
  applyExtract(state, data, rng) -> { facts, refusals },
  onTime(state, segment, rng) -> { events, cut? },         // during integration
  diceSkills?(state, intent) -> [skill],                   // skills it can offer to the dice table
  panel?(state, visibility) -> viewModel,                  // read-only view
  validationSteps?: [...]
}
```

Rules: hooks are **pure** given `(state, input, rng)`; all chance through the `rng` passed in; state changes return new objects (copy-on-write) so snapshots stay cheap.

## 5. Data model

### 5.1 GameState (one JSON document)

```
{
  format: "immsim", version: <int>,
  meta:      { createdAt, title, appVersion },
  seed, rng: <rng state>,
  settings:  { difficulty, visibility, undo, modules: [...] },
  universe:  UniverseSheet,
  clock:     { nowMs, calendar },
  entities:  { [id]: Entity },                 // characters, places, objects, groups
  hero:      <entity id>,
  trackers:  { defs: { [defId]: TrackerDef }, values: { [instanceId]: TrackerValue } },
  norms:     { universe: [...], groups: { [groupId]: [...] }, character: [...] },
  agenda:    { clocks: [...], quests: [...], scheduled: [...] },
  modules:   { [moduleId]: moduleState },
  bible:     { [section]: text },              // prose memory (non-applicative)
  log:       [ { atMs, kind, text } ],         // facts and refusals history (bounded)
  turns:     [ Turn ]
}
```

### 5.2 Entity
`{ id, kind: character|place|object|group, name, aliases[], tags[], props{}, parent?, createdTurn, permanent: true, origin: init|ai|app|player }`
- Places form a tree (`parent`); characters have `home`, `place`, `groups[]`, `goals[]`, `agendaId`; objects have `placement` (§6.3).
- **Permanence**: an entity is never deleted; it can be *gone* (`props.status`).

### 5.3 Turn
```
{ n, action, narration, footer, footerSource, intent?, dice?: { roll, table, chosen, adherence },
  durationMinutes, segments[], updates: { [category]: { raw, applied, refusals } },
  facts[], refusals[], cut?: { atMs, reason }, before: <snapshot ref>, timings, warnings[] }
```

### 5.4 Versioning
`version` increments on any format change; `persist.migrate(doc)` chains `vN → vN+1` functions, each tested with a stored fixture. Unknown fields are kept (forward tolerance) where possible.

## 6. Core engines

### 6.1 Trackers (`core/trackers.js`)
Definition:
```
TrackerDef = { id, label, owner: hero|character|pair|group|world, behaviour, unit, min, max, start,
  bands: [{ upTo, words }], speeds: { [activityClass|state]: "none|slow|normal|fast|very_fast" },
  rest?: number, thresholds: [{ at, dir, effect }], changeBy: ["time","ai","app"], aiBounds?: {perEvent, perHour},
  cooldownMin?: number, relevance: { always?, fromBand?, onChange?, linkedTags? }, visibility: "hidden|words|numbers" }
```
Behaviours and their update rule (per sub-step `dt`, in hours):

| Behaviour | Rule |
|---|---|
| `drift` | `v += rate(activity) * dt` (rate from the speed word × calibration), clamped |
| `fade` | `v += events; v -= decay * dt` toward `rest` |
| `resource` | `v += gains - costs`; optional `regen(activity) * dt`; never below `min` without a refusal |
| `staged` | stage machine `{stages, transitions: {after, if, to}}`; each stage may set modifiers |
| `clock` | `segments` (e.g. 4, 6, 8); filled by time (`perDay`) or events; on full → effect, then reset/advance/close |
| `link` | `drift`/`fade` owned by an ordered pair `(a,b)` |
| `due` | a dated item; effect when crossed (kept / missed) |

- **Speed words → numbers**: a calibration table per unit (e.g. for 0-100 gauges: slow 2/h, normal 5/h, fast 10/h); the body module keeps its own tuned numbers.
- **Activity classes** are generic (`sleep, rest, light, effort, intense, social, focus, travel`); modules may refine them (the body module has its detailed activities).
- **Effects**: `constraint` (text + tags the dice/arbitration read), `event` (emits a fact, may cut the turn), `modifier` (on another tracker's rate or on dice), `module` hook.
- **AI changes**: only through closed event vocabularies mapped to deltas, bounded by `aiBounds` and `cooldownMin` (story time).

### 6.2 Time (`core/time.js`)
- Input: `durationMinutes` and `segments[{activity, minutes, place?}]` from the narration footer.
- Integration by sub-steps (≤ 15 min story time); at each step: trackers, module `onTime`, clocks, scheduled items.
- **Cut**: the first threshold with `cut: true` (or a scheduled item, an alarm, a character's initiative) stops the integration; the turn records `cut`, the clock stops there, the next prompt tells the AI that the turn was interrupted and why.
- **Caps**: event cooldowns per kind in story minutes; long turns (> N hours) switch the next narration to **summary mode**.
- Duration sanity: when the player names a time and the AI's duration does not reach it, the app keeps the AI value but logs a warning (validation metric).

### 6.3 Objects (`core/objects.js`)
`{ id, kind, name, props{}, state{}, placement: { mode: worn|held|stored|placed, holder, slot?, layer?, container? }, modifiers: [{ target: "dice:skill"|"tracker:id", value }] }`
- Schemas per kind (from the core: generic; from modules: clothing, weapons…): property names, types, enums, bounds.
- Placement rules (one per slot/layer, containers capacity, reach: an object is usable only if held/worn or in reach).

### 6.4 Dice (`core/dice.js`)
- One seeded roll per turn when the action may be uncertain: `roll = rng.int(1,100)` (or a triangular sum; tunable).
- **Table**: for the 3-5 most plausible skills (from the character's skills, the text's keywords, modules' `diceSkills`), compute `margin = level*12 + modifiers - difficulty(stakes) + rollTerm` → `critical_success | success | success_at_cost | failure | critical_failure`, written in words.
- Given to the AI in the prompt; the AI reports `outcome: { skill, result }`; `adherence = chosen row matches the table` (logged; counted in validation).

### 6.5 Norms and consequences (`core/norms.js`)
- `Norm = { id, layer: universe|group|character, scope, act: <tag>, weight: minor|serious|grave, sanction: { legal?, social?, intimate? } }`.
- Acts are tagged by the extraction call (closed vocabulary of act tags, extensible by the universe sheet).
- Application: legal → a clock (investigation) or an immediate fact if witnessed; social → reputation `link` per group; intimate → stress/guilt/morale on the character, by the character's values.
- **Tensions**: the app keeps a short list of active pressures (scarce resource, conflicting loyalties, a value under threat) scored for the context.

### 6.6 Agenda (`core/agenda.js`)
Characters' goals and clocks, quests (`{ goals, stakes, clocks, rewards, status }`), scenario triggers (`{ when: condition, then: event }`). At each time step, ripe clocks produce **initiatives** (facts for the next prompt).

## 7. Initialisation (`engine/init.js`)

1. **Creation menu** (UI): fields with *choose / random / from my text* and a lock; difficulty and visibility; active modules suggested by the universe type.
2. **Call U — universe sheet** (§9): from the free text and the menu values → `UniverseSheet`:
   `{ title, genre, era, tech, calendar, currency?, context, places[], groups[], norms{universe,groups}, needs[] (what bodies need here), modules[], trackers[] (library ids + parameters), characters[] (starting), threats[] (clocks), quests[]? }`.
3. **Call C — character sheet**: identity, body, mind (personality, values and limits), skills, objects, relations; respects locks.
4. **Validation** (`schema.js`, `safety.js`, module `defaults`): unknown ids dropped, bounds clamped, locks enforced; refusals listed.
5. **Summary screen**: everything in words; edits re-run only the affected part; **Start** creates the game state and runs the **opening turn** (narration call with an init footer).

## 8. Turn pipeline (`engine/turn.js`)

```
snapshot → buildContext → [dice?] → NARRATION call (stream) → parse footer
        → EXTRACTION calls for touched categories (parallel, capped) → validate & apply
        → time integration (segments, cut?) → facts/refusals → autosave → render
```
- **Narration**: streams to the screen; the visible text stops at the `### STATE` delimiter **[verified pattern]**; the footer is one JSON line.
- **Footer** (narration call): `{ durationMinutes, segments[], outcome?, touched: [categories], events?: [...], place? }` + module footer fields kept *small*.
- **Extraction calls**: one per touched category with its own closed format (e.g. `people`, `objects`, `norms/acts`, `places`, module categories); each receives the narration and only the state lines of its category; results validated by `formats.js`.
- **Fallbacks**: missing/unusable footer → one *analysis* call; failure → defaults (`durationMinutes: 1`, nothing touched) and a warning. Extraction failure → category unchanged, warning.
- **Undo / regenerate**: restore the snapshot (including rng state) and replay; **edit/continue** of the last narration re-runs the extraction from the edited text (existing behaviour).
- **Interruption**: Stop keeps the partial narration and skips updates (existing behaviour).
- Call budget: 1 narration + 0-3 extractions (parallel); analysis only on failure.

## 9. AI calls catalogue (`ai/prompts.js`, `ai/formats.js`)

| Call | When | Input | Output | Controls |
|---|---|---|---|---|
| **U** universe | init | free text, menu values, library of trackers and modules | `UniverseSheet` JSON | `startWith:"{"`, schema, repair retry |
| **C** character | init | universe, free text, locks | `CharacterSheet` JSON | same |
| **N** narration | each turn | context (§10), action, dice table, rules | paragraph + `### STATE` + footer JSON | stop at end of footer line; style rules |
| **X** extraction (per category) | when touched | narration, category state lines, format | category JSON | `startWith:"{"`, caps |
| **A** analysis | footer missing | narration, context | footer JSON | fallback only |
| **S** summary | every K turns / long games | old turns | Bible prose + memory lines | keeps the prompt within budget |
| **K** continue | user taps continue | last paragraph | ≤ 3 sentences | existing |

### 9.4 Parsing rules
Accept JSON with trailing text, single quotes, trailing commas; strip code fences; parse the last JSON object after the delimiter; validate against the schema; drop unknown entries (counted as *ignored*); never throw; one repair call allowed for init calls only.

### 9.5 Prompt rules (every call)
Closed vocabularies listed inline with ids; "never invent ids"; numbers never requested from the AI for app-owned values; outcome must follow the dice table; durations must reach named times; restraint rules (report only real changes); safety rules (§14) always present.

## 10. Context selection (`core/context.js`)

- Each module and core engine produces **candidate blocks** `{ id, lines[], score }`.
- Score = `w1*intensity + w2*recency + w3*link(action, present entities, place) + w4*urgency`; ties broken by stable order.
- **Always**: rules, safety, the character in short, the place, people present, the dice table, the last turns (capped).
- Fill until the **budget** (words) is reached; the dropped blocks are listed in the debug view.
- Long memory: Bible sections + summaries (call S); last N turns verbatim (N tunable, currently 20).

## 11. Interface (`src/ui`)

- **Screens**: saves list (from `kv`), creation menu, summary, play, settings, validation page (dev).
- **Play screen**: top bar (time, place, world buttons: Character, People, Places, Objects, Threats, Norms; menu ⋮ apart), story stream, input + send/stop/undo/continue.
- **Panels are read-only** (charter): tapping shows a card, never acts or writes in the input.
- **Visibility levels**: *hidden* (story only), *words* (panels in words), *detailed* (turn card: how the action was read, dice table, chosen outcome, applied facts and refusals, cut reason).
- Accessibility: contrast, text size setting, no hover-only information.

## 12. Persistence (`core/persist.js`)

- **Autosave** after each turn to `kv` (store `games`: `{id → GameState}`, store `meta`: list, last opened) **[kv usage verified in the archived example]**.
- **Export/import** of the whole `GameState` as a JSON file; import validates and migrates.
- **Snapshots** for undo: copy-on-write; keep the last N (setting, default 20); older turns keep only their text and facts.
- **Size budget**: target < 2 MB per game export; turns beyond the budget are compacted (narration kept, snapshots dropped).
- Optional **share** via `upload-plugin` (expiring URL) **[optional]**.

## 13. Settings (`core/settings.js`)

`difficulty: { preset, consequences: soft|serious|lethal, needs: none|simple|detailed, chance: low|normal|high, undo: free|limited|off }`, `visibility: hidden|words|detailed`, `modules: [...]`. Stored in the game; presets in `content/presets.js`.

## 14. Safety (`core/safety.js`)

- **Locks above every universe**: no sexual content involving minors; no explicit sexual scene without consent; intimate content only between adults and behind the adult gate; these rules are in every narration prompt and enforced on formats (intimacy module refuses otherwise).
- Universe norms may describe other morals as facts of the fiction; they never lift a lock.
- The model's own refusals are handled as normal text (no retry to bypass).

## 15. Tests and validation

- **Unit tests** (Node `node --test`, no dependency): every pure file loaded in a `vm` context (`test/helpers/load.js`); determinism by seed; schema validation; tracker behaviours; time cuts; dice tables; context budget; migrations with fixtures. Cross-realm arrays: compare with `plain()`/`join()`.
- **Pipeline tests** with `fake-ai.js` (scripted replies): turn, fallbacks, stop, undo/regenerate replay, import/export.
- **UI smoke** with Playwright + `dev/mock-ai.js` (headless Chromium): screens render, no console errors, panels open.
- **Real-AI validation** (owner runs on Perchance): a script of actions per universe type, auto-run from the validation page, export, then `dev/report.js`: usable footers, vocabulary use, ignored entries, **dice adherence**, **duration adherence**, extraction accuracy, prompt size. Gates per metric.

## 16. Budgets (initial targets, tunable)

| Item | Target |
|---|---|
| Narration prompt | ≤ 6 000 words |
| Extraction prompt | ≤ 1 500 words each |
| AI calls per turn | 1-4 (median 2) |
| App work per turn (no AI) | < 100 ms on a mid phone |
| Export size | < 2 MB |
| Undo depth | 20 turns |

## 17. Deployment to Perchance

1. `npm test` green; `dev/build-perchance.js` produces `dist/bundle.js` (modules concatenated in load order) and `dist/app.html`, and **checks the markup for `[`, `]`, `{`, `}`** outside script/style blocks.
2. Copy `main.pjs` into the code panel and `dist/app.html` into the HTML panel; upload/paste the bundle as the current method requires **[to verify: file area vs inline]**.
3. Smoke check on Perchance: open, create, play 3 turns, export.
4. Run the validation script on Perchance and keep the export in the repo (`dev/runs/`) with its report.

## 18. What the existing code becomes

| Existing | Becomes |
|---|---|
| `ai.js`, `prompts.js` (parsing parts), footer reading | `ai/client.js`, `ai/parse.js`, `ai/prompts.js` |
| `rng.js`, `clock.js` | `core/rng.js`, `core/clock.js` (+ universe calendars) |
| `game.js` | split into `core/state.js`, `core/persist.js`, `engine/turn.js`, `engine/init.js` |
| `body*.js` | `modules/body/` (its tracker engine is the model for `drift` behaviours) |
| `clothing*.js`, `appearance*.js`, `marks*.js`, `weather.js` | `modules/clothing/` on the core object model |
| `money*.js`, `shop.js` | `modules/money/` |
| `routine*.js` | `modules/schedule/` + `core/agenda.js` (due dates, clocks) |
| `npc*.js` | `core/entities.js` (characters) + `link` trackers |
| `intimacy*.js` | `modules/intimacy/` behind `core/safety.js` |
| `bible.js` | `state.bible` (prose memory) |
| `validation*.js`, `dev/c11-report.js` | `ui/screens/validation` + `dev/report.js` |
| `ui.js` | `ui/*` |
| tests and helpers | kept and moved with their files |

## 19. Open technical points

1. How the `src/` files are served on the live generator (file area or inline bundle) **[to verify]**.
2. Context and output limits of the current Perchance model, rate limits, parallel calls allowed **[to verify]**.
3. `kv-plugin` quota per site and behaviour in private browsing **[to verify]**.
4. Whether `onFinish` also fires after `stop()` (known quirk in `test/ai.test.js`) **[to verify]**.
5. Dice term shape (uniform vs triangular) and calibration of speed words — tuning after the first playable loop.
