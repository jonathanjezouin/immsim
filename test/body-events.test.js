// M4: events (catalogue, caps, decay, masks) and derived mood.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp({ files: ["clock.js", "rng.js", "body-data.js", "body.js"] });
const {
  Rng, Body, BODY_TRACKERS, BODY_TRACKER_BY_ID, BODY_EVENTS, BODY_EVENT_IDS, BODY_MAX_EVENTS, BODY_MOOD_TURN_CAP, BODY_TRACKER_TURN_CAP,
  BODY_REPEAT_FACTOR, BODY_NEGATIVE_AMPLIFY, BODY_MOOD, BODY_ACTIVITY_IDS,
} = app;

const HOUR = 3600000;
const at = (h, m = 0) => Date.UTC(1995, 2, 14, h, m);
const NEUTRAL = {
  hunger: 0, thirst: 0, bladder: 0, sleepiness: 0, discomfort: 0, boredom: 0, stress: 0,
  craving: 0, desire: 0, contactNeed: 0, solitudeNeed: 0, viceUrge: 0, willpower: 100, mood: 0,
};
const NORMAL = { craving: "normal", desire: "normal", contactNeed: "normal", solitudeNeed: "normal", viceUrge: "normal" };
const PLAIN_HERO = { metabolism: 1, bladder: 1, sensitivity: 1, reactivity: 1, selfControl: 1, chronotypeShiftHours: 0, guiltProne: false, adult: true };

// A rested, calm hero at 10:00 with neutral multipliers (circadian offset at 10:00 is negative, so sleepiness 0 stays 0).
function makeBody(values = {}, { clockMs = at(10), hero = {}, levels = NORMAL } = {}) {
  const state = Body.sanitize({ values: { ...NEUTRAL, ...values }, hero: { ...PLAIN_HERO, ...hero, appetites: { ...levels } } });
  return Body.updateBands(state, clockMs);
}
const apply = (state, events, clockMs = at(10)) => Body.applyEvents(state, events, clockMs);
const NO_VARIANCE = { variance: false, interrupt: false };
const run = (state, segments, clockMs) => Body.integrate(state, segments, clockMs, Rng.create(1), NO_VARIANCE);
const near = (actual, expected, tolerance, label = "") => assert.ok(Math.abs(actual - expected) <= tolerance, `${label} expected ${expected}, got ${actual}`);

// ---- Catalogue ----

test("the catalogue has the 21 event types, consistent", () => {
  assert.equal(BODY_EVENT_IDS.length, 21);
  for (const id of BODY_EVENT_IDS) {
    const e = BODY_EVENTS[id];
    if (e.mood) {
      assert.equal(e.mood.length, 3, id);
      assert.ok(e.mood[0] !== 0 && Math.sign(e.mood[0]) === Math.sign(e.mood[2]) && Math.abs(e.mood[0]) < Math.abs(e.mood[1]) && Math.abs(e.mood[1]) < Math.abs(e.mood[2]), id + " grows with intensity");
      assert.ok(e.halfLifeHours > 0, id);
    }
    for (const tracker of Object.keys(e.effects)) {
      assert.ok(BODY_TRACKER_BY_ID[tracker], id + " effect on " + tracker);
      assert.equal(e.effects[tracker].length, 3);
    }
    if (e.mask) assert.ok(e.mask.trackers.every((t) => BODY_TRACKER_BY_ID[t]));
  }
});

// ---- Mood offsets ----

test("each event gives the catalogue's mood offset at its intensity (neutral hero, rested)", () => {
  for (const type of BODY_EVENT_IDS) {
    const def = BODY_EVENTS[type];
    if (!def.mood) continue;
    for (const intensity of [1, 2, 3]) {
      const out = apply(makeBody(), [{ type, intensity }]);
      near(out.state.values.mood, def.mood[intensity - 1], 1e-9, `${type} ${intensity}`);
      assert.equal(out.applied[0].mood, def.mood[intensity - 1]);
    }
  }
});

