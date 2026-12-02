# Design v1 – Body, mood, activities and events

Design draft, no code yet. Complements `SPEC.md` (same status tags). Everything is **[PROPOSED]** unless stated otherwise. All numbers are **tuning placeholders** to be adjusted with the debug mode.

## 0. Scope

In v1: needs (hunger, thirst, bladder), sleep (pressure + circadian rhythm), bodily discomfort, boredom, stress, craving + willpower, mood, signifiers, an activity catalogue, a qualitative event catalogue, and the report exchanged with the AI.

Not in v1 (designed later, hooks kept): money, clothing/inventory and its locations, per-zone exposure, NPC state, morale over weeks, random world events, long time skips.

## 1. Principles

1. **The app integrates, the AI narrates.** The AI never writes a tracker value. It reports *what happened* in a closed vocabulary; the app turns it into numbers.
2. **The player sees signifiers, not numbers.** Numbers are internal (0..100). A debug mode shows them.
3. **The user's action stays as written** (SPEC §3). Constraints are injected in the prompt as facts; the hero *tries and fails* instead of being refused.
4. **Quantitative is the app's job, qualitative judgement is the AI's job.** The AI says "humiliation, intensity 2", never "mood −7".
5. **Nothing the AI says can exceed caps** (per turn, per event, per tracker).

## 2. Trackers

Convention: `0..100`. For **needs**, 0 = satisfied and 100 = critical. For **reserves** (willpower), 100 = full. **Mood** is signed.

| Id | Kind | Range | Base drift (awake, light activity) | Reset / relief |
|---|---|---|---|---|
| `hunger` | reservoir | 0..100 | +8 /h (about half as fast near 100) | eating: −20 / −45 / −70 (small / medium / large) |
| `thirst` | reservoir | 0..100 | +10 /h | drinking: −15 / −35 / −60 |
| `bladder` | reservoir | 0..100 | +7 /h, +drinking effect | toilet: → 0 |
| `sleepiness` | rhythm | 0..100 | homeostatic part +4.5 /h awake, −8 /h asleep (−10 /h for a nap) (+ circadian part, §2.2) | sleep, short nap |
| `discomfort` | accumulator | 0..100 | 0 at rest; grows with activity/clothes/pain | relief actions (shoes off, sit, lie down, wash) |
| `boredom` | accumulator | 0..100 | +10 /h in low-stimulus activities | interesting activity |
| `stress` | accumulator | 0..100 | 0; rises with events and pressure | calm activity, relief events, decays slowly |
| `craving` | urge | 0..100 | derived (§2.3) | giving in, distraction, time |
| `desire` | urge (appetite) | 0..100 | accumulates slowly (see §2.3) | satisfaction (adults only) |
| `contactNeed` | urge (appetite) | 0..100 | accumulates when alone | warm social contact |
| `solitudeNeed` | urge (appetite) | 0..100 | accumulates among people | time alone |
| `viceUrge` | urge (appetite) | 0..100 | accumulates, amplified by stress and boredom | indulging the habit |
| `willpower` | reserve | 0..100 | +6 /h at rest | spent by resisting craving, enduring discomfort, boredom, stress |
| `mood` | signed | −100..+100 | derived (§2.4) | – |

### 2.1 Hero-specific multipliers

At init the app draws a few per-hero multipliers (±20 %), so heroes differ without relying on the AI: metabolism (hunger, thirst), bladder, chronotype (shifts the circadian peak by ±2 h), pain/discomfort sensitivity, emotional reactivity (scales event effects), self-control (willpower drain). They are stored with the state and optionally shown in the Bible as plain facts.

### 2.2 Sleep: pressure + rhythm

- `sleepiness_felt = clamp(homeostatic + circadian(clock))`.
- `circadian(t)`: a smooth curve, strongest around 03:30, a small dip around 14:00, lowest in late morning and early evening. The amplitude is about ±20 points. It depends on the clock only, never on the story. This is what makes tiredness come back during the day without any narration.
- While asleep: homeostatic −8 /h, scaled by **sleep quality** (reduced by discomfort, bladder > 60, stress > 60, hunger > 70).
- **Wake-up triggers** while asleep: scheduled alarm, bladder > 80, hunger > 90, sleepiness recovered (the **felt** value, circadian part included, is low) after at least a minimum duration: the body clock keeps a night sleeper asleep until the morning, and a day sleeper wakes as soon as the recovery is done. The app cuts the sleep segment there (§5).

