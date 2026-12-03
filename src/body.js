// Body / mood module (v1, milestones M1-M4): state, hero traits and temperament, signifiers, time integration, appetites, events and mood. Pure logic: no DOM, no AI.
// Data and tuning are in body-data.js; randomness comes from a seeded Rng (rng.js).
//
// State shape (JSON-friendly, goes into snapshots and exports):
//   { version, values: { <trackerId>: number }, hero: { metabolism, bladder, sensitivity, reactivity, selfControl,
//     chronotypeShiftHours, guiltProne, adult, appetites: { <urgeTrackerId>: level }, viceKind },
//     bands: { <trackerId>: bandIndex }, circadian, cues: { <urgeTrackerId>: number },
//     offsets: [{ type, startMs, amount, halfLifeHours }]   decaying mood offsets of events
//     masks: [{ tracker, startMs, untilMs, drop }]          perception filters (displayed band lowered)
//     maskDrop: { <trackerId>: bands }                      active masks at the last updateBands
//     recent: [{ type, atMs }]                              recent events, for the diminishing returns }
// `values.mood` is DERIVED (offsets and need pressure): it is recomputed by updateBands(state, clockMs).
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

  // The value the hero feels (and that the bands are based on): the stored value, plus the circadian offset for
  // sleepiness and the temporary cue for the urges.
  function felt(state, id) {
    const t = BODY_TRACKER_BY_ID[id];
    let v = state.values[id];
    if (id === "sleepiness") v += state.circadian || 0;
    if (state.cues && state.cues[id]) v += state.cues[id];
    return clamp(v, t.min, t.max);
  }

  // ---- Mood, masks ----

  // Mood from the decaying event offsets and the pressure of the unmet needs (see BODY_MOOD).
  function computeMood(state, clockMs) {
    let m = BODY_MOOD.baseline;
    for (const o of state.offsets || []) {
      const ageHours = Math.max(0, clockMs - o.startMs) / 3600000;
      m += o.amount * Math.pow(0.5, ageHours / o.halfLifeHours);
    }
    let pressure = 0;
    for (const id of BODY_MOOD.needTrackers) pressure += BODY_MOOD.weight * Math.max(0, felt(state, id) - BODY_MOOD.from);
    return m - Math.min(pressure, BODY_MOOD.cap);
  }

  // For each tracker, how many bands the active masks lower its displayed band by (the largest one).
  function activeMaskDrops(state, clockMs) {
    const drops = {};
    for (const m of state.masks || []) {
      if (m.startMs <= clockMs && clockMs < m.untilMs) drops[m.tracker] = Math.max(drops[m.tracker] || 0, m.drop);
    }
    return drops;
  }

  // Forgets what has no effect any more: offsets long decayed, expired masks, old recent events.
  function prune(state, clockMs) {
    state.offsets = (state.offsets || []).filter((o) => clockMs - o.startMs <= 8 * o.halfLifeHours * 3600000);
    state.masks = (state.masks || []).filter((m) => m.untilMs > clockMs);
    state.recent = (state.recent || []).filter((r) => clockMs - r.atMs < BODY_REPEAT_HOURS * 3600000);
  }

  // The band the player sees: the real band, lowered while a perception mask is active.
  function shownBand(state, id) {
    const band = Number.isInteger(state.bands[id]) ? state.bands[id] : bandIndex(id, felt(state, id));
    return Math.max(0, band - ((state.maskDrop && state.maskDrop[id]) || 0));
  }

  // Recomputes the displayed band of every tracker, starting from the remembered ones. With a clock, the clock-dependent
  // parts are refreshed first: the circadian offset, the active masks, the mood (and old events are forgotten).
  function updateBands(state, clockMs) {
    if (clockMs !== undefined) {
      state.circadian = circadian(clockMs, state.hero);
      state.maskDrop = activeMaskDrops(state, clockMs);
      const t = BODY_TRACKER_BY_ID.mood;
      state.values.mood = clamp(computeMood(state, clockMs), t.min, t.max);
      prune(state, clockMs);
    }
    for (const t of BODY_TRACKERS) state.bands[t.id] = bandIndex(t.id, felt(state, t.id), state.bands[t.id]);
    return state;
  }

  // Trackers that are not in a neutral (displayed) band: [{ id, band, label }], in the order of BODY_TRACKERS.
  function signifiers(state) {
    const out = [];
    for (const t of BODY_TRACKERS) {
      const band = shownBand(state, t.id);
      const label = t.bands[band].label;
      if (label) out.push({ id: t.id, band, label });
    }
    return out;
  }

  // Facts about the urges the hero is fighting, for the prompt: strong urges, low willpower, and the moment the hero
  // can no longer hold back. Empty when there is nothing to say.
  function pressures(state) {
    const R = BODY_RESIST;
    const strong = [];
    const holdBack = [];
    for (const id of BODY_APPETITE_IDS) {
      if ((BODY_APPETITE_STRENGTH[state.hero.appetites[id]] || 0) === 0) continue;
      const urge = felt(state, id);
      if (urge >= R.pressureFrom) strong.push({ id, urge });
      if (urge >= R.holdBackUrge) holdBack.push({ id, urge });
    }
    strong.sort((a, b) => b.urge - a.urge);
    holdBack.sort((a, b) => b.urge - a.urge);
    const facts = [];
    for (const u of strong) facts.push(`${BODY_APPETITES[u.id].label} is strong, resisting takes real effort`);
    if (strong.length && state.values.willpower <= R.lowWillpower) facts.push("willpower is low, so resisting is hard");
    if (state.values.willpower <= 0.5) {
      for (const u of holdBack) facts.push(`the hero can no longer hold back against ${BODY_APPETITES[u.id].label}`);
    }
    return facts;
  }

  // The state lines for the narration prompt: "Hero feels: ..." and "Pressures: ...". Empty string when all is neutral.
  function toPrompt(state) {
    const lines = [];
    const items = signifiers(state);
    if (items.length) lines.push("Hero feels: " + items.map((s) => s.label).join("; ") + ".");
    const facts = pressures(state);
    if (facts.length) lines.push("Pressures: " + facts.join("; ") + ".");
    return lines.join("\n");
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


  // ---- Appetites (M3) ----

  const hasAppetite = (state, id) => !!BODY_APPETITES[id] && (BODY_APPETITE_STRENGTH[state.hero.appetites[id]] || 0) > 0;

  // A cue (something seen, smelled, remembered) bumps the felt urge temporarily; the bump fades with the appetite's
  // half-life during `integrate`. Returns false if the hero has no such appetite or the amount is not usable.
  function cue(state, id, amount) {
    if (!hasAppetite(state, id) || typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return false;
    state.cues[id] = Math.min(BODY_CUE_MAX, (state.cues[id] || 0) + amount);
    state.bands[id] = bandIndex(id, felt(state, id), state.bands[id]);
    return true;
  }

  // The hero gives in to an urge: it drops at once. `guilt` says that a guilt-prone hero regrets it; with `clockMs`, the
  // regret is applied as a light `shame` event (mood offset). Works in place, like `set`.
  function giveIn(state, id, clockMs) {
    if (!hasAppetite(state, id)) return { ok: false, relieved: 0, guilt: false };
    const before = state.values[id];
    state.values[id] = before * BODY_GIVE_IN_FACTOR;
    state.cues[id] = 0;
    state.bands[id] = bandIndex(id, felt(state, id), state.bands[id]);
    const guilt = !!state.hero.guiltProne && !!BODY_APPETITES[id].guiltIfProne;
    if (guilt && Number.isFinite(clockMs)) {
      for (const key of ["offsets", "masks", "recent"]) if (!Array.isArray(state[key])) state[key] = [];
      applyEventsInto(state, [{ type: "shame", intensity: 1 }], clockMs);
      updateBands(state, clockMs);
    }
    return { ok: true, relieved: before - state.values[id], guilt };
  }

  // ---- Events (M4) ----

  function shownBands(state) {
    const out = {};
    for (const t of BODY_TRACKERS) out[t.id] = shownBand(state, t.id);
    return out;
  }

  // The changes of displayed band between a previous `shownBands` and the current state: [{ id, from, to, up }].
  function bandChanges(previous, state) {
    const out = [];
    for (const t of BODY_TRACKERS) {
      const to = shownBand(state, t.id);
      if (to !== previous[t.id]) out.push({ id: t.id, from: previous[t.id], to, up: to > previous[t.id] });
    }
    return out;
  }

  // Raw events from the AI -> { events, ignored }. A clean event is { type, intensity (1..3), appetite }.
  // Never throws. Unknown types, unusable intensities and events beyond BODY_MAX_EVENTS are ignored, with a reason.
  function normalizeEvents(raw) {
    const events = [];
    const ignored = [];
    for (const item of Array.isArray(raw) ? raw : []) {
      if (!item || typeof item !== "object") { ignored.push({ reason: "not an object", raw: item }); continue; }
      const type = typeof item.type === "string" ? item.type.trim() : "";
      if (!BODY_EVENTS[type]) { ignored.push({ reason: "unknown type", type }); continue; }
      let intensity = item.intensity;
      if (typeof intensity === "string") {
        const word = intensity.trim().toLowerCase();
        intensity = BODY_INTENSITY_WORDS[word] !== undefined ? BODY_INTENSITY_WORDS[word] : Number(word);
      }
      if (typeof intensity !== "number" || !Number.isFinite(intensity) || Math.round(intensity) < 1) { ignored.push({ reason: "invalid intensity", type }); continue; }
      intensity = Math.min(3, Math.round(intensity));
      if (events.length >= BODY_MAX_EVENTS) { ignored.push({ reason: "too many events", type }); continue; }
      const alias = typeof item.appetite === "string" ? BODY_APPETITE_ALIASES[item.appetite.trim()] : undefined;
      events.push({ type, intensity, appetite: alias || BODY_EVENTS[type].defaultAppetite || null });
    }
    return { events, ignored };
  }

  // Applies events to `state` IN PLACE (see applyEvents, which works on a copy). Returns { applied, ignored }.
  function applyEventsInto(state, rawEvents, clockMs) {
    const { events, ignored } = normalizeEvents(rawEvents);
    const hero = state.hero;
    updateBands(state, clockMs); // time-dependent parts first (decayed mood, expired masks, circadian)
    const amplify = felt(state, "sleepiness") > BODY_AMPLIFY_FROM || state.values.stress > BODY_AMPLIFY_FROM;
    const repeatMs = BODY_REPEAT_HOURS * 3600000;

    // 1. Mood amounts, then the caps on the positive and on the negative total of the turn.
    const planned = events.map((ev) => {
      const def = BODY_EVENTS[ev.type];
      const repeated = state.recent.some((r) => r.type === ev.type && clockMs - r.atMs >= 0 && clockMs - r.atMs < repeatMs);
      state.recent.push({ type: ev.type, atMs: clockMs }); // so a repeat in the same turn counts too
      const factor = repeated ? BODY_REPEAT_FACTOR : 1;
      let mood = def.mood ? def.mood[ev.intensity - 1] * factor * hero.reactivity : 0;
      if (mood < 0 && amplify) mood *= BODY_NEGATIVE_AMPLIFY;
      return { ev, def, factor, mood };
    });
    const positive = planned.reduce((a, p) => a + Math.max(0, p.mood), 0);
    const negative = planned.reduce((a, p) => a + Math.min(0, p.mood), 0);
    const positiveScale = positive > BODY_MOOD_TURN_CAP ? BODY_MOOD_TURN_CAP / positive : 1;
    const negativeScale = negative < -BODY_MOOD_TURN_CAP ? -BODY_MOOD_TURN_CAP / negative : 1;

    // 2. Effects, offsets, masks.
    const moved = {}; // points moved per tracker this turn, for the per-tracker cap
    const room = (id, wanted) => {
      const allowed = Math.max(0, BODY_TRACKER_TURN_CAP - (moved[id] || 0));
      const used = Math.min(Math.abs(wanted), allowed);
      moved[id] = (moved[id] || 0) + used;
      return Math.sign(wanted) * used;
    };
    const applied = [];
    for (const p of planned) {
      const { ev, def, factor } = p;
      const mood = p.mood * (p.mood > 0 ? positiveScale : negativeScale);
      const entry = { type: ev.type, intensity: ev.intensity, factor, mood, effects: {}, cue: null, mask: 0 };
      if (mood !== 0) state.offsets.push({ type: ev.type, startMs: clockMs, amount: mood, halfLifeHours: def.halfLifeHours });
      for (const id of Object.keys(def.effects)) {
        if (BODY_TRACKER_BY_ID[id].kind === "urge" && !hasAppetite(state, id)) continue; // nothing to relieve
        const delta = room(id, def.effects[id][ev.intensity - 1] * factor);
        const before = state.values[id];
        state.values[id] = clamp(before + delta, BODY_TRACKER_BY_ID[id].min, BODY_TRACKER_BY_ID[id].max);
        entry.effects[id] = state.values[id] - before;
      }
      if (def.cue) {
        const id = ev.appetite;
        const amount = room(id, def.cue[ev.intensity - 1] * factor);
        entry.cue = cue(state, id, amount) ? { appetite: id, amount } : null;
      }
      if (def.relieve) {
        const id = ev.appetite;
        if (hasAppetite(state, id)) {
          const before = state.values[id];
          state.values[id] = before * (1 - def.relieve[ev.intensity - 1]);
          state.cues[id] = 0;
          entry.relieved = { appetite: id, amount: before - state.values[id] };
          // A guilt-prone hero regrets a satisfied urge that carries guilt: a light shame, once per event.
          if (state.hero.guiltProne && BODY_APPETITES[id].guiltIfProne) {
            const shame = BODY_EVENTS.shame;
            state.offsets.push({ type: "shame", startMs: clockMs, amount: shame.mood[0], halfLifeHours: shame.halfLifeHours });
            entry.guilt = true;
          }
        } else entry.relieved = null;
      }
      if (def.mask && def.mask.minutes[ev.intensity - 1] > 0) {
        const minutes = def.mask.minutes[ev.intensity - 1];
        for (const id of def.mask.trackers) state.masks.push({ tracker: id, startMs: clockMs, untilMs: clockMs + minutes * 60000, drop: def.mask.dropBands });
        entry.mask = minutes;
      }
      applied.push(entry);
    }
    return { applied, ignored };
  }

  // Applies the events reported by the AI at `clockMs`. Returns a modified copy:
  // { state, applied, ignored, crossings, journal }. Never throws on bad events.
  function applyEvents(state, rawEvents, clockMs) {
    const next = clone(state);
    for (const key of ["offsets", "masks", "recent"]) if (!Array.isArray(next[key])) next[key] = [];
    const moodBefore = next.values.mood;
    updateBands(next, clockMs);
    const previous = shownBands(next);
    const { applied, ignored } = applyEventsInto(next, rawEvents, clockMs);
    updateBands(next, clockMs);
    const crossings = bandChanges(previous, next).map((c) => ({ ...c, atMs: clockMs, segment: null }));
    const journal = { atMs: clockMs, moodBefore, moodAfter: next.values.mood, applied: clone(applied), ignored: clone(ignored) };
    return { state: next, applied, ignored, crossings, journal };
  }

  // ---- Time integration (M2) ----

  // The activity a free word stands for ("walking" -> walk, "sold" is not guessed): an id, an alias, with the usual endings removed. Null if none.
  function activityLike(text) {
    const w = String(text || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!w) return null;
    if (BODY_ACTIVITIES[w]) return w;
    const stems = [w, w.replace(/(ing|ed|es|s)$/, ""), w.replace(/ing$/, "e"), w.replace(/(.)\1(ing|ed)$/, "$1"), w.replace(/ied$/, "y")];
    for (const t of stems) {
      if (BODY_ACTIVITIES[t]) return t;
      if (BODY_ACTIVITY_ALIASES[t]) return BODY_ACTIVITY_ALIASES[t];
    }
    return null;
  }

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
        const fallback = activityLike(item.like) || activityLike(id) || "idle";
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
  //   options   { variance: false } turns the variance off (tests);
  //             { interrupt: false } turns the cutting of sleep off (tests);
  //             { alarmMs } a wake-up time: a sleep running past it is cut exactly there;
  //             { environment(info) } extra rates per hour { discomfort, stress... } from the surroundings, called for every sub-step
  //             with { startMs, endMs, minutes, hours, activity, segment }
  // Returns { state, clockMs (end), elapsedMinutes, crossings, interrupted, journal, warnings }.
  //   crossings:    every change of displayed band, in order: { id, from, to, up, atMs, segment }
  //   interrupted:  null, or { reason, segment, atMs, minutesDone, minutesPlanned } when a sleep was cut (the segments
  //                 after it are NOT applied, and `elapsedMinutes` is the real elapsed time).
  // Rates are integrated in sub-steps of at most BODY_SUBSTEP_MINUTES (whole minutes at the end of each segment). The
  // circadian offset, the cues and the bands are refreshed after each sub-step; a sleep is cut at the end of the sub-step
  // where a wake-up condition is met (the alarm cuts exactly).
  function integrate(state, rawSegments, clockMs, rng, options) {
    const opts = options || {};
    const useVariance = opts.variance !== false && !!rng;
    const interrupt = opts.interrupt !== false;
    const alarmMs = Number.isFinite(opts.alarmMs) ? opts.alarmMs : null;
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
    let interrupted = null;

    outer:
    for (let segIndex = 0; segIndex < segments.length; segIndex++) {
      const seg = segments[segIndex];
      const profile = BODY_ACTIVITIES[seg.activity];
      const variance = useVariance ? rng.range(1 - BODY_VARIANCE, 1 + BODY_VARIANCE) : 1;
      const steps = Math.ceil(seg.minutes / BODY_SUBSTEP_MINUTES);
      const plannedStep = seg.minutes / steps;
      const segStart = t;
      let lastQuality = null;
      let doneMinutes = 0;
      for (let k = 0; k < steps; k++) {
        let stepMinutes = plannedStep;
        let stepEnd = segStart + Math.round((k + 1) * plannedStep) * 60000;
        let alarmHit = false;
        if (interrupt && profile.sleeping && alarmMs !== null && alarmMs > t && alarmMs <= stepEnd) {
          stepMinutes = (alarmMs - t) / 60000;
          stepEnd = alarmMs;
          alarmHit = true;
        }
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
          const slow = BODY_TRACKER_BY_ID[id].slowAbove;
          if (slow && rate > 0) rate *= 1 - (1 - slow.factor) * clamp((v[id] - slow.from) / (BODY_TRACKER_BY_ID[id].max - slow.from), 0, 1);
          v[id] += rate * hours;
        }
        if (opts.environment) {
          // Extra rates per hour from the surroundings (the clothes, the weather: see clothing-comfort.js), added as they are.
          const env = opts.environment({ startMs: t, endMs: stepEnd, minutes: stepMinutes, hours, activity: seg.activity, segment: segIndex });
          if (env) for (const id of BODY_INTEGRATED_TRACKERS) if (Number.isFinite(env[id])) v[id] += env[id] * hours;
        }
        const fraction = stepMinutes / seg.minutes;
        if (profile.effect === "eat") {
          v.hunger -= BODY_PORTIONS.eat[seg.portion] * fraction;
          v.thirst -= BODY_PORTIONS.eat[seg.portion] * fraction * BODY_EAT_THIRST_FACTOR;
        }
        else if (profile.effect === "drink") {
          const relief = BODY_PORTIONS.drink[seg.portion] * fraction;
          v.thirst -= relief;
          v.bladder += relief * BODY_DRINK_BLADDER_FACTOR;
        } else if (profile.effect === "toilet") v.bladder *= 1 - 1 / (steps - k); // reaches 0 on the last sub-step

        for (const id of BODY_INTEGRATED_TRACKERS) {
          const tr = BODY_TRACKER_BY_ID[id];
          v[id] = clamp(v[id], tr.min, tr.max);
        }

        // Appetites: build-up, relief, fading cues.
        for (const id of BODY_APPETITE_IDS) {
          const strength = BODY_APPETITE_STRENGTH[hero.appetites[id]] || 0;
          if (strength === 0) { v[id] = 0; next.cues[id] = 0; continue; }
          const def = BODY_APPETITES[id];
          let rise = def.rise;
          for (const d of def.drivers) rise += d.weight * clamp((v[d.tracker] - d.from) / d.span, 0, 1.2);
          let amp = 1;
          for (const key of Object.keys(def.amplifiers)) {
            amp += key === "lowWillpower" ? def.amplifiers[key] * (1 - v.willpower / 100) : def.amplifiers[key] * (v[key] / 100);
          }
          let suppression = 1;
          for (const p of def.suppress) suppression -= p.weight * clamp((v[p.tracker] - p.from) / p.span, 0, 1);
          let build = rise * strength * amp * Math.max(0, suppression);
          if (profile.sleeping) build *= def.sleepFactor;
          let activity = def.activityRates[seg.activity] || 0;
          for (const other of seg.with) activity += BODY_SECONDARY_WEIGHT * (def.activityRates[other] || 0);
          if (activity > 0) activity *= strength;
          v[id] += ((build + activity) * variance - def.decay) * hours;
          if (profile.effect && def.relievedByEffect[profile.effect]) {
            v[id] -= BODY_PORTIONS[profile.effect][seg.portion] * fraction * def.relievedByEffect[profile.effect];
          }
          next.cues[id] = (next.cues[id] || 0) * Math.pow(0.5, hours / def.cueHalfLifeHours);
          v[id] = clamp(v[id], 0, 100);
        }

        // Resisting costs willpower (not while asleep).
        if (!profile.sleeping) {
          let drain = 0;
          for (const id of BODY_APPETITE_IDS) {
            const excess = felt(next, id) - BODY_RESIST.from;
            if (excess > 0) drain += excess * BODY_RESIST.drainPerPointHour;
          }
          v.willpower = clamp(v.willpower - (drain * hours) / hero.selfControl, 0, 100);
        }

        const previous = shownBands(next);
        updateBands(next, stepEnd);
        for (const c of bandChanges(previous, next)) crossings.push({ ...c, atMs: stepEnd, segment: segIndex });
        t = stepEnd;
        doneMinutes = (t - segStart) / 60000;

        if (interrupt && profile.sleeping) {
          let reason = null;
          if (v.bladder > BODY_SLEEP_WAKE.bladder) reason = "bladder";
          else if (v.hunger > BODY_SLEEP_WAKE.hunger) reason = "hunger";
          else if (alarmHit) reason = "alarm";
          else if (felt(next, "sleepiness") <= BODY_SLEEP_WAKE.restedBelow && doneMinutes >= (profile.minSleepMinutes || 0)) reason = "rested"; // felt: the body clock keeps a night sleeper asleep
          if (reason && (k < steps - 1 || alarmHit)) {
            interrupted = { reason, segment: segIndex, atMs: t, minutesDone: doneMinutes, minutesPlanned: seg.minutes };
            elapsed += doneMinutes;
            journal.segments.push({ activity: seg.activity, minutes: doneMinutes, plannedMinutes: seg.minutes, with: seg.with.slice(), portion: seg.portion, variance, sleepQuality: lastQuality });
            break outer;
          }
        }
      }
      elapsed += seg.minutes;
      journal.segments.push({ activity: seg.activity, minutes: seg.minutes, plannedMinutes: seg.minutes, with: seg.with.slice(), portion: seg.portion, variance, sleepQuality: lastQuality });
    }

    journal.endMs = t;
    journal.interrupted = interrupted;
    journal.after = { values: clone(next.values), felt: { sleepiness: felt(next, "sleepiness") } };
    journal.rngAfter = rng ? rng.getState() : null;
    journal.warnings = warnings.slice();
    return { state: next, clockMs: t, elapsedMinutes: elapsed, crossings, interrupted, journal, warnings };
  }

  // ---- Creation ----

  // Draws the level of every appetite. Most characters are low or normal, few marked, very few obsessive, at most one
  // obsessive; some have none. Low self-control makes marked / obsessive levels more likely.
  function drawAppetites(rng, hero) {
    const appetites = {};
    for (const id of BODY_APPETITE_IDS) {
      const table = BODY_APPETITES[id].table;
      const lowControl = hero.selfControl < BODY_LOW_SELF_CONTROL;
      const weights = BODY_APPETITE_LEVELS.map((level) => {
        const w = table[level] || 0;
        return lowControl && (level === "marked" || level === "obsessive") ? w * BODY_LOW_SELF_CONTROL_BOOST : w;
      });
      const total = weights.reduce((a, b) => a + b, 0);
      let r = rng.next() * total;
      let chosen = BODY_APPETITE_LEVELS[weights.findIndex((w) => w > 0)];
      for (let i = 0; i < weights.length; i++) {
        if (weights[i] > 0 && r < weights[i]) { chosen = BODY_APPETITE_LEVELS[i]; break; }
        r -= weights[i];
      }
      appetites[id] = chosen;
    }
    if (!hero.adult) appetites.desire = "none";
    let seenObsessive = false;
    for (const id of BODY_APPETITE_IDS) {
      if (appetites[id] !== "obsessive") continue;
      if (seenObsessive) appetites[id] = "marked"; else seenObsessive = true;
    }
    return appetites;
  }

  function drawHero(rng, adult) {
    const hero = {};
    for (const key of BODY_HERO_MULTIPLIERS) hero[key] = rng.range(1 - BODY_HERO_SPREAD, 1 + BODY_HERO_SPREAD);
    hero.chronotypeShiftHours = rng.range(-BODY_CHRONOTYPE_MAX_SHIFT_HOURS, BODY_CHRONOTYPE_MAX_SHIFT_HOURS);
    hero.guiltProne = rng.chance(BODY_GUILT_PRONE_CHANCE);
    hero.adult = adult !== false;
    hero.appetites = drawAppetites(rng, hero);
    hero.viceKind = hero.appetites.viceUrge === "none" ? null : rng.pick(BODY_VICE_KINDS);
    return hero;
  }

  function hourOfDay(clockMs) {
    const d = new Date(clockMs);
    return d.getUTCHours() + d.getUTCMinutes() / 60;
  }

  // A new body for a hero starting at `clockMs`: traits drawn from `rng`, starting values plausible for the hour and for the
  // `startState` (calm unless the setup says otherwise, see BODY_START_PROFILES).
  function init(rng, { clockMs, adult, startState } = {}) {
    const S = BODY_START;
    const hero = drawHero(rng, adult);
    const state0 = BODY_START_PROFILES[startState] ? startState : "calm";
    const h = Number.isFinite(clockMs) ? hourOfDay(clockMs) : 9;
    const spread = state0 === "calm" ? S.calmJitter : S.jitter;
    const jitter = () => rng.range(-spread, spread);

    let sinceMeal = Infinity;
    for (const meal of S.mealHours) sinceMeal = Math.min(sinceMeal, (h - meal + 24) % 24);
    sinceMeal = Math.min(sinceMeal, S.maxHoursSinceMeal);
    // Awake time counts from the hero's own wake-up hour; a start a few hours BEFORE it (an early riser) is the moment of waking, not 23 hours awake.
    const wake = S.usualWakeHour + hero.chronotypeShiftHours;
    const beforeWake = (wake - h + 24) % 24;
    const awake = beforeWake > 0 && beforeWake <= S.earlyRiserHours ? 0.5 : Math.min((h - wake + 24) % 24, S.maxHoursAwake);

    const state = { version: VERSION, values: {}, hero, bands: {}, circadian: 0, cues: {}, offsets: [], masks: [], maskDrop: {}, recent: [] };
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
    // The start state: every state begins from the calm values (the hour-based values kept within the calm ranges), then the state sets
    // what the setup describes (tired: sleepiness, hungover: thirst and aches...).
    for (const id of Object.keys(BODY_START_PROFILES.calm)) {
      const [lo, hi] = BODY_START_PROFILES.calm[id];
      startValues[id] = clamp(startValues[id], lo, hi);
    }
    if (state0 !== "calm") for (const [id, [lo, hi]] of Object.entries(BODY_START_PROFILES[state0])) startValues[id] = rng.range(lo, hi);
    const strength = (id) => BODY_APPETITE_STRENGTH[hero.appetites[id]] || 0;
    startValues.craving = (startValues.hunger * 0.3 + jitter()) * strength("craving");
    startValues.desire = (10 + jitter()) * strength("desire");
    startValues.contactNeed = (8 + jitter()) * strength("contactNeed");
    startValues.solitudeNeed = (5 + jitter()) * strength("solitudeNeed");
    startValues.viceUrge = (8 + jitter()) * strength("viceUrge");
    for (const t of BODY_TRACKERS) state.values[t.id] = clamp(startValues[t.id], t.min, t.max);
    for (const id of BODY_APPETITE_IDS) state.cues[id] = 0;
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
    const state = { version: VERSION, values: {}, hero: {}, bands: {}, circadian: 0, cues: {}, offsets: [], masks: [], maskDrop: {}, recent: [] };
    if (typeof raw.circadian === "number" && Number.isFinite(raw.circadian)) {
      const limit = BODY_CIRCADIAN.a1 + BODY_CIRCADIAN.a2;
      state.circadian = clamp(raw.circadian, -limit, limit);
    }
    for (const t of BODY_TRACKERS) {
      const v = raw.values[t.id];
      if (typeof v !== "number" || !Number.isFinite(v)) {
        if (t.kind === "urge" && v === undefined) { state.values[t.id] = 0; continue; } // urges added after a save: start at 0
        return null;
      }
      state.values[t.id] = clamp(v, t.min, t.max);
    }
    const rawHero = raw.hero && typeof raw.hero === "object" ? raw.hero : {};
    const num = (v, fallback, lo, hi) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback);
    for (const key of BODY_HERO_MULTIPLIERS) {
      state.hero[key] = num(rawHero[key], 1, 1 - BODY_HERO_SPREAD, 1 + BODY_HERO_SPREAD);
    }
    state.hero.chronotypeShiftHours = num(rawHero.chronotypeShiftHours, 0, -BODY_CHRONOTYPE_MAX_SHIFT_HOURS, BODY_CHRONOTYPE_MAX_SHIFT_HOURS);
    state.hero.guiltProne = rawHero.guiltProne === true;
    state.hero.adult = rawHero.adult !== false;
    // Missing or invalid appetite levels become "none" (a surprise urge is worse than a missing one); food is never none.
    const rawAppetites = rawHero.appetites && typeof rawHero.appetites === "object" ? rawHero.appetites : {};
    state.hero.appetites = {};
    for (const id of BODY_APPETITE_IDS) {
      const level = BODY_APPETITE_LEVELS.includes(rawAppetites[id]) ? rawAppetites[id] : id === "craving" ? "normal" : "none";
      state.hero.appetites[id] = id === "craving" && level === "none" ? "low" : level;
    }
    let obsessive = false; // at most one obsessive appetite
    for (const id of BODY_APPETITE_IDS) {
      if (state.hero.appetites[id] !== "obsessive") continue;
      if (obsessive) state.hero.appetites[id] = "marked"; else obsessive = true;
    }
    if (!state.hero.adult) state.hero.appetites.desire = "none";
    state.hero.viceKind = BODY_VICE_KINDS.includes(rawHero.viceKind) && state.hero.appetites.viceUrge !== "none" ? rawHero.viceKind : null;
    for (const id of BODY_APPETITE_IDS) {
      const c = raw.cues && raw.cues[id];
      state.cues[id] = typeof c === "number" && Number.isFinite(c) ? clamp(c, 0, BODY_CUE_MAX) : 0;
      if ((BODY_APPETITE_STRENGTH[state.hero.appetites[id]] || 0) === 0) { state.values[id] = 0; state.cues[id] = 0; }
    }
    const num2 = (v) => typeof v === "number" && Number.isFinite(v);
    for (const o of Array.isArray(raw.offsets) ? raw.offsets.slice(0, 60) : []) {
      if (o && BODY_EVENTS[o.type] && num2(o.startMs) && num2(o.amount) && num2(o.halfLifeHours) && o.halfLifeHours > 0) {
        state.offsets.push({ type: o.type, startMs: o.startMs, amount: clamp(o.amount, -100, 100), halfLifeHours: o.halfLifeHours });
      }
    }
    for (const m of Array.isArray(raw.masks) ? raw.masks.slice(0, 20) : []) {
      if (m && BODY_TRACKER_BY_ID[m.tracker] && num2(m.startMs) && num2(m.untilMs) && num2(m.drop) && m.drop >= 1) {
        state.masks.push({ tracker: m.tracker, startMs: m.startMs, untilMs: m.untilMs, drop: Math.min(4, Math.round(m.drop)) });
      }
    }
    for (const r of Array.isArray(raw.recent) ? raw.recent.slice(0, 20) : []) {
      if (r && BODY_EVENTS[r.type] && num2(r.atMs)) state.recent.push({ type: r.type, atMs: r.atMs });
    }
    if (raw.maskDrop && typeof raw.maskDrop === "object") {
      for (const id of Object.keys(raw.maskDrop)) if (BODY_TRACKER_BY_ID[id] && num2(raw.maskDrop[id]) && raw.maskDrop[id] >= 1) state.maskDrop[id] = Math.min(4, Math.round(raw.maskDrop[id]));
    }
    const rawBands = raw.bands && typeof raw.bands === "object" ? raw.bands : {};
    for (const t of BODY_TRACKERS) {
      const b = rawBands[t.id];
      state.bands[t.id] = Number.isInteger(b) && b >= 0 && b < t.bands.length ? b : bandIndex(t.id, felt(state, t.id));
    }
    return state;
  }

  return {
    VERSION, init, set, add, cue, giveIn, bandIndex, updateBands, felt, circadian, shownBand, signifiers, pressures, toPrompt,
    normalizeEvents, applyEvents,
    normalizeSegments, compatible, sleepQuality, integrate, snapshot, restore, sanitize,
  };
})();