test("the offset decays by half after one half-life, and is nearly gone after many", () => {
  const out = apply(makeBody(), [{ type: "humiliation", intensity: 2 }], at(10));
  const half = BODY_EVENTS.humiliation.halfLifeHours;
  const later = Body.updateBands(Body.restore(out.state), at(10) + half * HOUR);
  near(later.values.mood, BODY_EVENTS.humiliation.mood[1] / 2, 1e-9);
  const much = Body.updateBands(Body.restore(out.state), at(10) + 10 * half * HOUR);
  assert.ok(Math.abs(much.values.mood) < 0.05);
  assert.equal(much.offsets.length, 0); // forgotten
});

test("mood keeps decaying across segments of integrate, without any event being reported again", () => {
  const out = apply(makeBody(), [{ type: "compliment", intensity: 3 }], at(10));
  const after = run(out.state, [{ activity: "idle", minutes: 240 }], at(10));
  near(after.state.values.mood, BODY_EVENTS.compliment.mood[2] * Math.pow(0.5, 240 / 60 / BODY_EVENTS.compliment.halfLifeHours), 0.5);
});

test("hero reactivity scales the mood effects in both directions", () => {
  const react = (x, type) => apply(makeBody({}, { hero: { reactivity: x } }), [{ type, intensity: 2 }]).state.values.mood;
  near(react(1.2, "laugh"), BODY_EVENTS.laugh.mood[1] * 1.2, 1e-9);
  near(react(0.8, "conflict"), BODY_EVENTS.conflict.mood[1] * 0.8, 1e-9);
});

test("tiredness or stress above 70 amplifies negative events x1.3 and never positive ones", () => {
  // the event's own offset, not the mood (which also carries the pressure of the needs)
  const offset = (values, type) => apply(makeBody(values), [{ type, intensity: 2 }]).state.offsets[0].amount;
  const base = BODY_EVENTS.setback.mood[1];
  near(offset({}, "setback"), base, 1e-9);
  near(offset({ stress: 80 }, "setback"), base * BODY_NEGATIVE_AMPLIFY, 1e-9);
  near(offset({ sleepiness: 90 }, "setback"), base * BODY_NEGATIVE_AMPLIFY, 1e-9);
  near(offset({ stress: 80, sleepiness: 90 }, "setback"), base * BODY_NEGATIVE_AMPLIFY, 1e-9); // not x1.3 twice
  near(offset({ stress: 60, sleepiness: 60 }, "setback"), base, 1e-9);
  near(offset({ stress: 95, sleepiness: 95 }, "compliment"), BODY_EVENTS.compliment.mood[1], 1e-9);
});

// ---- Caps and repetition ----

test("more than three events: the extras are dropped and reported", () => {
  const events = Array.from({ length: 5 }, () => ({ type: "laugh", intensity: 1 }));
  const out = apply(makeBody(), events);
  assert.equal(out.applied.length, BODY_MAX_EVENTS);
  assert.deepEqual(plain(out.ignored.map((i) => i.reason)), ["too many events", "too many events"]);
  assert.equal(out.journal.ignored.length, 2);
});

test("the same event type again within 3 hours counts for half, in the same turn too, and not after 3 hours", () => {
  const first = apply(makeBody(), [{ type: "compliment", intensity: 2 }, { type: "compliment", intensity: 2 }]);
  assert.equal(first.applied[0].factor, 1);
  assert.equal(first.applied[1].factor, BODY_REPEAT_FACTOR);
  near(first.state.values.mood, BODY_EVENTS.compliment.mood[1] * (1 + BODY_REPEAT_FACTOR), 1e-9);
  const soon = apply(first.state, [{ type: "compliment", intensity: 2 }], at(11));
  assert.equal(soon.applied[0].factor, BODY_REPEAT_FACTOR);
  const late = apply(first.state, [{ type: "compliment", intensity: 2 }], at(10) + 3 * HOUR + 60000);
  assert.equal(late.applied[0].factor, 1);
  const other = apply(first.state, [{ type: "laugh", intensity: 2 }], at(11));
  assert.equal(other.applied[0].factor, 1);
});

