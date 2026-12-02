// Body / mood module (v1, milestone M1): state, hero traits, signifiers. Pure logic: no DOM, no AI.
// Data and tuning are in body-data.js; randomness comes from a seeded Rng (rng.js).
//
// State shape (JSON-friendly, goes into snapshots and exports):
//   { version, values: { <trackerId>: number }, hero: { metabolism, bladder, sensitivity, reactivity, selfControl,
//     chronotypeShiftHours, guiltProne }, bands: { <trackerId>: bandIndex } }
// `bands` remembers the displayed band of each tracker so that the hysteresis works between calls.

const Body = (() => {
  const VERSION = 1;

  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const clone = (value) => JSON.parse(JSON.stringify(value));

  // ---- Signifiers ----

  function scaleValue(tracker, value) {
    return tracker.inverse ? tracker.max - value : value;
  }

  // The band index of a value. With `previous` (the band currently displayed), the hysteresis applies: the band
  // goes up as soon as the value reaches its lower edge, but only goes down once the value is HYSTERESIS points
  // below that edge.
  function bandIndex(trackerId, value, previous) {
    const tracker = BODY_TRACKER_BY_ID[trackerId];
    const bands = tracker.bands;
    const x = scaleValue(tracker, value);
    let idx = 0;
    if (Number.isInteger(previous) && previous >= 0 && previous < bands.length) {
      idx = previous;
      while (idx + 1 < bands.length && x >= bands[idx + 1].from) idx++;
      while (idx > 0 && x < bands[idx].from - BODY_HYSTERESIS) idx--;
    } else {
      for (let i = 1; i < bands.length; i++) if (x >= bands[i].from) idx = i;
    }
    return idx;
  }

  // Recomputes the displayed band of every tracker, starting from the remembered ones.
  function updateBands(state) {
    for (const t of BODY_TRACKERS) state.bands[t.id] = bandIndex(t.id, state.values[t.id], state.bands[t.id]);
    return state;
  }

  // Trackers that are not in a neutral band: [{ id, band, label }], in the order of BODY_TRACKERS.
  function signifiers(state) {
    const out = [];
    for (const t of BODY_TRACKERS) {
      const band = Number.isInteger(state.bands[t.id]) ? state.bands[t.id] : bandIndex(t.id, state.values[t.id]);
      const label = t.bands[band].label;
      if (label) out.push({ id: t.id, band, label });
    }
    return out;
  }

  // The "Hero feels" line for the narration prompt. Empty string when everything is neutral.
  function toPrompt(state) {
    const items = signifiers(state);
    return items.length ? "Hero feels: " + items.map((s) => s.label).join("; ") + "." : "";
  }

  // ---- Values ----

  // Sets one tracker, clamped to its range, and refreshes its band. Returns false for an unknown tracker or a
  // value that is not a finite number (the state is then left unchanged).
  function set(state, id, value) {
    const t = BODY_TRACKER_BY_ID[id];
    if (!t || typeof value !== "number" || !Number.isFinite(value)) return false;
    state.values[id] = clamp(value, t.min, t.max);
    state.bands[id] = bandIndex(id, state.values[id], state.bands[id]);
    return true;
  }

  // Adds a (possibly negative) delta to one tracker, with the same rules as `set`.
  function add(state, id, delta) {
    if (typeof delta !== "number" || !Number.isFinite(delta) || !BODY_TRACKER_BY_ID[id]) return false;
    return set(state, id, state.values[id] + delta);
  }

  // ---- Creation ----

  function drawHero(rng) {
    const hero = {};
    for (const key of BODY_HERO_MULTIPLIERS) hero[key] = rng.range(1 - BODY_HERO_SPREAD, 1 + BODY_HERO_SPREAD);
    hero.chronotypeShiftHours = rng.range(-BODY_CHRONOTYPE_MAX_SHIFT_HOURS, BODY_CHRONOTYPE_MAX_SHIFT_HOURS);
    hero.guiltProne = rng.chance(BODY_GUILT_PRONE_CHANCE);
    return hero;
  }

  function hourOfDay(clockMs) {
    const d = new Date(clockMs);
    return d.getUTCHours() + d.getUTCMinutes() / 60;
  }

  // A new body for a hero starting at `clockMs`: traits drawn from `rng`, starting values plausible for the hour.
  function init(rng, { clockMs } = {}) {
    const S = BODY_START;
    const hero = drawHero(rng);
    const h = Number.isFinite(clockMs) ? hourOfDay(clockMs) : 9;
    const jitter = () => rng.range(-S.jitter, S.jitter);

    let sinceMeal = Infinity;
    for (const meal of S.mealHours) sinceMeal = Math.min(sinceMeal, (h - meal + 24) % 24);
    sinceMeal = Math.min(sinceMeal, S.maxHoursSinceMeal);
    const wake = S.usualWakeHour + hero.chronotypeShiftHours;
    const awake = Math.min((h - wake + 24) % 24, S.maxHoursAwake);

    const state = { version: VERSION, values: {}, hero, bands: {} };
    const startValues = {
      hunger: sinceMeal * BODY_TRACKER_BY_ID.hunger.baseDriftPerHour * hero.metabolism + jitter(),
      thirst: sinceMeal * 6 * hero.metabolism + jitter(),
      bladder: 8 + sinceMeal * 4 * hero.bladder + jitter(),
      sleepiness: awake * BODY_TRACKER_BY_ID.sleepiness.baseDriftPerHour + jitter(),
      discomfort: 2 + jitter(),
      boredom: 5 + jitter(),
      stress: 8 + jitter(),
      craving: 0,
      willpower: 80 + jitter() * 2,
      mood: jitter(),
    };
    startValues.craving = startValues.hunger * 0.3 + jitter();
    for (const t of BODY_TRACKERS) state.values[t.id] = clamp(startValues[t.id], t.min, t.max);
    return updateBands(state);
  }

  // ---- Snapshots and persistence ----

  // A deep copy, safe to keep while the state keeps changing (undo).
  function snapshot(state) { return clone(state); }
  function restore(snap) { return clone(snap); }

  // Raw data (from an import) -> a valid state, or null if the tracker values are missing or not numbers.
  // Out-of-range values are clamped; bad hero traits get neutral defaults; bands are kept if valid, else recomputed.
  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || !raw.values || typeof raw.values !== "object") return null;
    const state = { version: VERSION, values: {}, hero: {}, bands: {} };
    for (const t of BODY_TRACKERS) {
      const v = raw.values[t.id];
      if (typeof v !== "number" || !Number.isFinite(v)) return null;
      state.values[t.id] = clamp(v, t.min, t.max);
    }
    const rawHero = raw.hero && typeof raw.hero === "object" ? raw.hero : {};
    const num = (v, fallback, lo, hi) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback);
    for (const key of BODY_HERO_MULTIPLIERS) {
      state.hero[key] = num(rawHero[key], 1, 1 - BODY_HERO_SPREAD, 1 + BODY_HERO_SPREAD);
    }
    state.hero.chronotypeShiftHours = num(rawHero.chronotypeShiftHours, 0, -BODY_CHRONOTYPE_MAX_SHIFT_HOURS, BODY_CHRONOTYPE_MAX_SHIFT_HOURS);
    state.hero.guiltProne = rawHero.guiltProne === true;
    const rawBands = raw.bands && typeof raw.bands === "object" ? raw.bands : {};
    for (const t of BODY_TRACKERS) {
      const b = rawBands[t.id];
      state.bands[t.id] = Number.isInteger(b) && b >= 0 && b < t.bands.length ? b : bandIndex(t.id, state.values[t.id]);
    }
    return state;
  }

  return { VERSION, init, set, add, bandIndex, updateBands, signifiers, toPrompt, snapshot, restore, sanitize };
})();
