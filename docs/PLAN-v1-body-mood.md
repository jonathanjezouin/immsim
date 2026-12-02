# Implementation plan – body, mood, activities and events (v1)

Breaks `DESIGN-v1-body-mood.md` into milestones. Each milestone is shippable on its own, has a **test gate** (what must pass before moving on) and leaves the app working. Status tags as in `SPEC.md`; everything here is **[PROPOSED]**.

## Ground rules

- **Pure logic first.** Tracker maths, activities, events, parsing live in files with no DOM and no AI, so they run in Node tests. UI and AI wiring come last.
- **Same constraints as today.** Plain scripts, no ES modules, no npm dependencies in the app (Perchance serves `src/*.js` as plain files, names are globals, `root.ai` for the plugin). Tests may use Node 22 only (`node --test`, `node:vm`, `node:assert`).
- **Determinism.** All randomness goes through a seeded RNG owned by the game state. Same state + same report + same seed = same result. Seeds are stored in the journal.
- **Each milestone updates**: `SPEC.md` (status tags, decision log), the relevant section of the design doc if a number or rule changed, and the tests.
- **Backward compatibility.** Export version 1 files must still import (body state is initialised from defaults).

## Files

| New file | Role |
|---|---|
| `src/rng.js` | Seeded RNG (small PRNG, `next()`, `range()`, `fork()`), serialisable state. |
| `src/body.js` | Tracker definitions, hero multipliers, state, signifiers, integration, craving, events, journal. May be split into the files below once large. |
| `src/body-data.js` | Pure data: tracker list, signifier phrases, activity catalogue, event catalogue (tuning lives here only). |
| `src/body-protocol.js` | Prompt block (`toPrompt`), footer parsing/normalisation for segments and events. |
| `test/*.test.js` | Node tests, one file per module. |
| `test/helpers/load.js` | Loads the browser-style scripts into a `vm` context and returns their globals. |
| `test/helpers/fake-ai.js` | Scripted AI for pipeline tests (returns queued replies, records prompts). |
| `dev/mock-ai.js` | Existing; extended in M5 to emit segments/events. |

Test command (no `package.json` needed on Perchance; one is optional for convenience): `node --test test/`.

---

## M0 – Test harness and baseline (done)

**Goal.** Be able to run the existing code in Node, with a green baseline before any change.

**Work**
- `test/helpers/load.js`: read the given `src/*.js` files, run them in a shared `vm` context in dependency order, append an export line for the top-level `const` names (they are not properties of the global object), and return them.
- `test/helpers/fake-ai.js`: replaces `AIClient.call` with a queue of replies; records the prompts received.
- Baseline tests for what exists: `Clock` (parse, invalid dates, `normalizeDuration` clamping, `add`, formatting), `prompts.js` (`parseNarrationReply` with and without footer, `visibleNarration` while streaming, `extractJson`, `normalizeFooter`), `Game` turn pipeline with the fake AI (init turn sets the clock, a normal turn advances it, failure rolls back, undo/regenerate/delete restore the snapshot, export/import round trip).

**Gate.** `node --test test/` is green on the unchanged code base; no behaviour change in the app.

## M1 – RNG, tracker model and signifiers (done)

**Goal.** A body state object that can be created, serialised, and read as signifiers.

**Work**
- `rng.js`: seeded PRNG with serialisable state; `fork(label)` so subsystems do not disturb each other's sequence.
- `body-data.js`: the ten trackers (id, kind, range, polarity, base drift, reset rules) and the phrases for the five bands.
- `body.js`: `Body.init(rng, options)` draws the hero multipliers (±20 %) and plausible starting values from the clock (e.g. morning, breakfast eaten); `Body.snapshot/restore`; `Body.signifiers(state, previous)` with **5-point hysteresis**; `Body.toPrompt(state)` for the "Hero feels" line (neutral trackers omitted).

**Tests**
- Same seed ⇒ same multipliers; different seeds differ; multipliers stay in ±20 %.
- Every tracker value always within its range (property test over random sequences of operations).
- Band boundaries: values 19/21, 39/41, … map to the right band; **hysteresis**: a value oscillating around 40 (38..42) does not flicker once the band changed.
- Neutral band returns nothing; `toPrompt` is empty when everything is neutral.
- Snapshot → mutate → restore returns a deep-equal state; JSON round trip equals the original.

**Gate.** All of the above green; no UI or game changes yet.

