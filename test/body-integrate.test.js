// M2: activity catalogue, circadian rhythm and integration over time.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp({ files: ["clock.js", "rng.js", "body-data.js", "body.js"] });
const {
  Rng, Body, BODY_TRACKERS, BODY_TRACKER_BY_ID, BODY_ACTIVITIES, BODY_ACTIVITY_IDS, BODY_PORTIONS, BODY_VARIANCE,
  BODY_CIRCADIAN, BODY_INTEGRATED_TRACKERS, BODY_MAX_SEGMENTS, BODY_SECONDARY_WEIGHT, BODY_DRINK_BLADDER_FACTOR,
} = app;

const at = (h, m = 0) => Date.UTC(1995, 2, 14, h, m);
const NEUTRAL = { hunger: 0, thirst: 0, bladder: 0, sleepiness: 0, discomfort: 0, boredom: 0, stress: 0, craving: 0, desire: 0, contactNeed: 0, solitudeNeed: 0, viceUrge: 0, willpower: 100, mood: 0 };
const PLAIN_HERO = { metabolism: 1, bladder: 1, sensitivity: 1, reactivity: 1, selfControl: 1, chronotypeShiftHours: 0, guiltProne: false };

// A body with exact values and a neutral hero (all multipliers 1), bands computed fresh at `clockMs`.
function makeBody(values = {}, { clockMs = at(10), hero = {} } = {}) {
  const state = Body.sanitize({ values: { ...NEUTRAL, ...values }, hero: { ...PLAIN_HERO, ...hero } });
  return Body.updateBands(state, clockMs);
}
const run = (state, segments, clockMs = at(10), options = { variance: false, interrupt: false }) => Body.integrate(state, segments, clockMs, Rng.create(1), options);
const base = (id) => BODY_TRACKER_BY_ID[id].baseDriftPerHour;
const near = (actual, expected, tolerance = 1e-6, label = "") => assert.ok(Math.abs(actual - expected) <= tolerance, `${label} expected ${expected}, got ${actual}`);

// ---- Catalogue ----

test("the catalogue has the 24 documented activities with consistent data", () => {
  assert.equal(BODY_ACTIVITY_IDS.length, 24);
  for (const id of BODY_ACTIVITY_IDS) {
    const a = BODY_ACTIVITIES[id];
    assert.ok(a.minutes[0] > 0 && a.minutes[1] >= a.minutes[0], id);
    assert.ok(a.channels.length >= 1, id);
    for (const tracker of Object.keys(a.rates)) assert.ok(BODY_INTEGRATED_TRACKERS.includes(tracker), `${id} rate for ${tracker}`);
    if (a.effect) assert.ok(["eat", "drink", "toilet", "ease"].includes(a.effect), id);
  }
  assert.ok(BODY_ACTIVITIES.sleep.sleeping && BODY_ACTIVITIES.nap.sleeping);
});

test("channel compatibility: walking and chatting go together, eating and chatting too, sleeping and walking do not", () => {
  assert.equal(Body.compatible("walk", "chat_light"), true);
  assert.equal(Body.compatible("eat_meal", "chat_light"), true);
  assert.equal(Body.compatible("walk", "sleep"), false);
  assert.equal(Body.compatible("desk_work", "class_listen"), false); // both use eyes and attention
});

// ---- Segment normalisation ----

test("normalizeSegments cleans, clamps and warns, and never throws", () => {
  const r = Body.normalizeSegments([
    { activity: "walk", minutes: "12.4" },
    { activity: "flying", minutes: 5 },
    { activity: "other", like: "cook", minutes: 7 },
    { activity: "walk", minutes: 0 },
    { activity: "walk", minutes: -3 },
    { activity: "walk", minutes: "soon" },
    null,
    "walk",
  ]);
  assert.deepEqual(plain(r.segments.map((s) => [s.activity, s.minutes])), [["walk", 12], ["idle", 5], ["cook", 7]]);
  assert.ok(r.warnings.length >= 6);
  for (const bad of [null, undefined, "x", 5, {}]) assert.deepEqual(plain(Body.normalizeSegments(bad).segments), []);
});