test("the mood change of one turn never exceeds the cap, positive or negative, even with strong events", () => {
  const strongNegative = apply(makeBody({ stress: 90 }, { hero: { reactivity: 1.2 } }), [{ type: "rejection", intensity: 3 }, { type: "humiliation", intensity: 3 }, { type: "conflict", intensity: 3 }]);
  const offsets = strongNegative.state.offsets.reduce((a, o) => a + o.amount, 0);
  near(offsets, -BODY_MOOD_TURN_CAP, 1e-9);
  const strongPositive = apply(makeBody({}, { hero: { reactivity: 1.2 } }), [{ type: "pride", intensity: 3 }, { type: "warm_contact", intensity: 3 }, { type: "relief", intensity: 3 }]);
  near(strongPositive.state.offsets.reduce((a, o) => a + o.amount, 0), BODY_MOOD_TURN_CAP, 1e-9);
  // a good and a bad event in the same turn are capped separately
  const mixed = apply(makeBody(), [{ type: "pride", intensity: 3 }, { type: "rejection", intensity: 3 }]);
  assert.equal(mixed.state.offsets.length, 2);
});

test("no tracker moves by more than the per-turn cap because of events", () => {
  const out = apply(makeBody({ discomfort: 0 }), [{ type: "pain_sharp", intensity: 3 }, { type: "pain_sharp", intensity: 3 }, { type: "pain_sharp", intensity: 3 }]);
  assert.ok(out.state.values.discomfort <= BODY_TRACKER_TURN_CAP + 1e-9, "discomfort " + out.state.values.discomfort);
  const cue = apply(makeBody(), [{ type: "temptation", intensity: 3 }, { type: "temptation", intensity: 3 }, { type: "temptation", intensity: 3 }]);
  assert.ok(Body.felt(cue.state, "craving") <= BODY_TRACKER_TURN_CAP + 1e-9);
});

// ---- Other effects, cues ----

test("other trackers move as the catalogue says, within range", () => {
  const out = apply(makeBody({ stress: 20, willpower: 50 }), [{ type: "humiliation", intensity: 2 }]);
  near(out.state.values.stress, 20 + BODY_EVENTS.humiliation.effects.stress[1], 1e-9);
  near(out.state.values.willpower, 50 + BODY_EVENTS.humiliation.effects.willpower[1], 1e-9);
  assert.equal(apply(makeBody({ stress: 5 }), [{ type: "relief", intensity: 3 }]).state.values.stress, 0); // clamped
  assert.ok(apply(makeBody({ sleepiness: 90 }), [{ type: "exhaustion_spike", intensity: 3 }]).state.values.sleepiness <= 100);
  assert.equal(out.applied[0].effects.stress, BODY_EVENTS.humiliation.effects.stress[1]);
});

test("temptation raises the felt urge by the documented amount, for the targeted appetite", () => {
  const food = apply(makeBody(), [{ type: "temptation", intensity: 2 }]);
  near(Body.felt(food.state, "craving"), BODY_EVENTS.temptation.cue[1], 1e-9);
  assert.equal(food.state.values.craving, 0); // a cue, not a stored value
  const sweet = apply(makeBody(), [{ type: "temptation", intensity: 1, appetite: "vice" }]);
  near(Body.felt(sweet.state, "viceUrge"), BODY_EVENTS.temptation.cue[0], 1e-9);
  assert.equal(Body.felt(sweet.state, "craving"), 0);
  const none = apply(makeBody({}, { levels: { ...NORMAL, viceUrge: "none" } }), [{ type: "temptation", intensity: 3, appetite: "vice" }]);
  assert.equal(Body.felt(none.state, "viceUrge"), 0); // this hero has no such appetite
  assert.equal(none.applied[0].cue, null);
  const bogus = apply(makeBody(), [{ type: "temptation", intensity: 1, appetite: "banana" }]);
  near(Body.felt(bogus.state, "craving"), BODY_EVENTS.temptation.cue[0], 1e-9); // falls back to the default appetite
});

test("an event that relieves an appetite the hero does not have leaves it at zero", () => {
  const out = apply(makeBody({}, { levels: { ...NORMAL, contactNeed: "none" } }), [{ type: "warm_contact", intensity: 3 }]);
  assert.equal(out.state.values.contactNeed, 0);
  const social = apply(makeBody({ contactNeed: 50 }), [{ type: "warm_contact", intensity: 2 }]);
  assert.ok(social.state.values.contactNeed < 50);
});

// ---- Masks ----