## M2 – Activity catalogue and integration (done)

**Goal.** Turn "segments of activities" into tracker changes, deterministically.

**Work**
- Activity catalogue (24 ids from the design) in `body-data.js` with profile per hour, channels, typical duration range, variance.
- `Body.integrate(state, segments, clockMs, rng)`: sub-steps of up to 15 min; per sub-step apply base drift + profile × hero multipliers × segment variance; circadian part recomputed from the clock; collects threshold crossings; returns `{ state, crossings, journal }`.
- Segment normalisation: unknown id → `other` + `like` mapping to the nearest profile; durations clamped; `with` tags at half weight; amount parameters (`portion`, `amount`) for eating/drinking.
- Circadian function: smooth curve (peak ~03:30, small ~14:00 dip), amplitude ±20, shifted by the hero's chronotype.

**Tests**
- Awake 8 h at `idle` with multipliers = 1 and no variance: hunger ≈ +64, thirst ≈ +80, sleepiness homeostatic ≈ +36 (against the placeholders; the test reads the values from data, so tuning does not break it, but proportions do).
- `sleep` 8 h from sleepiness 70: ends ≤ 15; sleep + bad quality (bladder > 60) recovers less.
- Eating: `small/medium/large` lower hunger by the documented amounts and never below 0.
- Circadian: the felt sleepiness at 03:30 is higher than at 10:30 with identical homeostatic value; a +2 h chronotype shifts the peak.
- **Time-slicing invariance:** integrating 60 min in one segment ≈ integrating 4 × 15 min (same result within a tolerance) when variance is off.
- **Variance:** within ±15 % of the nominal change over 200 random seeds; same seed ⇒ identical.
- Unknown activity with `like: "walk"` uses the walk profile; unknown without `like` falls back to `idle` and logs it.
- Crossings are reported in the order they occur, once each (hysteresis respected).

**Gate.** All of the above green; the design's "arrival in the evening" scenario (§10 of the design) reproduces the expected band changes in a test.

## M3 – Appetites, willpower and interruptions (done)

**Goal.** A generic appetite engine (food first, then desire, contact, solitude, vice) driven by a per-character temperament sheet, the willpower cost of resisting, and the cutting of long segments.

**Work**
- Data: four new urge trackers (`desire`, `contactNeed`, `solitudeNeed`, `viceUrge`) next to `craving`; `BODY_APPETITES` (rise, drivers, amplifiers, suppression, activity rates, relief, cue half-life, probability table), levels and strengths, kinds of vice.
- Temperament sheet drawn in `Body.init` from the seeded RNG (levels per appetite, at most one obsessive, correlation with self-control, vice kind, `adult` flag); validated in `sanitize`.
- Appetite dynamics inside `integrate` (rise, drivers, amplifiers, suppression, activity rates, decay, cues) and the willpower drain while resisting.
- `Body.cue` (temporary bump), `Body.giveIn` (+ guilt flag), `Body.pressures` and the "Pressures:" line of `toPrompt`, including "can no longer hold back" at 0 willpower.
- Interruptions in `integrate` while sleeping: bladder > 80, hunger > 90, alarm (`options.alarmMs`), rested (after a minimum duration). The call returns `interrupted: { reason, segment, atMs, minutesDone, minutesPlanned }`, stops there (later segments are not applied) and `elapsedMinutes` is the real elapsed time. Resolution is the sub-step (15 min), except for the alarm which cuts exactly. `options.interrupt: false` turns this off (pure integration tests).

**Tests**
- Temperament: deterministic per seed; most characters have no obsessive appetite; never more than one; probabilities roughly respected over 2000 seeds; `none` appetites stay at 0 forever; low self-control makes marked/obsessive levels more frequent; a non-adult character can never have desire.
- Dynamics: food urge rises with hunger and with stress/boredom/tiredness/low willpower, and stays near its floor when all are low; strength scales the speed (obsessive ≫ low); contact urge rises alone and falls when chatting while solitude does the opposite; desire is suppressed by exhaustion and pain; vice urge amplified by stress.
- Willpower: resisting at urge 70 for 30 min drains in proportion; self-control scales the drain; resting restores it; at 0 willpower the prompt contains "can no longer hold back" and not before; the prompt never contains numbers.
- Cues bump the felt urge and fade with their half-life; giving in drops the urge at once; the guilt flag only for guilt-prone heroes.
- Interruptions: sleep from a full bladder cut with reason `bladder` within one sub-step of the exact time; alarm at 06:40 cuts exactly there; rested cut after the minimum duration; the elapsed minutes are the real ones; later segments dropped; `interrupt: false` restores the old behaviour.
- Properties: values stay in range over random sequences including all new trackers.