test("normalizeSegments caps the number of segments, the duration, and validates portions and 'with'", () => {
  const many = Array.from({ length: BODY_MAX_SEGMENTS + 3 }, () => ({ activity: "idle", minutes: 5 }));
  assert.equal(Body.normalizeSegments(many).segments.length, BODY_MAX_SEGMENTS);
  assert.equal(Body.normalizeSegments([{ activity: "sleep", minutes: 10 ** 9 }]).segments[0].minutes, 7 * 24 * 60);
  const s = Body.normalizeSegments([
    { activity: "eat_meal", minutes: 20, portion: "large", with: ["chat_light", "walk", "bogus", "chat_light"] },
    { activity: "eat_snack", minutes: 5, portion: "huge" },
    { activity: "drink", minutes: 2, amount: "small" },
    { activity: "walk", minutes: 10, portion: "large" },
  ]).segments;
  assert.equal(s[0].portion, "large");
  assert.deepEqual(plain(s[0].with), ["chat_light", "walk"]); // both compatible with eating; bogus and repeated ids are dropped
  assert.equal(s[1].portion, "medium"); // unknown portion -> default
  assert.equal(s[2].portion, "small"); // `amount` is accepted for drinks
  assert.equal(s[3].portion, null); // portions only apply to eating and drinking
  const incompatible = Body.normalizeSegments([{ activity: "eat_meal", minutes: 10, with: ["hobby"] }]);
  assert.deepEqual(plain(incompatible.segments[0].with), []);
  assert.equal(incompatible.warnings.length, 1);
});

// ---- Basic integration ----

test("8 hours of idle: needs grow at their base drift, scaled to the proportions of the data", () => {
  const out = run(makeBody(), [{ activity: "idle", minutes: 480 }]);
  const v = out.state.values;
  assert.ok(v.hunger > 0.8 * base("hunger") * 8 && v.hunger < base("hunger") * 8, "hunger " + v.hunger); // slightly slower than linear above 60
  near(v.thirst, base("thirst") * 8, 1e-6, "thirst");
  near(v.bladder, base("bladder") * 8, 1e-6, "bladder");
  near(v.sleepiness, base("sleepiness") * 8, 1e-6, "sleepiness");
  near(v.boredom, BODY_ACTIVITIES.idle.rates.boredom * 8, 1e-6, "boredom");
  assert.equal(v.discomfort, 0); // negative rate, clamped at 0
  assert.equal(out.elapsedMinutes, 480);
  assert.equal(out.clockMs, at(18));
  assert.ok(v.hunger < v.thirst); // proportions of the data: thirst grows faster than hunger
});

test("integrate does not modify its input and returns a new state", () => {
  const body = makeBody({ hunger: 10 });
  const before = plain(body);
  const out = run(body, [{ activity: "walk", minutes: 30 }]);
  assert.deepEqual(plain(body), before);
  assert.notEqual(out.state, body);
  assert.ok(out.state.values.hunger > 10);
});

test("no segment: nothing changes and no time passes", () => {
  const body = makeBody({ hunger: 10 });
  const out = run(body, []);
  assert.equal(out.elapsedMinutes, 0);
  assert.equal(out.clockMs, at(10));
  assert.deepEqual(plain(out.state.values), plain(body.values));
  assert.deepEqual(plain(out.crossings), []);
});

test("values stay in range whatever the activities (property test)", () => {
  const rng = Rng.create(77);
  for (let run_ = 0; run_ < 300; run_++) {
    let body = makeBody({ hunger: rng.range(0, 100), thirst: rng.range(0, 100), bladder: rng.range(0, 100), sleepiness: rng.range(0, 100), stress: rng.range(0, 100) });
    let clock = at(rng.int(0, 23), rng.int(0, 59));
    const segments = Array.from({ length: rng.int(1, 4) }, () => ({ activity: rng.pick(BODY_ACTIVITY_IDS), minutes: rng.int(1, 600), portion: rng.pick(["small", "medium", "large"]) }));
    const out = Body.integrate(body, segments, clock, rng);
    for (const t of BODY_TRACKERS) {
      const x = out.state.values[t.id];
      assert.ok(x >= t.min && x <= t.max && Number.isFinite(x), `${t.id} = ${x}`);
      assert.ok(Number.isInteger(out.state.bands[t.id]) && out.state.bands[t.id] < t.bands.length);
    }
  }
});

// ---- Eating, drinking, toilet ----

test("eating lowers hunger by the portion, never below 0", () => {
  for (const portion of ["small", "medium", "large"]) {
    const out = run(makeBody({ hunger: 80 }), [{ activity: "eat_meal", minutes: 20, portion }]);
    near(out.state.values.hunger, 80 - BODY_PORTIONS.eat[portion], 1e-6, portion);
  }
  assert.equal(run(makeBody({ hunger: 30 }), [{ activity: "eat_meal", minutes: 20, portion: "large" }]).state.values.hunger, 0);
  near(run(makeBody({ hunger: 50 }), [{ activity: "eat_snack", minutes: 5 }]).state.values.hunger, 50 - BODY_PORTIONS.eat.medium, 1e-6); // default portion
});