test("scare: the displayed fatigue band drops while masked, the real value is unchanged, and the band returns with a crossing", () => {
  const tired = makeBody({ sleepiness: 70, hunger: 45 }, { clockMs: at(10) });
  const trueBand = tired.bands.sleepiness;
  assert.ok(trueBand >= 3);
  const out = apply(tired, [{ type: "scare", intensity: 3 }], at(10));
  assert.equal(out.state.values.sleepiness, 70); // real value untouched
  assert.equal(out.state.bands.sleepiness, trueBand); // the real band too
  assert.equal(Body.shownBand(out.state, "sleepiness"), trueBand - 2);
  assert.ok(out.crossings.some((c) => c.id === "sleepiness" && !c.up)); // the mask hides it at once
  assert.ok(!Body.signifiers(out.state).some((s) => s.id === "sleepiness" && s.band === trueBand));
  assert.doesNotMatch(Body.toPrompt(out.state), new RegExp(BODY_TRACKER_BY_ID.sleepiness.bands[trueBand].label));
  // The mask lasts 30 minutes at intensity 3; afterwards the displayed band is the true one again, with a crossing.
  const after = run(out.state, [{ activity: "idle", minutes: 60 }], at(10));
  const back = after.crossings.filter((c) => c.id === "sleepiness" && c.up);
  assert.ok(back.length >= 1);
  assert.ok(back[0].atMs >= at(10, 30), "back at " + new Date(back[0].atMs).toISOString());
  assert.ok(after.state.masks.length === 0);
  assert.equal(Body.shownBand(after.state, "sleepiness"), after.state.bands.sleepiness);
});

test("the mask is the only difference: real values evolve exactly as without it", () => {
  const start = makeBody({ sleepiness: 60, hunger: 50 });
  const masked = run(apply(start, [{ type: "scare", intensity: 3 }]).state, [{ activity: "walk", minutes: 90 }], at(10)).state;
  const plainRun = run(apply(start, [{ type: "laugh", intensity: 1 }]).state, [{ activity: "walk", minutes: 90 }], at(10)).state;
  for (const id of ["hunger", "sleepiness", "thirst", "bladder"]) near(masked.values[id], plainRun.values[id], 1e-9, id);
});

test("a mask only exists from intensity 2 (scare 1 has none)", () => {
  assert.equal(apply(makeBody({ sleepiness: 70 }), [{ type: "scare", intensity: 1 }]).state.masks.length, 0);
  assert.equal(apply(makeBody({ sleepiness: 70 }), [{ type: "scare", intensity: 2 }]).state.masks.length, 2);
});

// ---- Mood from the needs ----

test("unmet needs weigh on the mood continuously, and eating brings it back", () => {
  const moodOf = (values) => makeBody(values).values.mood;
  assert.equal(moodOf({ hunger: 40 }), 0);
  near(moodOf({ hunger: 80 }), -BODY_MOOD.weight * 30, 1e-9);
  assert.ok(moodOf({ hunger: 100 }) < moodOf({ hunger: 80 }));
  assert.ok(moodOf({ hunger: 100, thirst: 100, stress: 100, boredom: 100, bladder: 100 }) >= -BODY_MOOD.cap - 1e-9); // capped
  const hungry = makeBody({ hunger: 90 });
  const fed = run(hungry, [{ activity: "eat_meal", minutes: 20, portion: "large" }], at(10));
  assert.ok(fed.state.values.mood > hungry.values.mood + 10);
  assert.equal(Body.shownBand(hungry, "mood") < Body.shownBand(makeBody(), "mood") || hungry.values.mood < -10, true);
});

test("mood stays within its range over many random events and segments (property test)", () => {
  const rng = Rng.create(404);
  for (let run_ = 0; run_ < 300; run_++) {
    let state = Body.init(Rng.create(run_ + 1), { clockMs: at(8) });
    let clock = at(8);
    for (let step = 0; step < 6; step++) {
      const events = Array.from({ length: rng.int(0, 5) }, () => ({ type: rng.pick(BODY_EVENT_IDS), intensity: rng.int(0, 5), appetite: rng.pick(["food", "vice", "sex", "banana"]) }));
      const out = Body.applyEvents(state, events, clock);
      state = out.state;
      const seg = Body.integrate(state, [{ activity: rng.pick(BODY_ACTIVITY_IDS), minutes: rng.int(1, 400), portion: "medium" }], clock, rng);
      state = seg.state;
      clock = seg.clockMs;
      for (const t of BODY_TRACKERS) {
        const x = state.values[t.id];
        assert.ok(Number.isFinite(x) && x >= t.min && x <= t.max, `${t.id} = ${x}`);
      }
      assert.ok(state.offsets.length < 40 && state.masks.length < 40 && state.recent.length < 40);
    }
  }
});