### 2.3 Appetites (cravings, desire, needs for people) and temperament

An **appetite** is an urge that builds up by itself, can be triggered by cues, costs willpower to resist and is relieved by satisfying it. The craving to eat is only the first instance. v1 has five appetites, each stored as an urge tracker (0..100):

| Appetite | Tracker | Builds up | Relieved by | Notes |
|---|---|---|---|---|
| food | `craving` | with hunger (and stress/boredom/tiredness) | eating | the original "obsessive urge to eat" |
| sexual desire | `desire` | slowly with time awake | satisfaction | **adults only** (see below); suppressed by exhaustion, pain, acute stress, hunger |
| contact | `contactNeed` | when alone | friendly or warm company | |
| solitude | `solitudeNeed` | among people (work, transit, shops, tense talks) | quiet time alone | |
| vice | `viceUrge` | with time, amplified by stress and boredom | indulging the habit | optional per character (tobacco, alcohol, gambling…) |

**Temperament sheet (per character, drawn by the app).** Not everybody has the same urges, and obsessions are not mandatory:
- Each appetite has a **level** per character: `none`, `low`, `normal`, `marked`, `obsessive`, with strengths 0 / 0.5 / 1 / 1.6 / 2.5 that scale how fast the urge builds up and how hard it is to resist. A `none` urge stays at 0.
- Levels are drawn from per-appetite probability tables: most characters are `low` or `normal`, a few `marked`, very few `obsessive`; some have `none` (always possible for desire, contact, solitude and vice; never for food). **At most one obsessive appetite per character.** Low self-control raises the odds of marked/obsessive levels.
- The vice appetite also draws a kind (tobacco, alcohol, gambling) when its level is not `none`.
- **Visibility:** the player never sees the sheet, only the feelings (signifiers) and the pressures sent to the AI. The debug mode shows it. The sheet is fixed during a game in v1 (slow evolution of habits and dependencies is a later idea).
- The AI receives the **consequences** as facts ("the urge to eat is strong; resisting takes real effort"), never as role-play instructions, and does not choose temperaments.
- The same sheet and engine will apply to NPCs (their tracked state depends on their level: extra, acquaintance, close).

**Dynamics** (per sub-step, awake unless stated):
`urge += ( (rise + Σ drivers) × strength × amplifiers × suppression + activity rate − decay ) × hours`
- `rise`: constant build-up; `drivers`: a tracker pushing it up (food: hunger).
- `amplifiers`: + with `stress`, `boredom`, `sleepiness` (per appetite weights) and when `willpower` is low (food, desire, vice).
- `suppression`: for desire only, exhaustion, pain, hunger and acute stress reduce the build-up.
- `activity rate`: absolute change per hour for some activities (chatting relieves the need for contact and raises the need for solitude, etc.). Sleeping slows the build-up.
- **Cues** (an event, or something seen or smelled) add a temporary bump that fades with a half-life of about an hour.
- Effects: eating relieves the food urge; `Body.giveIn(appetite)` is the generic "gives in" (urge drops at once, and heroes with `guiltProne` get a flag for a mood penalty applied in the mood milestone).

**Resisting.** While an urge is above 50 and the hero is awake, resisting drains `willpower` by 0.6 points per hour for each point the urge is above that line (scaled by self-control); at urge 70 that is 12 /h against a rest recovery of 6 /h. Urges are never negative and a `none` appetite stays at 0. When `willpower` reaches 0, the next prompt says "the hero can no longer hold back" for the urges that are still strong. Pressures are sent as a separate line: "Pressures: the urge to eat is strong; willpower is low, so resisting is hard."