**Gate.** Green, and a scripted "obsessive hunger evening" test (resist, resist, give in) behaves as described in the design.

## M4 – Events and mood (done)

**Goal.** Qualitative events from the AI become capped, decaying effects; mood is derived.

**Work**
- Event catalogue (20 types) in `body-data.js`; `Body.applyEvents(state, events, clockMs, rng)` with: max 3 events/turn, intensity 1..3, mood offsets with half-life, other tracker effects, amplifiers (tired/stressed ×1.3, hero reactivity), diminishing returns (same type within 3 h = 50 %), caps (±30 mood/turn, ≤ 40 per tracker/turn), `mask` (displayed band lowered for a time, real values untouched).
- Mood = baseline (0) + Σ decayed offsets − need pressure; offsets stored with their start time so decay works across segments.
- Unknown event types ignored with a journal entry.

**Tests**
- Each event at intensity 1/2/3 yields the catalogue's mood offset (neutral hero, rested); decay halves it after one half-life.
- More than 3 events: extras dropped and logged; the same event repeated within 3 h counts 50 %; total mood change per turn never exceeds the cap even with many strong events.
- Tiredness (> 70) amplifies negative events ×1.3 and does not amplify positive ones.
- `scare`: the displayed fatigue band drops while masked, the real value is unchanged, the band returns to truth when the mask expires (and the app reports the crossing then).
- Need pressure: mood drops continuously as hunger exceeds 50, and recovers after eating.
- `temptation` raises craving by the documented amount.
- Unknown type ignored; invalid intensity (0, 5, "high") normalised or ignored, never throws.

**Gate.** Green; the property test "no sequence of events/segments leaves a tracker outside its range" passes over 1000 random sequences.

## M5 – AI protocol (done)

**Goal.** The prompt and footer carry segments and events; failures degrade safely.

**Work**
- `body-protocol.js`: `Body.toPrompt` complete block (time-of-day feelings, pressures, "since last turn" crossings, allowed ids, rules for the AI); footer parser/normaliser extending `normalizeFooter` with `segments` and `events` (backward compatible with the current `durationMinutes` footer).
- Rules: segment minutes sum to `durationMinutes` (rescale the last segment when they differ by a small margin, otherwise fall back to one `idle` segment); at most 4 segments, 3 events; `like` for unknown ids.
- Analysis fallback prompt extended to return the same fields; if unusable, default to one `idle` segment of 1 minute.
- `dev/mock-ai.js` emits segments and events.

**Tests**
- Footer parsing: complete, only legacy fields, truncated JSON, wrong types, extra fields, segments not summing, unknown activity/event ids, minutes as strings, empty arrays. Never throws; always returns a usable report or `null`.
- Prompt snapshot test: the block contains the felt phrases, the id lists, the rules; contains no numbers from the internal state (assert that no tracker value appears as digits).
- With the fake AI: a reply with a bad footer triggers the analysis call; a bad analysis reply produces the safe default and a warning notice.

**Gate.** Green; legacy replies (footer without segments/events) still work.

## M6 – Game integration, undo, persistence, journal (done)

**Goal.** The body state is part of the game and survives the existing flows.

**Work**
- `game.body` (state + rng + active event offsets) added to `snapshot()` / `restore()`.
- `applyEffects`: replaces the plain clock addition by `Body.integrate`; the clock advances by the **real elapsed time** (which may be shorter if a segment was cut); the cut reason is stored on the turn and shown in the next prompt.
- Turn record gains `report` (segments, events), `journal` (before/after values, multipliers, seed, capped vs. proposed events, crossings).
- Edit / auto-complete / regenerate / delete: effects undone via the snapshot and re-applied once, including the body.
- Export `version` 2 with body state, rng state and the journal; import accepts version 1 (body initialised from defaults) and rejects broken body data without touching the current game.
- Init turn: `Body.init` with the clock from the first footer.

