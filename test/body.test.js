"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp({ files: ["clock.js", "rng.js", "body-data.js", "body.js"] });
const {
  Rng, Body, BODY_TRACKERS, BODY_TRACKER_IDS, BODY_TRACKER_BY_ID, BODY_HYSTERESIS, BODY_HERO_SPREAD,
  BODY_HERO_MULTIPLIERS, BODY_CHRONOTYPE_MAX_SHIFT_HOURS,
} = app;

const at = (h, m = 0) => Date.UTC(1995, 2, 14, h, m);
const newBody = (seed = 1, hour = 9) => Body.init(Rng.create(seed), { clockMs: at(hour) });
// A body with every tracker set to a neutral value.
function calmBody() {
  const b = newBody();
  b.circadian = 0; // the circadian offset is tested in body-integrate.test.js; here values alone decide the bands
  for (const t of BODY_TRACKERS) Body.set(b, t.id, t.inverse ? t.max : 0);
  return b;
}
// The raw value that sits on the scale position x of a tracker.
const valueAtScale = (t, x) => (t.inverse ? t.max - x : x);

// ---- Data sanity ----

test("the fourteen trackers exist, with ascending bands starting with the lowest", () => {
  assert.deepEqual(plain(BODY_TRACKER_IDS), ["hunger", "thirst", "bladder", "sleepiness", "discomfort", "boredom", "stress", "craving", "desire", "contactNeed", "solitudeNeed", "viceUrge", "willpower", "mood"]);
  for (const t of BODY_TRACKERS) {
    assert.ok(t.min < t.max, t.id);
    assert.ok(t.bands.length >= 5, t.id);
    for (let i = 1; i < t.bands.length; i++) assert.ok(t.bands[i].from > t.bands[i - 1].from, t.id + " band " + i);
    assert.ok(t.bands.some((b) => b.label === null), t.id + " has a neutral band");
    assert.ok(t.bands.filter((b) => b.label).every((b) => b.label.trim().length > 3), t.id + " labels");
  }
});

// ---- Hero traits ----

test("init is deterministic for a seed and varies between seeds", () => {
  assert.deepEqual(plain(newBody(1)), plain(newBody(1)));
  const heroes = Array.from({ length: 10 }, (_, i) => JSON.stringify(newBody(i + 1).hero));
  assert.ok(new Set(heroes).size >= 9);
});

test("hero multipliers stay within the spread, chronotype within its shift", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const { hero } = newBody(seed);
    for (const key of BODY_HERO_MULTIPLIERS) {
      assert.ok(hero[key] >= 1 - BODY_HERO_SPREAD && hero[key] <= 1 + BODY_HERO_SPREAD, key + " " + hero[key]);
    }
    assert.ok(Math.abs(hero.chronotypeShiftHours) <= BODY_CHRONOTYPE_MAX_SHIFT_HOURS);
    assert.equal(typeof hero.guiltProne, "boolean");
  }
});

test("hero traits are really spread over the allowed interval and guilt-prone heroes are a minority", () => {
  const metabolisms = Array.from({ length: 300 }, (_, i) => newBody(i + 1).hero.metabolism);
  assert.ok(Math.min(...metabolisms) < 0.85 && Math.max(...metabolisms) > 1.15);
  const guilty = Array.from({ length: 300 }, (_, i) => newBody(i + 1).hero.guiltProne).filter(Boolean).length;
  assert.ok(guilty > 40 && guilty < 140, "guilt-prone " + guilty);
});

// ---- Starting values ----

test("starting values depend on the hour: hungrier long after a meal, more tired late in the day", () => {
  const mean = (hour, id) => {
    const values = Array.from({ length: 100 }, (_, i) => newBody(i + 1, hour).values[id]);
    return values.reduce((a, b) => a + b, 0) / values.length;
  };
  assert.ok(mean(11.9, "hunger") > mean(8, "hunger")); // 4.4 h after the last meal vs 0.5 h
  assert.ok(mean(23, "sleepiness") > mean(8, "sleepiness"));
});

test("a story starts at a plausible moment, not in a crisis, whatever the hour", () => {
  for (let hour = 0; hour < 24; hour++) {
    for (let seed = 1; seed <= 40; seed++) {
      const b = newBody(seed, hour);
      for (const id of ["hunger", "thirst", "bladder", "sleepiness"]) {
        assert.ok(b.values[id] < BODY_TRACKER_BY_ID[id].bands[4].from, `${id} at ${hour}h seed ${seed}: ${b.values[id]}`);
      }
      assert.ok(b.values.willpower > 50);
    }
  }
});