**Sexual desire.** Internal intensity only in v1: who it is directed at, consent, norms of the setting and the other person's own state belong to the NPC / relationship module and the explicit-intimacy rules, designed with the clothing and exposure system. The tracker exists only for **adult** characters (`adult` flag on the sheet): a non-adult character has level `none` that cannot be changed.

### 2.4 Mood

`mood = baseline + Σ event_offsets(t) − need_pressure`
- `baseline`: slow value, **0 in v1** (the morale mechanism comes later).
- `event_offsets`: each event adds an offset that decays with its own half-life (§6).
- `need_pressure`: `k × (excess over 50 of the worst needs: hunger, thirst, bladder, sleepiness, discomfort, boredom, stress)`, so unmet needs weigh on mood continuously.
- Reactivity and fatigue amplify negative offsets (×1.3 when `sleepiness` or `stress` > 70).
- `values.mood` is **derived**: it is recomputed from the offsets and the needs every time the clock is applied (`updateBands(state, clockMs)`), so it cannot be set by hand in a running game. Need pressure is `0.4 × (value − 50)` per need above 50, capped at 50 points in total.

### 2.5 Signifiers (what the player reads)

Five bands per tracker with a 5-point **hysteresis** so labels do not flicker:

`0–20` none (nothing is displayed) · `20–40` slight · `40–60` clear · `60–80` strong · `80–100` critical

Mood has its own table with bands in both directions around a neutral zone (`miserable` / `in a low mood` / `a bit flat` / neutral / `in a good mood` / `elated`). Willpower is a reserve and is displayed when it gets **low**. Each tracker has one phrase per band, in the first person of the hero (examples, to be written for each tracker):

- hunger: *a slight emptiness* / *hungry* / *a hunger that occupies the mind* / *gnawing hunger*
- sleepiness: *a bit tired* / *heavy eyelids* / *struggling to stay awake* / *about to collapse*
- mood: *low* / *flat* / *fine* / *good* / *radiant* (neutral = nothing displayed)

The UI only shows non-neutral trackers. The AI receives the same phrases.

**Perception filters** (event effect `mask`, see §6): adrenaline or absorption lowers the *displayed* band of fatigue, hunger or pain for a while. The real values keep running and the debt arrives when the mask ends.

## 3. Activities catalogue (v1, open)

An **activity** is an id with a profile of tracker changes per hour, the **channels** it occupies (`hands`, `eyes`, `attention`, `mouth`, `body`), a typical duration range and a variance. The AI picks an id for each segment of its reply; unknown ones are reported as `other` with a `like` id (the app uses the nearest profile). Values are deltas per hour on top of the base drift, unless stated.

| Id | Typical duration | hunger | thirst | sleepiness | boredom | stress | discomfort | willpower | Channels |
|---|---|---|---|---|---|---|---|---|---|
| `idle` (sitting, waiting) | 5–60 min | base | base | base | +8 | −3 | −3 | +6 | body |
| `sleep` | 3–10 h | +3 | +2 | −8 (see §2.2) | −10 | −8 | −8 | +10 | body |
| `nap` | 15–90 min | +3 | +3 | −10 | −5 | −5 | −5 | +4 | body |
| `walk` | 5–60 min | +10 | +12 | +5 | −4 | −3 | +6 (shoes, weather) | +2 | body, eyes |
| `transit` (bus, metro, car) | 10–90 min | base | base | +3 | +6 | +4 | +3 | −2 | body |
| `desk_work` | 30–240 min | +8 | +8 | +5.5 | +6 | +6 | +4 | −5 | hands, eyes, attention |
| `class_listen` | 30–120 min | base | base | +6 | +11 | +3 | +5 | −5 | eyes, attention |
| `study` | 30–180 min | +8 | +8 | +6 | +7 | +6 | +4 | −6 | hands, eyes, attention |
| `chores` (clean, laundry) | 10–90 min | +11 | +10 | +5 | +5 | +2 | +6 | −3 | hands, body |
| `cook` | 15–90 min | base | base | +4 | −2 | +1 | +4 | −2 | hands, eyes, attention |
| `eat_meal` | 10–45 min | −(by portion) | base | −2 | −8 | −6 | −3 | +3 | hands, mouth |
| `eat_snack` | 2–15 min | −(by portion) | base | base | −4 | −2 | – | +1 | hands, mouth |
| `drink` | 1–5 min | base | −(by amount) | base | – | – | – | – | hands, mouth |
| `toilet` | 3–15 min | base | base | base | – | −3 | −5 | – | body |
| `shower` | 8–30 min | base | base | −3 | −4 | −8 | −10 (if hot water) | +2 | body |
| `dress` / `undress` | 2–20 min | base | base | base | – | +1 | ± (garment) | – | hands, body |
| `shop` | 15–90 min | +9 | +9 | +4 | −3 | +4 | +6 | −3 | body, eyes |
| `chat_light` | 5–120 min | base | base | base | −10 | −5 | – | +1 | attention, voice |
| `chat_tense` | 5–60 min | base | +6 | +5 | – | +14 | +2 | −8 | attention, voice |
| `exercise_light` | 15–60 min | +14 | +16 | +4 | −6 | −8 | +10 | −2 (+ after) | body |
| `exercise_hard` | 15–90 min | +20 | +30 | +10 | −4 | −10 | +22 | −8 (+ after) | body, attention |
| `screen_leisure` | 15–240 min | base | base | +5 | −6 then +4 | −2 | +3 | −2 | eyes, attention |
| `hobby` | 30–240 min | base | base | +4 | −12 | −6 | +3 | +2 | hands, attention |
| `other` | – | uses `like` | | | | | | | |