**Tests (fake AI, whole pipeline)**
- A multi-turn script produces the expected tracker values; a turn with a segment cut advances the clock by the elapsed time only.
- **Undo:** after turn N, regenerate/delete/edit-then-apply gives exactly the state of "turn N never applied twice" (deep equal to a clean replay).
- **Replay determinism:** running the same script twice from the same seed gives identical bodies and journals.
- Export → import round trip is deep equal; a v1 export imports with default body; a corrupt body is rejected with a readable error and the game is untouched.
- Failure in the narration call rolls back the body as well.

**Gate.** Green; the app still starts and plays a turn with the mock AI in a browser (Playwright smoke test below).

## M7 – UI: signifier chips and debug mode (done)

**Goal.** The player sees signifiers; the author sees numbers.

**Work**
- Top bar: chips for non-neutral trackers (short phrase, colour by band), mobile-first; tap a chip for its phrase and the trend arrow.
- Debug toggle in the menu: numeric values, hero multipliers, last journal (segments, deltas, capped events), the seed. Hidden by default and not stored in exports.
- Notices: cut reason ("woke up: needed the toilet"), crossing messages kept short.

**Tests**
- Playwright smoke (Chromium is pre-installed; load `app.html` with `dev/mock-ai.js`): begin a game, play three turns, assert chips appear/disappear as the mock drives states, debug toggle shows numbers, export → import keeps the chips; screenshot at mobile width to check no horizontal overflow and a 16 px minimum for inputs.
- Unit tests for the chip view-model (pure function): neutral trackers omitted, order stable, phrases match the signifiers.

**Gate.** Smoke test green; manual look at the screenshot on a phone-sized viewport.

## M8 – Validation with the real AI (manual, on Perchance) (prepared: script, analysis tool and protocol ready; the run itself is yours, see `M8-validation.md`)

**Goal.** Know whether the real model uses the protocol well before tuning anything.

**Work**
- A fixed script of ~25 player actions covering: eating, resisting a craving, a long boring class, a tense conversation, a long walk in bad shoes, taking shoes off, going to sleep, being woken, an unclassifiable action, a vague action ("I wait").
- Run on Perchance with the real plugin; record per turn: the footer, the activity/event ids chosen, the app's journal.
- Score: valid footer rate, activity id appropriate (manual judgement), event types appropriate, intensity plausible, segments summing correctly, narration respecting the "Hero feels" state.
- Decide with the data: keep the single narration call, or add a separate classification call; adjust prompt wording and catalogue names (shorter ids, synonyms).

**Gate (decision point, not a test).** ≥ 90 % usable footers and a majority of appropriate classifications; otherwise implement the classification-call fallback (new milestone) before M9.

## M9 – Tuning pass (done on simulated days; to redo with the real AI after M8, see `TUNING-v1.md`)

- Use the journal and debug mode to play three or four representative days on the mock and on the real AI; adjust rates, band phrases, event offsets and half-lives in `body-data.js` only.
- Add regression tests for any bug found (each fixed bug gets a test first).
- Update `SPEC.md` (move design items to **[DECIDED]**, record the decisions) and the design doc numbers.

---

## Dependencies and order

`M0 → M1 → M2 → M3 → M4 → M5 → M6 → M7 → M8 → M9`. M3 and M4 are independent of each other after M2, so they can be done in either order. M5 can start in parallel with M3/M4 using fixed fixtures. Do **not** start M6 before M5 is green: it is the integration point.

## Risk and mitigations

| Risk | Mitigation |
|---|---|
| The real model ignores the footer vocabulary | M8 early check, classification-call fallback, shorter ids. |
| Tuning numbers distort tests | Tests read rates from `body-data.js` and assert proportions/ordering, not literals, wherever possible. |
| Perchance runtime differs from Node (globals, ES features) | Loader mirrors the script-tag order; no modules, no Node APIs in `src/`; Playwright smoke in M7; one real run in M8. |
| State bloat in snapshots/exports | Body state is small (≈ 10 numbers + offsets); journal kept per turn and trimmed on export beyond N turns if needed [OPEN]. |
| Undo bugs applying effects twice | Snapshot includes body and rng; dedicated replay tests in M6. |

## Out of scope for this plan (next modules)

Money and obligations schedule, clothing/inventory with locations and stocks, per-zone exposure and explicit intimacy rules, NPC generation tables and relationship state, random/scheduled world events, morale across days, long time skips. Each will reuse the same patterns (data file, pure module, protocol block, journal, tests, milestone gate).