test("init without a usable clock still works", () => {
  const b = Body.init(Rng.create(1), {});
  assert.ok(BODY_TRACKER_IDS.every((id) => Number.isFinite(b.values[id])));
  const c = Body.init(Rng.create(1));
  assert.deepEqual(plain(b), plain(c));
});

// ---- Ranges ----

test("values always stay within their range whatever is thrown at them (property test)", () => {
  const rng = Rng.create(2024);
  const b = newBody(3);
  const extremes = [0, 1, -1, 50, 100, -100, 1e9, -1e9, 99.999, -0.001];
  for (let i = 0; i < 5000; i++) {
    const id = rng.pick(BODY_TRACKER_IDS);
    const v = rng.chance(0.3) ? rng.pick(extremes) : rng.range(-300, 300);
    if (rng.chance(0.5)) Body.set(b, id, v); else Body.add(b, id, v);
    for (const t of BODY_TRACKERS) {
      assert.ok(b.values[t.id] >= t.min && b.values[t.id] <= t.max, `${t.id} = ${b.values[t.id]}`);
      assert.ok(Number.isInteger(b.bands[t.id]) && b.bands[t.id] >= 0 && b.bands[t.id] < t.bands.length);
    }
  }
});

test("set and add refuse unknown trackers and non-numbers, leaving the state unchanged", () => {
  const b = newBody();
  const before = plain(b);
  for (const bad of [NaN, Infinity, -Infinity, "50", null, undefined, {}]) {
    assert.equal(Body.set(b, "hunger", bad), false, String(bad));
    assert.equal(Body.add(b, "hunger", bad), false, String(bad));
  }
  assert.equal(Body.set(b, "bogus", 5), false);
  assert.deepEqual(plain(b), before);
  assert.equal(Body.set(b, "hunger", 150), true);
  assert.equal(b.values.hunger, 100);
  assert.equal(Body.add(b, "mood", -500), true);
  assert.equal(b.values.mood, -100);
});

// ---- Signifier bands ----

test("band edges: just below an edge is the lower band, the edge itself is the upper band", () => {
  for (const t of BODY_TRACKERS) {
    for (let i = 1; i < t.bands.length; i++) {
      const edge = t.bands[i].from;
      // for an inverse tracker, "just below the edge on the scale" means a higher raw value
      const below = valueAtScale(t, edge - 0.5);
      const on = valueAtScale(t, edge);
      if (below >= t.min && below <= t.max) assert.equal(Body.bandIndex(t.id, below), i - 1, `${t.id} below edge ${edge}`);
      if (on >= t.min && on <= t.max) assert.equal(Body.bandIndex(t.id, on), i, `${t.id} on edge ${edge}`);
    }
  }
});

test("the documented examples: 19/21 and 39/41 for a need", () => {
  assert.equal(Body.bandIndex("hunger", 19), 0);
  assert.equal(Body.bandIndex("hunger", 21), 1);
  assert.equal(Body.bandIndex("hunger", 39), 1);
  assert.equal(Body.bandIndex("hunger", 41), 2);
  assert.equal(Body.bandIndex("hunger", 100), 4);
});

test("willpower is displayed when LOW, mood in both directions", () => {
  const b = calmBody();
  assert.deepEqual(plain(Body.signifiers(b)), []); // full willpower, mood 0: nothing to show
  Body.set(b, "willpower", 10);
  assert.deepEqual(plain(Body.signifiers(b).map((s) => s.id)), ["willpower"]);
  Body.set(b, "willpower", 100);
  Body.set(b, "mood", -50);
  assert.equal(Body.signifiers(b)[0].label, "in a low mood");
  Body.set(b, "mood", 60);
  assert.equal(Body.signifiers(b)[0].label, "elated");
  Body.set(b, "mood", 5);
  assert.deepEqual(plain(Body.signifiers(b)), []);
});

test("hysteresis: a value wobbling around an edge does not flicker, but really leaving does change the band", () => {
  for (const id of ["hunger", "willpower", "mood"]) {
    const t = BODY_TRACKER_BY_ID[id];
    const edge = t.bands[2].from;
    const b = calmBody();
    Body.set(b, id, valueAtScale(t, edge + 2));
    const up = b.bands[id];
    assert.equal(up, 2, id);
    const seen = new Set();
    for (const x of [edge - 4, edge + 2, edge - 3, edge + 1, edge - BODY_HYSTERESIS, edge + 3]) {
      Body.set(b, id, valueAtScale(t, x));
      seen.add(b.bands[id]);
    }
    assert.deepEqual(plain([...seen]), [2], id + " flickered");
    Body.set(b, id, valueAtScale(t, edge - BODY_HYSTERESIS - 1));
    assert.equal(b.bands[id], 1, id + " did not come down");
  }
});