Notes:
- **Rates are absolute.** A number is the change per hour while doing the activity (not an addition to the base drift); "base" or a missing entry means the tracker's own base drift. Chatting uses a `voice` channel (not `mouth`) so that eating and talking are compatible. `sleep` and `nap` recover sleepiness scaled by the sleep quality. Implemented in `src/body-data.js` (`BODY_ACTIVITIES`).
- **Variance.** Each segment draws a ±15 % multiplier on its profile (per-hero multipliers apply on top). The seed is kept in the journal. Durations are given by the AI (see §5); typical ranges are sent in the prompt as guidance and out-of-range values are clamped with a warning in the journal.
- **Compatibility (parallel).** Two activities are compatible if their channels do not overlap (walk + music, eat + chat). In v1 the AI can list a main activity and optional `with` tags. The profile of the secondary one is applied at half weight. Full parallel handling is a later step.
- **Amount parameters.** `eat_*` and `drink` take `portion` or `amount` (`small | medium | large`).
- **Place and clothes** do not modify profiles yet; their hooks (e.g. discomfort from shoes, temperature) arrive with the clothing module.

## 4. Integration step (per turn)

1. The AI reports the segments, events and sections to update (§5).
2. For each segment, in order, the app advances the clock in **sub-steps of up to 15 min**, recomputing the circadian part from the clock. For each sub-step it applies the activity profile × hero multipliers × variance, then the passive drifts (craving, willpower, mood offsets decay).
3. Wake-up and interruption checks are done at each sub-step. If a sleep or long segment is interrupted, the app **cuts the segment** there, reports the real elapsed time and the reason, and the next turn starts from that point.
4. Threshold crossings (a signifier changing band) are collected in a list.
5. Events (§6) are applied after the segments of the turn, with caps.
6. A **journal entry** is written, then the new state is stored with the turn snapshot.

## 5. Exchange with the AI

### 5.1 App → AI (in the prompt of each narration)

```
Current time: Tuesday 14 March 1995, 18:47
Hero feels: sore feet (strong); hungry; a bit tired; low mood.
Pressures: craving to eat is strong and willpower is low, so resisting is hard.
Since last turn: hunger became "hungry"; bladder became "slight".
Activities available (use these ids): idle, walk, transit, ... (list)
Events available (use these ids): humiliation, compliment, ... (list)
```

Rules sent with it: do not add or change numbers, do not mention the labels literally unless natural, do not make the hero comfortable when the state says otherwise, let the hero attempt what the user wrote even if state makes it hard.

### 5.2 AI → app (JSON footer after `### STATE`, extends SPEC §3)