test("drinking lowers thirst and raises the bladder a little, the toilet empties it", () => {
  const out = run(makeBody({ thirst: 70, bladder: 10 }), [{ activity: "drink", minutes: 2, amount: "large" }]);
  near(out.state.values.thirst, 70 - BODY_PORTIONS.drink.large, 1e-6);
  near(out.state.values.bladder, 10 + BODY_PORTIONS.drink.large * BODY_DRINK_BLADDER_FACTOR + base("bladder") * (2 / 60), 1e-6); // plus the base drift during the 2 minutes
  const wc = run(makeBody({ bladder: 90, stress: 40 }), [{ activity: "toilet", minutes: 10 }]);
  assert.equal(wc.state.values.bladder, 0);
  assert.ok(wc.state.values.stress < 40);
});

// ---- Sleep ----

test("sleeping 8 hours from sleepiness 70 recovers it; poor sleep recovers less", () => {
  const good = run(makeBody({ sleepiness: 70, bladder: 5 }), [{ activity: "sleep", minutes: 480 }]);
  assert.ok(good.state.values.sleepiness <= 15, "good " + good.state.values.sleepiness);
  const poor = run(makeBody({ sleepiness: 70, bladder: 95, stress: 90, discomfort: 80 }), [{ activity: "sleep", minutes: 480 }]);
  assert.ok(poor.state.values.sleepiness > 15 && poor.state.values.sleepiness > good.state.values.sleepiness + 10, "poor " + poor.state.values.sleepiness);
  assert.ok(poor.journal.segments[0].sleepQuality < 1);
  assert.ok(Body.sleepQuality(makeBody({ bladder: 95, stress: 90 }).values) < 0.7);
  assert.equal(Body.sleepQuality(makeBody().values), 1);
  assert.ok(Body.sleepQuality(makeBody({ bladder: 100, stress: 100, discomfort: 100, hunger: 100 }).values) >= 0.3);
});

// ---- Circadian rhythm ----

test("circadian: highest around the night, small bump after lunch, and bounded", () => {
  const f = (h, shift = 0) => Body.circadian(at(Math.floor(h), Math.round((h % 1) * 60)), { chronotypeShiftHours: shift });
  let best = 0;
  for (let h = 0; h < 24; h += 0.25) if (f(h) > f(best)) best = h;
  assert.ok(best >= 1.5 && best <= 4.5, "peak at " + best);
  assert.ok(f(3.5) > f(10.5));
  assert.ok(f(14) > f(11) && f(14) > f(18), "afternoon bump");
  for (let h = 0; h < 24; h += 0.25) assert.ok(Math.abs(f(h)) <= BODY_CIRCADIAN.a1 + BODY_CIRCADIAN.a2 + 1e-9);
  assert.equal(Body.circadian(NaN, {}), 0);
});

test("felt sleepiness is higher at 03:30 than at 10:30 for the same stored value", () => {
  const night = makeBody({ sleepiness: 40 }, { clockMs: at(3, 30) });
  const morning = makeBody({ sleepiness: 40 }, { clockMs: at(10, 30) });
  assert.ok(Body.felt(night, "sleepiness") > Body.felt(morning, "sleepiness") + 10);
  assert.equal(night.values.sleepiness, morning.values.sleepiness); // the stored value is untouched
});

test("a chronotype shift moves the circadian peak by the same amount", () => {
  const peak = (shift) => {
    let best = 0;
    for (let m = 0; m < 24 * 60; m += 5) {
      const h = m / 60;
      if (Body.circadian(at(Math.floor(h), m % 60), { chronotypeShiftHours: shift }) > Body.circadian(at(Math.floor(best), Math.round((best % 1) * 60)), { chronotypeShiftHours: shift })) best = h;
    }
    return best;
  };
  near(peak(2) - peak(0), 2, 0.25);
  near(peak(0) - peak(-2), 2, 0.25);
});

test("tiredness comes back during the day without any activity telling it: a crossing caused by the clock alone", () => {
  // Stored sleepiness 10 at 08:00 (circadian dip), then 3 hours of idle: homeostatic +13.5 and the circadian curve rises.
  const out = run(makeBody({ sleepiness: 10 }, { clockMs: at(8) }), [{ activity: "idle", minutes: 600 }], at(8));
  assert.ok(out.crossings.some((c) => c.id === "sleepiness" && c.up));
});

// ---- Time slicing ----