// ---- Bad input ----

test("unknown types, bad intensities and junk are ignored with a reason, never throwing", () => {
  const out = apply(makeBody(), [
    { type: "teleportation", intensity: 2 }, { type: "laugh", intensity: 0 }, { type: "laugh", intensity: -3 },
    { type: "laugh", intensity: "banana" }, { type: "laugh" }, null, "laugh", 42, { intensity: 2 },
  ]);
  assert.equal(out.applied.length, 0);
  assert.equal(out.ignored.length, 9);
  assert.equal(out.state.values.mood, makeBody().values.mood);
  for (const bad of [null, undefined, "x", 5, {}]) assert.doesNotThrow(() => apply(makeBody(), bad));
});

test("intensities are normalised: numbers rounded and capped at 3, words and digit strings understood", () => {
  const level = (intensity) => apply(makeBody(), [{ type: "laugh", intensity }]).applied[0] && apply(makeBody(), [{ type: "laugh", intensity }]).applied[0].intensity;
  assert.equal(level(1.4), 1);
  assert.equal(level(2.6), 3);
  assert.equal(level(5), 3);
  assert.equal(level("2"), 2);
  assert.equal(level("high"), 3);
  assert.equal(level("Light"), 1);
  assert.equal(level("moderate"), 2);
});

test("applyEvents does not modify its input", () => {
  const body = makeBody({ stress: 30 });
  const before = plain(body);
  apply(body, [{ type: "scare", intensity: 3 }, { type: "pride", intensity: 2 }]);
  assert.deepEqual(plain(body), before);
});

// ---- Giving in and guilt ----

test("giving in costs a guilt-prone hero a light shame, at once and only with a clock", () => {
  const prone = makeBody({ craving: 80 }, { hero: { guiltProne: true } });
  const result = Body.giveIn(prone, "craving", at(10));
  assert.equal(result.guilt, true);
  near(prone.values.mood, BODY_EVENTS.shame.mood[0], 1e-9);
  const easy = makeBody({ craving: 80 }, { hero: { guiltProne: false } });
  Body.giveIn(easy, "craving", at(10));
  assert.equal(easy.values.mood, 0);
  const noClock = makeBody({ craving: 80 }, { hero: { guiltProne: true } });
  Body.giveIn(noClock, "craving");
  assert.equal(noClock.values.mood, 0); // the flag is returned, nothing applied without a clock
});

// ---- Persistence ----

test("events, offsets, masks and the mood survive a snapshot and a JSON round trip", () => {
  const out = apply(makeBody({ sleepiness: 70 }), [{ type: "scare", intensity: 3 }, { type: "humiliation", intensity: 2 }]);
  assert.deepEqual(plain(Body.sanitize(JSON.parse(JSON.stringify(out.state)))), plain(out.state));
  assert.deepEqual(plain(Body.restore(Body.snapshot(out.state))), plain(out.state));
  const repaired = Body.sanitize({ ...JSON.parse(JSON.stringify(out.state)), offsets: [{ type: "bogus", startMs: 0, amount: 1, halfLifeHours: 1 }, { type: "laugh", startMs: "x" }, null], masks: [{ tracker: "nope" }], recent: "x" });
  assert.deepEqual(plain(repaired.offsets), []);
  assert.deepEqual(plain(repaired.masks), []);
  assert.deepEqual(plain(repaired.recent), []);
});

// ---- Scripted day ----

test("a bad afternoon: a humiliation lowers the mood for hours, a good meal and a laugh bring it back", () => {
  let state = makeBody({}, { clockMs: at(14) });
  let clock = at(14);
  const mood = () => state.values.mood;
  const hit = Body.applyEvents(state, [{ type: "humiliation", intensity: 3 }], clock);
  state = hit.state;
  assert.ok(mood() <= -19);
  assert.ok(Body.toPrompt(state).includes("Hero feels:"));
  for (let h = 0; h < 3; h++) {
    const out = run(state, [{ activity: "idle", minutes: 60 }], clock);
    state = out.state;
    clock = out.clockMs;
  }
  assert.ok(mood() > -19 && mood() < -2, "after 3 hours " + mood()); // decaying, still there
  const better = Body.applyEvents(state, [{ type: "treat", intensity: 3 }, { type: "laugh", intensity: 2 }], clock).state;
  assert.ok(better.values.mood > mood() + 10);
});