```json
{
  "segments": [
    {"activity": "walk", "minutes": 12},
    {"activity": "eat_snack", "minutes": 6, "portion": "small"}
  ],
  "events": [
    {"type": "shame", "intensity": 2},
    {"type": "temptation", "intensity": 1}
  ],
  "sections": ["Hero", "Characters"]
}
```

- `minutes` must sum to the turn duration (the former `duration`). If segments are missing, one `idle` segment of the reported duration is used.
- `events`: at most 3 per turn, intensity 1..3 (light, noticeable, strong).
- Unknown activity → `{"activity": "other", "like": "walk", "minutes": 20}`.
- **Reconciliation** (`BodyProtocol.parseReport`): no segments → one `idle` segment of the whole duration; segments that do not add up → the last one is adjusted when the gap is small (max of 2 minutes and 15 %), otherwise they are replaced by one `idle` segment (a wrong activity is worse than a vague one); no duration → the sum of the segments; duration 0 → no segment. Intensity words and unknown ids are handled as in §6; everything ignored is listed as a warning.
- If the footer is unusable, the fallback analysis call of SPEC §3 also returns these fields; otherwise the turn applies a single `idle` segment of 1 minute and no event.

## 6. Event catalogue (v1)

An event is a **qualitative tag** with intensity 1..3. The app maps it to deltas. Each event has: an effect on `mood` (offset, half-life), possible effects on other trackers, an optional `mask` (perception filter) and a **diminishing return** when the same type repeats within a few hours.

| Type | Meaning | Mood offset (int. 1/2/3) | Half-life | Other effects |
|---|---|---|---|---|
| `humiliation` | public embarrassment, put down | −6 / −12 / −20 | 6 h | stress +, willpower − |
| `shame` | private shame or regret | −5 / −10 / −16 | 8 h | stress + |
| `pride` | achievement felt as personal | +6 / +12 / +18 | 10 h | willpower + |
| `compliment` | recognition by someone | +5 / +9 / +14 | 4 h | – |
| `warm_contact` | affection, friendly moment | +6 / +11 / +16 | 5 h | stress − |
| `laugh` | shared amusement | +5 / +8 / +12 | 3 h | boredom − |
| `conflict` | argument, hostility | −6 / −12 / −20 | 6 h | stress + |
| `rejection` | being refused, excluded | −8 / −14 / −24 | 12 h | stress + |
| `small_success` | task done, little win | +4 / +8 / +12 | 4 h | – |
| `setback` | something fails | −5 / −10 / −16 | 5 h | stress + |
| `relief` | pressure released | +5 / +9 / +14 | 3 h | stress −− |
| `treat` | pleasure (good food, warm drink, cosy) | +4 / +8 / +12 | 2 h | discomfort − |
| `scare` | sudden fear | −4 / −8 / −14 | 1 h | stress ++, `mask`: fatigue, hunger |
| `worry` | anxious thought | −3 / −7 / −12 | 4 h | stress + |
| `pressure` | deadline, being watched | −2 / −5 / −9 | 3 h | stress +, willpower − |
| `pain_sharp` | sudden pain | −3 / −7 / −12 | 2 h | discomfort ++ |
| `unpleasant_sensation` | cold, wet, smell, noise | −2 / −5 / −8 | 1.5 h | discomfort + |
| `pleasant_sensation` | warm, soft, taste, light | +3 / +6 / +9 | 1.5 h | discomfort − |
| `temptation` | cue for craving | – | – | craving +10 / +20 / +35 |
| `exhaustion_spike` | sudden weariness | −2 / −5 / −9 | 2 h | sleepiness + |
| `indulgence` | the hero gives in to an urge (a cigarette, a drink, sex…), `appetite` = target (default: the habit) | +3 / +6 / +9 | 2 h | the urge falls by 40 / 70 / 90 %; a guilt-prone hero adds a light shame |