test("slicing invariance: 60 min as one segment, as 4x15 or as 2x30 gives the same result (variance off)", () => {
  const start = makeBody({ hunger: 10, sleepiness: 20 });
  const one = run(start, [{ activity: "walk", minutes: 60 }]).state.values;
  const four = run(start, Array.from({ length: 4 }, () => ({ activity: "walk", minutes: 15 }))).state.values;
  const two = run(start, [{ activity: "walk", minutes: 30 }, { activity: "walk", minutes: 30 }]).state.values;
  for (const id of BODY_INTEGRATED_TRACKERS) {
    near(one[id], four[id], 1e-9, id);
    near(one[id], two[id], 1e-9, id);
  }
});

test("slicing invariance holds approximately for odd sizes, even with sleep quality changing along the way", () => {
  const start = makeBody({ sleepiness: 60, bladder: 40 });
  const one = run(start, [{ activity: "sleep", minutes: 420 }]).state.values;
  const parts = run(start, [{ activity: "sleep", minutes: 200 }, { activity: "sleep", minutes: 130 }, { activity: "sleep", minutes: 90 }]).state.values;
  for (const id of BODY_INTEGRATED_TRACKERS) near(one[id], parts[id], 1.5, id);
});

test("the clock advances exactly by the segments, in whole minutes, even for sizes not divisible by the sub-step", () => {
  const out = run(makeBody(), [{ activity: "idle", minutes: 7 }, { activity: "idle", minutes: 23 }, { activity: "idle", minutes: 1 }]);
  assert.equal(out.clockMs, at(10, 31));
  assert.equal(out.elapsedMinutes, 31);
  assert.equal(out.clockMs % 60000, 0);
});

// ---- Variance ----

test("variance: each segment changes needs within +/-15% of nominal, spread over seeds, deterministic per seed", () => {
  const start = makeBody({});
  const nominal = run(start, [{ activity: "walk", minutes: 60 }]).state.values.thirst; // 12 /h
  const ratios = [];
  for (let seed = 1; seed <= 200; seed++) {
    const out = Body.integrate(start, [{ activity: "walk", minutes: 60 }], at(10), Rng.create(seed));
    ratios.push(out.state.values.thirst / nominal);
    const again = Body.integrate(start, [{ activity: "walk", minutes: 60 }], at(10), Rng.create(seed));
    assert.deepEqual(plain(again.state), plain(out.state));
  }
  assert.ok(ratios.every((r) => r >= 1 - BODY_VARIANCE - 1e-9 && r <= 1 + BODY_VARIANCE + 1e-9));
  assert.ok(Math.min(...ratios) < 0.9 && Math.max(...ratios) > 1.1, "spread");
});

test("variance: one draw per segment, recorded in the journal, and the rng is untouched when it is off", () => {
  const rng = Rng.create(5);
  const stateBefore = plain(rng.getState());
  const off = Body.integrate(makeBody(), [{ activity: "walk", minutes: 30 }], at(10), rng, { variance: false });
  assert.deepEqual(plain(rng.getState()), stateBefore);
  assert.equal(off.journal.segments[0].variance, 1);
  const on = Body.integrate(makeBody(), [{ activity: "walk", minutes: 30 }, { activity: "idle", minutes: 10 }], at(10), rng);
  assert.deepEqual(plain(on.journal.rngBefore), stateBefore);
  assert.notDeepEqual(plain(on.journal.rngAfter), stateBefore);
  assert.equal(on.journal.segments.length, 2);
  assert.ok(on.journal.segments.every((s) => s.variance >= 1 - BODY_VARIANCE && s.variance <= 1 + BODY_VARIANCE));
});

// ---- Unknown activities and secondary activities ----

test("unknown activity with a 'like' uses that profile; without it, idle; both are logged", () => {
  const start = makeBody({});
  const walk = run(start, [{ activity: "walk", minutes: 30 }]).state.values;
  const like = run(start, [{ activity: "other", like: "walk", minutes: 30 }]);
  assert.deepEqual(plain(like.state.values), plain(walk));
  assert.equal(like.warnings.length, 1);
  const idle = run(start, [{ activity: "idle", minutes: 30 }]).state.values;
  const none = run(start, [{ activity: "other", minutes: 30 }]);
  assert.deepEqual(plain(none.state.values), plain(idle));
  assert.match(none.journal.warnings[0], /unknown activity/);
});

test("a compatible secondary activity adds half of its difference to the base drift", () => {
  const solo = run(makeBody({ boredom: 50 }), [{ activity: "walk", minutes: 60 }]).state.values;
  const withChat = run(makeBody({ boredom: 50 }), [{ activity: "walk", minutes: 60, with: ["chat_light"] }]);
  const extra = BODY_SECONDARY_WEIGHT * (BODY_ACTIVITIES.chat_light.rates.boredom - base("boredom"));
  near(withChat.state.values.boredom, solo.boredom + extra, 1e-9);
  near(withChat.state.values.hunger, solo.hunger, 1e-9); // chat says nothing about hunger
  const bad = run(makeBody({ boredom: 50 }), [{ activity: "walk", minutes: 60, with: ["sleep"] }]);
  assert.deepEqual(plain(bad.state.values), plain(solo));
  assert.match(bad.warnings[0], /cannot be done together/);
});

