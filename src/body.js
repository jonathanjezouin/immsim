// Body / mood module (v1, milestones M1-M2): state, hero traits, signifiers, time integration. Pure logic: no DOM, no AI.
// Data and tuning are in body-data.js; randomness comes from a seeded Rng (rng.js).
//
// State shape (JSON-friendly, goes into snapshots and exports):
//   { version, values: { <trackerId>: number }, hero: { metabolism, bladder, sensitivity, reactivity, selfControl,
//     chronotypeShiftHours, guiltProne }, bands: { <trackerId>: bandIndex }, circadian }
// `bands` remembers the displayed band of each tracker so that the hysteresis works between calls.
// `circadian` is the current circadian offset of the felt sleepiness (it depends on the clock, see updateBands).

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

  // The circadian offset of the felt sleepiness at a given clock (ms). Depends on the clock and the hero's chronotype only.
  function circadian(clockMs, hero) {
    if (!Number.isFinite(clockMs)) return 0;
    const C = BODY_CIRCADIAN;
    const h = hourOfDay(clockMs);
    const shift = hero && Number.isFinite(hero.chronotypeShiftHours) ? hero.chronotypeShiftHours : 0;
    return C.a1 * Math.cos((2 * Math.PI * (h - (C.peak1 + shift))) / 24) + C.a2 * Math.cos((2 * Math.PI * (h - (C.peak2 + shift))) / 12);
  }

  // The value the hero feels (and that the bands are based on): the stored value, plus the circadian offset for sleepiness.
  function felt(state, id) {
    const t = BODY_TRACKER_BY_ID[id];
    const v = state.values[id];
    return id === "sleepiness" ? clamp(v + (state.circadian || 0), t.min, t.max) : v;
  }

  // Recomputes the displayed band of every tracker, starting from the remembered ones. With a clock, the circadian
  // offset is refreshed first.
  function updateBands(state, clockMs) {
    if (clockMs !== undefined) state.circadian = circadian(clockMs, state.hero);
    for (const t of BODY_TRACKERS) state.bands[t.id] = bandIndex(t.id, felt(state, t.id), state.bands[t.id]);
    return state;
  }

  // Trackers that are not in a neutral band: [{ id, band, label }], in the order of BODY_TRACKERS.
  function signifiers(state) {
    const out = [];
    for (const t of BODY_TRACKERS) {
      const band = Number.isInteger(state.bands[t.id]) ? state.bands[t.id] : bandIndex(t.id, felt(state, t.id));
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
    state.bands[id] = bandIndex(id, felt(state, id), state.bands[id]);
    return true;
  }

  // Adds a (possibly negative) delta to one tracker, with the same rules as `set`.
  function add(state, id, delta) {
    if (typeof delta !== "number" || !Number.isFinite(delta) || !BODY_TRACKER_BY_ID[id]) return false;
    return set(state, id, state.values[id] + delta);
  }


  // ---- Time integration (M2) ----

  // Raw segments from the AI -> { segments, warnings }. A clean segment is
  // { activity, minutes, with: [ids], portion, amount }. Never throws.
  //   - unknown ids are replaced by `like` if it is a known id, else by "idle" (with a warning);
  //   - minutes are rounded and clamped; segments without a usable positive duration are dropped;
  //   - at most BODY_MAX_SEGMENTS segments; `with` keeps up to BODY_MAX_SECONDARY known, compatible activities.
  function normalizeSegments(raw) {
    const warnings = [];
    const segments = [];
    const list = Array.isArray(raw) ? raw : [];
    for (const item of list) {
      if (!item || typeof item !== "object") { warnings.push("segment ignored: not an object"); continue; }
      const minutes = Math.round(Number(item.minutes));
      if (!Number.isFinite(minutes) || minutes <= 0) { warnings.push("segment ignored: no positive duration"); continue; }
      let id = typeof item.activity === "string" ? item.activity.trim() : "";
      if (!BODY_ACTIVITIES[id]) {
        const like = typeof item.like === "string" ? item.like.trim() : "";
        const fallback = BODY_ACTIVITIES[like] ? like : "idle";
        warnings.push(`unknown activity "${id}": using "${fallback}"`);
        id = fallback;
      }
      const secondary = [];
      for (const other of Array.isArray(item.with) ? item.with : []) {
        if (secondary.length >= BODY_MAX_SECONDARY) break;
        if (!BODY_ACTIVITIES[other] || other === id || secondary.includes(other)) {
          warnings.push(`"with" ignored: unknown or repeated activity "${other}"`);
        } else if (![id, ...secondary].every((used) => compatible(used, other))) {
          warnings.push(`"with" ignored: "${other}" cannot be done together with "${id}"`);
        } else secondary.push(other);
      }
      const portion = (kind) => {
        const value = typeof item.portion === "string" ? item.portion : typeof item.amount === "string" ? item.amount : "";
        return BODY_PORTIONS[kind][value] ? value : BODY_DEFAULT_PORTION;
      };
      const effect = BODY_ACTIVITIES[id].effect;
      segments.push({
        activity: id,
        minutes: Math.min(minutes, BODY_MAX_SEGMENT_MINUTES),
        with: secondary,
        portion: effect === "eat" || effect === "drink" ? portion(effect) : null,
      });
    }
    if (segments.length > BODY_MAX_SEGMENTS) {
      warnings.push(`only the first ${BODY_MAX_SEGMENTS} segments are used`);
      segments.length = BODY_MAX_SEGMENTS;
    }
    return { segments, warnings };
  }

  // Two activities can be done together if their channels do not overlap.
  function compatible(a, b) {
    return !BODY_ACTIVITIES[a].channels.some((c) => BODY_ACTIVITIES[b].channels.includes(c));
  }

  // 1 = perfect sleep. Discomforts (full bladder, stress, pain, hunger) reduce what sleep recovers.
  function sleepQuality(values) {
    let q = 1;
    for (const p of BODY_SLEEP_QUALITY.penalties) q -= p.weight * clamp((values[p.tracker] - p.from) / p.span, 0, 1);
    return Math.max(BODY_SLEEP_QUALITY.min, q);
  }

  function rateOf(activityId, trackerId) {
    const rates = BODY_ACTIVITIES[activityId].rates;
    return rates && trackerId in rates ? rates[trackerId] : BODY_TRACKER_BY_ID[trackerId].baseDriftPerHour;
  }

  // Advances the body through a list of segments starting at `clockMs`.
  //   state     the current body (not modified: a modified copy is returned)
  //   segments  raw segments (see normalizeSegments)
  //   rng       seeded Rng, used for the variance of each segment (one draw per segment); may be null
  //   options   { variance: false } turns the variance off (tests)
  // Returns { state, clockMs (end), elapsedMinutes, crossings, journal, warnings }.
  //   crossings: every change of displayed band, in order: { id, from, to, up, atMs, segment }
  // Rates are integrated in sub-steps of at most BODY_SUBSTEP_MINUTES. The circadian offset and the bands are refreshed
  // after each sub-step.
  function integrate(state, rawSegments, clockMs, rng, options) {
    const useVariance = !(options && options.variance === false) && !!rng;
    const { segments, warnings } = normalizeSegments(rawSegments);
    const next = clone(state);
    const hero = next.hero;
    const v = next.values;
    const crossings = [];
    const journal = {
      startMs: clockMs,
      before: { values: clone(state.values), felt: { sleepiness: felt(state, "sleepiness") } },
      rngBefore: rng ? rng.getState() : null,
      segments: [],
    };
    let t = clockMs;
    let elapsed = 0;

    segments.forEach((seg, segIndex) => {
      const profile = BODY_ACTIVITIES[seg.activity];
      const variance = useVariance ? rng.range(1 - BODY_VARIANCE, 1 + BODY_VARIANCE) : 1;
      const steps = Math.ceil(seg.minutes / BODY_SUBSTEP_MINUTES);
      const stepMinutes = seg.minutes / steps;
      const segStart = t;
      let lastQuality = null;
      for (let k = 0; k < steps; k++) {
        const hours = stepMinutes / 60;
        const quality = profile.sleeping ? sleepQuality(v) : 1;
        if (profile.sleeping) lastQuality = quality;
        for (const id of BODY_INTEGRATED_TRACKERS) {
          let rate = rateOf(seg.activity, id);
          for (const other of seg.with) rate += BODY_SECONDARY_WEIGHT * (rateOf(other, id) - BODY_TRACKER_BY_ID[id].baseDriftPerHour);
          rate *= variance;
          if ((id === "hunger" || id === "thirst") && rate > 0) rate *= hero.metabolism;
          else if (id === "bladder" && rate > 0) rate *= hero.bladder;
          else if (id === "discomfort" && rate > 0) rate *= hero.sensitivity;
          else if (id === "willpower" && rate < 0) rate /= hero.selfControl;
          else if (id === "sleepiness" && profile.sleeping && rate < 0) rate *= quality;
          v[id] += rate * hours;
        }
        const fraction = stepMinutes / seg.minutes;
        if (profile.effect === "eat") v.hunger -= BODY_PORTIONS.eat[seg.portion] * fraction;
        else if (profile.effect === "drink") {
          const relief = BODY_PORTIONS.drink[seg.portion] * fraction;
          v.thirst -= relief;
          v.bladder += relief * BODY_DRINK_BLADDER_FACTOR;
        } else if (profile.effect === "toilet") v.bladder *= 1 - 1 / (steps - k); // reaches 0 on the last sub-step
        for (const id of BODY_INTEGRATED_TRACKERS) {
          const tr = BODY_TRACKER_BY_ID[id];
          v[id] = clamp(v[id], tr.min, tr.max);
        }
        const stepEnd = segStart + Math.round(((k + 1) * stepMinutes) * 60000);
        const previous = { ...next.bands };
        updateBands(next, stepEnd);
        for (const tr of BODY_TRACKERS) {
          if (next.bands[tr.id] !== previous[tr.id]) {
            crossings.push({ id: tr.id, from: previous[tr.id], to: next.bands[tr.id], up: next.bands[tr.id] > previous[tr.id], atMs: stepEnd, segment: segIndex });
          }
        }
        t = stepEnd;
      }
      elapsed += seg.minutes;
      journal.segments.push({ activity: seg.activity, minutes: seg.minutes, with: seg.with.slice(), portion: seg.portion, variance, sleepQuality: lastQuality });
    });

    journal.endMs = t;
    journal.after = { values: clone(next.values), felt: { sleepiness: felt(next, "sleepiness") } };
    journal.rngAfter = rng ? rng.getState() : null;
    journal.warnings = warnings.slice();
    return { state: next, clockMs: t, elapsedMinutes: elapsed, crossings, journal, warnings };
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

    const state = { version: VERSION, values: {}, hero, bands: {}, circadian: 0 };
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
    return updateBands(state, Number.isFinite(clockMs) ? clockMs : undefined);
  }

  // ---- Snapshots and persistence ----

  // A deep copy, safe to keep while the state keeps changing (undo).
  function snapshot(state) { return clone(state); }
  function restore(snap) { return clone(snap); }

  // Raw data (from an import) -> a valid state, or null if the tracker values are missing or not numbers.
  // Out-of-range values are clamped; bad hero traits get neutral defaults; bands are kept if valid, else recomputed.
  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || !raw.values || typeof raw.values !== "object") return null;
    const state = { version: VERSION, values: {}, hero: {}, bands: {}, circadian: 0 };
    if (typeof raw.circadian === "number" && Number.isFinite(raw.circadian)) {
      const limit = BODY_CIRCADIAN.a1 + BODY_CIRCADIAN.a2;
      state.circadian = clamp(raw.circadian, -limit, limit);
    }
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
      state.bands[t.id] = Number.isInteger(b) && b >= 0 && b < t.bands.length ? b : bandIndex(t.id, felt(state, t.id));
    }
    return state;
  }

  return {
    VERSION, init, set, add, bandIndex, updateBands, felt, circadian, signifiers, toPrompt,
    normalizeSegments, compatible, sleepQuality, integrate, snapshot, restore, sanitize,
  };
})();