test("rising is immediate (no hysteresis on the way up) and several bands can be crossed at once", () => {
  const b = calmBody();
  Body.set(b, "hunger", 79);
  assert.equal(b.bands.hunger, 3);
  Body.set(b, "hunger", 80);
  assert.equal(b.bands.hunger, 4);
  Body.set(b, "hunger", 0);
  assert.equal(b.bands.hunger, 0); // a big drop crosses every band down
  Body.set(b, "hunger", 95);
  assert.equal(b.bands.hunger, 4);
});

test("signifiers list non-neutral trackers in tracker order with their labels", () => {
  const b = calmBody();
  Body.set(b, "sleepiness", 45);
  Body.set(b, "hunger", 25);
  Body.set(b, "stress", 85);
  const s = Body.signifiers(b);
  assert.deepEqual(plain(s.map((x) => x.id)), ["hunger", "sleepiness", "stress"]);
  assert.deepEqual(plain(s.map((x) => x.band)), [1, 2, 4]);
  assert.equal(s[1].label, BODY_TRACKER_BY_ID.sleepiness.bands[2].label);
});

// ---- Prompt ----

test("toPrompt is empty when everything is neutral and never contains numbers", () => {
  assert.equal(Body.toPrompt(calmBody()), "");
  const b = calmBody();
  Body.set(b, "hunger", 63.7);
  Body.set(b, "mood", -41);
  const text = Body.toPrompt(b);
  assert.equal(text, `Hero feels: ${BODY_TRACKER_BY_ID.hunger.bands[4 - 1].label}; ${BODY_TRACKER_BY_ID.mood.bands[1].label}.`);
  assert.doesNotMatch(text, /\d/);
});

// ---- Snapshot, restore, persistence ----

test("snapshot, mutate, restore: the state comes back deep-equal and the snapshot is independent", () => {
  const b = newBody(5);
  const snap = Body.snapshot(b);
  const original = plain(b);
  Body.set(b, "hunger", 99);
  Body.set(b, "mood", -80);
  b.hero.metabolism = 5;
  assert.deepEqual(plain(snap), original); // mutating the live state did not touch the snapshot
  const back = Body.restore(snap);
  assert.deepEqual(plain(back), original);
  Body.set(back, "hunger", 1);
  assert.deepEqual(plain(snap), original); // mutating the restored state did not touch the snapshot either
});

test("a JSON round trip gives the same state, and sanitize accepts it", () => {
  const b = newBody(8);
  Body.set(b, "thirst", 55);
  const roundTrip = JSON.parse(JSON.stringify(b));
  assert.deepEqual(plain(roundTrip), plain(b));
  assert.deepEqual(plain(Body.sanitize(roundTrip)), plain(b));
});

test("sanitize rejects unusable data and repairs the rest", () => {
  for (const bad of [null, undefined, 5, "x", {}, { values: null }, { values: {} }]) assert.equal(Body.sanitize(bad), null, JSON.stringify(bad));
  const values = Object.fromEntries(BODY_TRACKER_IDS.map((id) => [id, 10]));
  assert.equal(Body.sanitize({ values: { ...values, hunger: "10" } }), null);
  assert.equal(Body.sanitize({ values: { ...values, hunger: NaN } }), null);

  const repaired = Body.sanitize({
    values: { ...values, hunger: 500, mood: -500 },
    hero: { metabolism: 9, bladder: "x", chronotypeShiftHours: -9, guiltProne: "yes" },
    bands: { hunger: 99, thirst: 0.5 },
  });
  assert.equal(repaired.values.hunger, 100);
  assert.equal(repaired.values.mood, -100);
  assert.equal(repaired.hero.metabolism, 1 + BODY_HERO_SPREAD);
  assert.equal(repaired.hero.bladder, 1);
  assert.equal(repaired.hero.chronotypeShiftHours, -BODY_CHRONOTYPE_MAX_SHIFT_HOURS);
  assert.equal(repaired.hero.guiltProne, false);
  assert.equal(repaired.bands.hunger, 4); // invalid band recomputed from the value
  assert.equal(repaired.bands.thirst, 0);
  assert.equal(repaired.version, Body.VERSION);
});