// ---- Hero traits ----

test("hero traits scale the right rates", () => {
  const plainOut = run(makeBody({ willpower: 80, discomfort: 0 }), [{ activity: "desk_work", minutes: 60 }]).state.values;
  const hero = run(makeBody({ willpower: 80, discomfort: 0 }, { hero: { metabolism: 1.2, bladder: 0.8, sensitivity: 1.2, selfControl: 1.2 } }), [{ activity: "desk_work", minutes: 60 }]).state.values;
  near(hero.hunger, plainOut.hunger * 1.2, 1e-9, "metabolism");
  near(hero.thirst, plainOut.thirst * 1.2, 1e-9, "metabolism thirst");
  near(hero.discomfort, plainOut.discomfort * 1.2, 1e-9, "sensitivity");
  near(80 - hero.willpower, (80 - plainOut.willpower) / 1.2, 1e-9, "self-control");
  const rest = run(makeBody({}, { hero: { bladder: 1.2 } }), [{ activity: "idle", minutes: 60 }]).state.values;
  near(rest.bladder, base("bladder") * 1.2, 1e-9);
});

// ---- Crossings ----

test("crossings are reported once each, in order, with the time of the sub-step that caused them", () => {
  // hunger 15 -> 20 after 37.5 min: the 'slight' band is entered at the end of the 45-minute sub-step.
  const out = run(makeBody({ hunger: 15 }), [{ activity: "idle", minutes: 180 }]);
  const hunger = out.crossings.filter((c) => c.id === "hunger");
  assert.deepEqual(plain(hunger.map((c) => [c.from, c.to, c.up])), [[0, 1, true]]);
  assert.equal(hunger[0].atMs, at(10, 45));
  const times = out.crossings.map((c) => c.atMs);
  assert.deepEqual(plain(times), plain([...times].sort((a, b) => a - b)));
  assert.equal(new Set(out.crossings.map((c) => c.id + ":" + c.to + ":" + c.atMs)).size, out.crossings.length);
});

test("crossings respect the hysteresis: coming back down needs a margin", () => {
  const out = run(makeBody({ hunger: 41 }), [{ activity: "eat_snack", minutes: 4, portion: "small" }]); // 41 -> 21: from band 2 down...
  const hunger = out.crossings.filter((c) => c.id === "hunger");
  assert.deepEqual(plain(hunger.map((c) => [c.from, c.to])), [[2, 1]]); // 21 < 40 - 5 so it comes down, but not to band 0
});

test("the evening scenario of the design: hunger rises over the walk and the cooking, then falls while eating", () => {
  const start = makeBody({ hunger: 36, thirst: 5, bladder: 5, sleepiness: 5, discomfort: 15, boredom: 5, stress: 5 }, { clockMs: at(18, 45) });
  const out = run(start, [
    { activity: "walk", minutes: 20 },
    { activity: "cook", minutes: 30 },
    { activity: "eat_meal", minutes: 20, portion: "medium" },
  ], at(18, 45));
  assert.deepEqual(
    plain(out.crossings.map((c) => [c.id, c.from, c.to, c.atMs])),
    [["hunger", 1, 2, at(19, 20)], ["hunger", 2, 1, at(19, 45)], ["hunger", 1, 0, at(19, 55)]],
  );
  assert.equal(out.clockMs, at(19, 55));
  assert.equal(out.state.bands.hunger, 0);
  assert.equal(Body.toPrompt(out.state), ""); // all neutral again
});

test("journal: before/after values, felt sleepiness, segments and warnings", () => {
  const out = run(makeBody({ hunger: 10 }), [{ activity: "walk", minutes: 20 }, { activity: "mystery", minutes: 5 }]);
  const j = out.journal;
  assert.equal(j.startMs, at(10));
  assert.equal(j.endMs, at(10, 25));
  assert.equal(j.before.values.hunger, 10);
  assert.ok(j.after.values.hunger > 10);
  assert.ok(Number.isFinite(j.before.felt.sleepiness) && Number.isFinite(j.after.felt.sleepiness));
  assert.deepEqual(plain(j.segments.map((s) => s.activity)), ["walk", "idle"]);
  assert.equal(j.warnings.length, 1);
});