**Reading the table.** The intensity may be given as 1–3, a digit string or a word (light/medium/strong…); numbers are rounded and capped at 3, 0 or below is ignored. A `temptation` targets an appetite (`appetite`: food, sex, contact, solitude, vice; default food) and is a **cue** (temporary bump), not a stored value. Effects on an appetite the hero does not have are skipped. A mask exists from intensity 2 (`scare`: 15 min at 2, 30 min at 3) and lowers the displayed band by 2; the band the AI and the player see is the lowered one, the real value keeps running, and the return of the true band is reported as a crossing. Giving in to an urge with a guilt-prone hero applies a light `shame` (intensity 1).

**Caps and safeguards:**
- Max 3 events per turn; the positive and the negative mood totals of a turn are each clamped to 30 (a good and a bad event in the same turn do not cancel the cap); a single tracker never changes by more than 40 points in a turn from events.
- Amplifiers: negative events ×1.3 when `sleepiness` or `stress` > 70 and ×(emotional reactivity) for the hero.
- Diminishing returns: the same type again within 3 h counts for 50 %.
- **Override**: a strong event (intensity 3) can `mask` the displayed band of other trackers for a time (`scare` masks fatigue/hunger for ~30 min). The real values continue underneath.

**Sources of events (v1):** the AI reports them (§5.2). The app only generates **threshold events** (needs crossing a band, willpower exhaustion, forced wake-up). Random and scheduled world events are [OPEN].

## 7. Journal and debug mode

- Each turn stores: segments (with cut reason), seed, before/after values of every tracker, applied multipliers, events as proposed vs. as applied (after caps), threshold crossings.
- The debug mode shows the numeric values and the last journal. It is only a view over this data.

## 8. Module contract and persistence

Follows SPEC §4: the body module has `init(setup)`, `apply(report)`, `toPrompt()`, `render()`.
- `init`: starting values come from the clock and plausible defaults (e.g. a morning start with breakfast eaten); the AI may refine them with a tag in the first footer.
- State (values, hero multipliers, active event offsets with timestamps, masks, hysteresis state) goes into the per-turn snapshot (undo) and into the JSON export. Export `version` is bumped when this lands.
- Trackers appear in the UI as chips in the top bar, only when non-neutral.

## 9. Open questions

- **[OPEN] Duration authority.** Today the AI reports the duration after narrating. Alternative: the app proposes the typical duration before narration for known activities (fixed durations for dressing, showering) and the AI keeps the duration for narrated scenes. The app's catalogue already holds typical ranges to support either.
- **[OPEN] Reliability of AI classification** on the real Perchance model (picking activity ids and event types). To test early with real calls; fallback is a separate classification call.
- **[DECIDED in M6] Adult flag:** the AI states `adult` in the first footer; anything other than `true` means not an adult (no desire appetite). Initial state at game start is drawn by the app from the start time and the seed.
- **[OPEN] Initial state** at game start (refinement): derived from the brief, or drawn by the app with the hero multipliers.
- **[OPEN] Random and scheduled world events** (phone rings, noise, appointments): where they live and who triggers them.
- **[OPEN] Morale** (slow baseline of mood) and what feeds it across days.
- **[OPEN] Time skips** over several days: which trackers are integrated and which are frozen.
- **[OPEN] Partial results**: what the app does if the AI reports an activity incompatible with the state (e.g. `exercise_hard` while collapsing): log and apply anyway in v1, or ask the AI to narrate the failure (action limitations, SPEC §9).
- **[OPEN] Evolution of temperament** (a habit that settles, a dependence that appears, a desire that fades): fixed in v1; it is the "changing skin" mechanism for later.
- **[OPEN] Sexual desire and relationships:** target of the desire, consent and norms, NPC state, and the tone/rules for explicit scenes are to be designed with the NPC module and the clothing/exposure system.
- **[OPEN] NPC temperament:** same sheet and engine; which NPC levels carry tracked urges.

## 10. Tuning (M9)

Representative days (`dev/simulate-day.js`: office, student, lazy, fasting, night shift) were played through the model and the numbers adjusted until they felt right; `test/body-day.test.js` keeps the invariants (what an ordinary day should feel like) as regression tests. The reasons and the numbers are in `docs/TUNING-v1.md`. The tuning so far is **simulated only**: it should be revisited with the results of the run on the real AI (M8) and a few days of play.