// ---- Indulgence (found missing in M9: nothing relieved the desire or the vice) ----

test("indulgence relieves the targeted urge by its fraction, gives a pleasure, and defaults to the habit", () => {
  const body = makeBody({ viceUrge: 80, desire: 60, craving: 50 });
  const habit = apply(body, [{ type: "indulgence", intensity: 3 }]);
  near(habit.state.values.viceUrge, 80 * (1 - BODY_EVENTS.indulgence.relieve[2]), 1e-9);
  assert.equal(habit.state.values.desire, 60); // another appetite is untouched
  assert.deepEqual(plain(habit.applied[0].relieved), { appetite: "viceUrge", amount: 80 * BODY_EVENTS.indulgence.relieve[2] });
  near(habit.state.offsets[0].amount, BODY_EVENTS.indulgence.mood[2], 1e-9);
  const light = apply(body, [{ type: "indulgence", intensity: 1, appetite: "sex" }]);
  near(light.state.values.desire, 60 * (1 - BODY_EVENTS.indulgence.relieve[0]), 1e-9);
  const food = apply(body, [{ type: "indulgence", intensity: 2, appetite: "food" }]);
  near(food.state.values.craving, 50 * (1 - BODY_EVENTS.indulgence.relieve[1]), 1e-9);
});

test("indulgence also drops a pending cue, and does nothing to an appetite the hero does not have", () => {
  const withCue = makeBody({ viceUrge: 40 });
  Body.cue(withCue, "viceUrge", 30);
  const out = apply(withCue, [{ type: "indulgence", intensity: 3 }]);
  assert.equal(out.state.cues.viceUrge, 0);
  const none = apply(makeBody({}, { levels: { ...NORMAL, viceUrge: "none" } }), [{ type: "indulgence", intensity: 3 }]);
  assert.equal(none.applied[0].relieved, null);
  assert.equal(none.state.values.viceUrge, 0);
  // adults only: the desire of a hero who is not an adult cannot be touched either
  const minor = Body.sanitize({ values: { ...NEUTRAL, desire: 50 }, hero: { adult: false, appetites: { desire: "obsessive" } } });
  const result = Body.applyEvents(Body.updateBands(minor, at(10)), [{ type: "indulgence", intensity: 3, appetite: "sex" }], at(10));
  assert.equal(result.applied[0].relieved, null);
  assert.equal(result.state.values.desire, 0);
});

test("a guilt-prone hero regrets an indulgence a little; an easygoing one does not", () => {
  const prone = apply(makeBody({ viceUrge: 70 }, { hero: { guiltProne: true } }), [{ type: "indulgence", intensity: 2 }]);
  assert.equal(prone.applied[0].guilt, true);
  assert.ok(prone.state.offsets.some((o) => o.type === "shame"));
  const easy = apply(makeBody({ viceUrge: 70 }, { hero: { guiltProne: false } }), [{ type: "indulgence", intensity: 2 }]);
  assert.equal(easy.applied[0].guilt, undefined);
  assert.ok(!easy.state.offsets.some((o) => o.type === "shame"));
  const contact = apply(makeBody({ contactNeed: 70 }, { hero: { guiltProne: true } }), [{ type: "indulgence", intensity: 2, appetite: "contact" }]);
  assert.equal(contact.applied[0].guilt, undefined); // seeing people is not a guilty pleasure
});

test("hunger plateaus: it builds up more slowly near the top", () => {
  const grow = (from) => run(makeBody({ hunger: from }), [{ activity: "idle", minutes: 60 }], at(10)).state.values.hunger - from;
  assert.ok(grow(90) < grow(30) * 0.8, `${grow(90)} vs ${grow(30)}`);
  assert.ok(grow(90) > 0);
  assert.equal(run(makeBody({ hunger: 100 }), [{ activity: "idle", minutes: 600 }], at(10)).state.values.hunger, 100);
});
