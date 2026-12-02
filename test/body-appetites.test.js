// M3: temperament, appetites (cravings, desire, needs for people), willpower and interruptions of sleep.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp({ files: ["clock.js", "rng.js", "body-data.js", "body.js"] });
const {
  Rng, Body, BODY_TRACKERS, BODY_APPETITE_IDS, BODY_APPETITE_LEVELS, BODY_APPETITE_STRENGTH, BODY_APPETITES, BODY_VICE_KINDS,
  BODY_RESIST, BODY_CUE_MAX, BODY_GIVE_IN_FACTOR, BODY_LOW_SELF_CONTROL,
} = app;

const at = (h, m = 0) => Date.UTC(1995, 2, 14, h, m);
const NEUTRAL = {
  hunger: 0, thirst: 0, bladder: 0, sleepiness: 0, discomfort: 0, boredom: 0, stress: 0,
  craving: 0, desire: 0, contactNeed: 0, solitudeNeed: 0, viceUrge: 0, willpower: 100, mood: 0,
};
const NORMAL = { craving: "normal", desire: "normal", contactNeed: "normal", solitudeNeed: "normal", viceUrge: "normal" };
const PLAIN_HERO = { metabolism: 1, bladder: 1, sensitivity: 1, reactivity: 1, selfControl: 1, chronotypeShiftHours: 0, guiltProne: false, adult: true };

function makeBody(values = {}, { clockMs = at(10), hero = {}, levels = NORMAL } = {}) {
  const state = Body.sanitize({ values: { ...NEUTRAL, ...values }, hero: { ...PLAIN_HERO, ...hero, appetites: { ...levels, ...(hero.appetites || {}) } } });
  return Body.updateBands(state, clockMs);
}
const NO_VARIANCE = { variance: false, interrupt: false };
const run = (state, segments, clockMs = at(10), options = NO_VARIANCE) => Body.integrate(state, segments, clockMs, Rng.create(1), options);
const idle = (minutes) => [{ activity: "idle", minutes }];
const urgeAfter = (values, id, segments, options = {}) => run(makeBody(values, options), segments).state.values[id];

// ---- Temperament sheet ----

test("the temperament sheet is deterministic per seed and complete", () => {
  const a = Body.init(Rng.create(11), { clockMs: at(9) });
  const b = Body.init(Rng.create(11), { clockMs: at(9) });
  assert.deepEqual(plain(a), plain(b));
  assert.deepEqual(plain(Object.keys(a.hero.appetites)), plain(BODY_APPETITE_IDS));
  for (const id of BODY_APPETITE_IDS) assert.ok(BODY_APPETITE_LEVELS.includes(a.hero.appetites[id]), id);
});

test("over many characters: levels follow the tables, obsessions are rare and never more than one", () => {
  const N = 2000;
  const heroes = Array.from({ length: N }, (_, i) => Body.init(Rng.create(i + 1), { clockMs: at(9) }).hero);
  let withObsessive = 0;
  for (const h of heroes) {
    const obsessive = BODY_APPETITE_IDS.filter((id) => h.appetites[id] === "obsessive").length;
    assert.ok(obsessive <= 1);
    if (obsessive) withObsessive++;
    assert.notEqual(h.appetites.craving, "none"); // everybody eats
  }
  const share = (id, level) => heroes.filter((h) => h.appetites[id] === level).length / N;
  assert.ok(withObsessive / N > 0.05 && withObsessive / N < 0.4, "with an obsessive appetite: " + withObsessive / N);
  assert.ok(share("viceUrge", "none") > 0.5, "most characters have no vice");
  assert.ok(share("desire", "none") > 0.01 && share("desire", "none") < 0.15);
  assert.ok(share("desire", "normal") > 0.35 && share("desire", "normal") < 0.55, "normal desire " + share("desire", "normal"));
  assert.ok(share("contactNeed", "low") + share("contactNeed", "normal") > 0.6);
  assert.ok(share("craving", "marked") + share("craving", "obsessive") < 0.4);
});

test("low self-control makes marked and obsessive levels more frequent", () => {
  const heroes = Array.from({ length: 3000 }, (_, i) => Body.init(Rng.create(i + 1), { clockMs: at(9) }).hero);
  const intense = (group) => {
    let n = 0;
    let total = 0;
    for (const h of group) for (const id of BODY_APPETITE_IDS) { total++; if (["marked", "obsessive"].includes(h.appetites[id])) n++; }
    return n / total;
  };
  const low = heroes.filter((h) => h.selfControl < BODY_LOW_SELF_CONTROL);
  const high = heroes.filter((h) => h.selfControl >= BODY_LOW_SELF_CONTROL);
  assert.ok(low.length > 500 && high.length > 500);
  assert.ok(intense(low) > intense(high) * 1.1, `${intense(low)} vs ${intense(high)}`);
});

test("the vice kind exists exactly when the vice appetite does", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const h = Body.init(Rng.create(seed), { clockMs: at(9) }).hero;
    if (h.appetites.viceUrge === "none") assert.equal(h.viceKind, null);
    else assert.ok(BODY_VICE_KINDS.includes(h.viceKind));
  }
});

test("adults only: a non-adult character never has desire, and nothing can change that", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const b = Body.init(Rng.create(seed), { clockMs: at(9), adult: false });
    assert.equal(b.hero.adult, false);
    assert.equal(b.hero.appetites.desire, "none");
    assert.equal(b.values.desire, 0);
  }
  const forced = Body.sanitize({ values: { ...NEUTRAL, desire: 70 }, hero: { adult: false, appetites: { desire: "obsessive" } } });
  assert.equal(forced.hero.appetites.desire, "none");
  assert.equal(forced.values.desire, 0);
  const grown = run(forced, idle(600));
  assert.equal(grown.state.values.desire, 0);
  assert.equal(Body.cue(grown.state, "desire", 30), false);
  assert.deepEqual(plain(Body.giveIn(grown.state, "desire")), { ok: false, relieved: 0, guilt: false });
});

test("sanitize: missing levels become none (food low at least), at most one obsessive, bad values repaired", () => {
  const s = Body.sanitize({ values: NEUTRAL, hero: { appetites: { craving: "none", desire: "obsessive", contactNeed: "obsessive", viceUrge: "banana" }, viceKind: "tobacco" } });
  assert.equal(s.hero.appetites.craving, "low");
  assert.equal(s.hero.appetites.desire, "obsessive");
  assert.equal(s.hero.appetites.contactNeed, "marked");
  assert.equal(s.hero.appetites.solitudeNeed, "none");
  assert.equal(s.hero.appetites.viceUrge, "none");
  assert.equal(s.hero.viceKind, null); // no vice, no kind
  const bare = Body.sanitize({ values: { hunger: 0, thirst: 0, bladder: 0, sleepiness: 0, discomfort: 0, boredom: 0, stress: 0, craving: 0, willpower: 100, mood: 0 } });
  assert.equal(bare.values.desire, 0); // urges added after a save start at 0
  assert.equal(bare.hero.appetites.craving, "normal");
});

test("a 'none' appetite stays at zero for ever and ignores cues and giving in", () => {
  const body = makeBody({}, { levels: { ...NORMAL, desire: "none", viceUrge: "none" } });
  const out = run(body, [{ activity: "idle", minutes: 600 }, { activity: "desk_work", minutes: 600 }]);
  assert.equal(out.state.values.desire, 0);
  assert.equal(out.state.values.viceUrge, 0);
  assert.ok(out.state.values.contactNeed > 0);
  assert.equal(Body.cue(out.state, "viceUrge", 40), false);
  assert.equal(Body.giveIn(out.state, "viceUrge").ok, false);
});

test("newly drawn characters start with urges scaled by their level (none = 0)", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const b = Body.init(Rng.create(seed), { clockMs: at(9) });
    for (const id of BODY_APPETITE_IDS) {
      if (b.hero.appetites[id] === "none") assert.equal(b.values[id], 0, id);
      assert.ok(b.values[id] >= 0 && b.values[id] <= 100);
    }
  }
});

// ---- Appetite dynamics ----

test("the urge to eat follows hunger and stays near zero when everything is calm", () => {
  assert.ok(urgeAfter({ hunger: 70 }, "craving", idle(180)) > urgeAfter({ hunger: 20 }, "craving", idle(180)) + 10);
  assert.ok(urgeAfter({ hunger: 0 }, "craving", idle(240)) < 2);
});

test("stress, boredom, tiredness and low willpower amplify the urge to eat", () => {
  const calm = urgeAfter({ hunger: 55 }, "craving", [{ activity: "walk", minutes: 120 }]);
  for (const amplifier of [{ stress: 90 }, { boredom: 90 }, { sleepiness: 90 }, { willpower: 5 }]) {
    assert.ok(urgeAfter({ hunger: 55, ...amplifier }, "craving", [{ activity: "walk", minutes: 120 }]) > calm, JSON.stringify(amplifier));
  }
});

test("strength scales the build-up: an obsessive urge grows much faster than a low one", () => {
  const level = (l) => urgeAfter({ hunger: 55 }, "craving", idle(180), { levels: { ...NORMAL, craving: l } });
  const [low, normal, marked, obsessive] = ["low", "normal", "marked", "obsessive"].map(level);
  assert.ok(low < normal && normal < marked && marked < obsessive, [low, normal, marked, obsessive].join(" < "));
  assert.ok(obsessive > 2.5 * normal, `${obsessive} vs ${normal}`);
});

test("eating relieves the urge to eat as well as the hunger", () => {
  const out = run(makeBody({ hunger: 60, craving: 70 }), [{ activity: "eat_meal", minutes: 20, portion: "medium" }]);
  assert.ok(out.state.values.craving < 70 - BODY_APPETITES.craving.relievedByEffect.eat * 40 + 5);
  assert.ok(out.state.values.hunger < 20);
});

test("the need for company builds up alone and falls with a friendly chat, the need for quiet does the opposite", () => {
  const start = { contactNeed: 40, solitudeNeed: 40 };
  const alone = run(makeBody(start), idle(120)).state.values;
  const chat = run(makeBody(start), [{ activity: "chat_light", minutes: 120 }]).state.values;
  assert.ok(alone.contactNeed > 40 && chat.contactNeed < 40);
  assert.ok(alone.solitudeNeed < 40 && chat.solitudeNeed > 40);
  const tense = run(makeBody(start), [{ activity: "chat_tense", minutes: 60 }]).state.values;
  assert.ok(tense.solitudeNeed > chat.solitudeNeed / 2 + 0 && tense.solitudeNeed > 40);
});

test("desire is suppressed by exhaustion, pain and acute stress, and exercise lowers it", () => {
  const base = urgeAfter({}, "desire", idle(240));
  assert.ok(base > 2.5);
  assert.ok(urgeAfter({ sleepiness: 98, discomfort: 90 }, "desire", idle(240)) < base * 0.6);
  assert.ok(urgeAfter({ stress: 100 }, "desire", idle(240)) < base);
  assert.ok(urgeAfter({ desire: 40 }, "desire", [{ activity: "exercise_hard", minutes: 60 }]) < urgeAfter({ desire: 40 }, "desire", idle(60)));
});

test("sleeping slows the build-up of the urges", () => {
  const awake = urgeAfter({ sleepiness: 80 }, "desire", [{ activity: "idle", minutes: 240 }]);
  const asleep = urgeAfter({ sleepiness: 80 }, "desire", [{ activity: "sleep", minutes: 240 }]);
  assert.ok(asleep < awake * 0.6, `${asleep} vs ${awake}`);
});

test("the vice urge is amplified by stress and boredom", () => {
  const calm = urgeAfter({}, "viceUrge", idle(180));
  assert.ok(urgeAfter({ stress: 90, boredom: 90 }, "viceUrge", idle(180)) > calm * 1.3);
});

test("all trackers, including the new ones, stay in range over random sequences", () => {
  const rng = Rng.create(31);
  for (let i = 0; i < 200; i++) {
    const body = Body.init(Rng.create(i + 1), { clockMs: at(rng.int(0, 23), rng.int(0, 59)) });
    const segments = Array.from({ length: rng.int(1, 4) }, () => ({ activity: rng.pick(Object.keys(app.BODY_ACTIVITIES)), minutes: rng.int(1, 500), portion: rng.pick(["small", "medium", "large"]) }));
    const out = Body.integrate(body, segments, at(rng.int(0, 23)), rng);
    for (const t of BODY_TRACKERS) {
      const x = out.state.values[t.id];
      assert.ok(x >= t.min && x <= t.max && Number.isFinite(x), `${t.id} = ${x}`);
    }
    for (const id of BODY_APPETITE_IDS) assert.ok(out.state.cues[id] >= 0 && out.state.cues[id] <= BODY_CUE_MAX);
  }
});

// ---- Willpower ----

test("resisting an urge drains willpower in proportion to how strong it is", () => {
  const drainOver30 = (urge, hero = {}) => {
    const calm = makeBody({ willpower: 60, craving: 0 }, { levels: { ...NORMAL, craving: "none", contactNeed: "none", solitudeNeed: "none", desire: "none", viceUrge: "none" } });
    const strong = makeBody({ willpower: 60, craving: urge }, { hero, levels: { ...NORMAL, desire: "none", contactNeed: "none", solitudeNeed: "none", viceUrge: "none" } });
    const a = run(calm, idle(30)).state.values.willpower;
    const b = run(strong, idle(30)).state.values.willpower;
    return a - b;
  };
  const d70 = drainOver30(70);
  const d90 = drainOver30(90);
  const expected70 = (70 - BODY_RESIST.from) * BODY_RESIST.drainPerPointHour * 0.5;
  assert.ok(d70 > expected70 * 0.6 && d70 < expected70 * 1.4, `d70 ${d70} vs ${expected70}`);
  assert.ok(d90 > d70 * 1.5, `${d90} vs ${d70}`);
  assert.ok(Math.abs(drainOver30(40)) < 0.5); // below the line there is nothing to resist
});

test("self-control reduces the drain, and rest restores willpower at the documented rate", () => {
  const only = { craving: "normal", desire: "none", contactNeed: "none", solitudeNeed: "none", viceUrge: "none" };
  const lost = (selfControl) => 60 - run(makeBody({ willpower: 60, craving: 90, hunger: 100 }, { hero: { selfControl }, levels: only }), idle(30)).state.values.willpower;
  assert.ok(lost(1.2) < lost(0.8));
  const calmLevels = { craving: "low", desire: "none", contactNeed: "none", solitudeNeed: "none", viceUrge: "none" };
  const rested = run(makeBody({ willpower: 40 }, { levels: calmLevels }), idle(60)).state.values.willpower;
  assert.ok(Math.abs(rested - (40 + app.BODY_TRACKER_BY_ID.willpower.baseDriftPerHour)) < 0.5, "restored " + rested);
});

test("resisting costs nothing while asleep", () => {
  const out = run(makeBody({ willpower: 60, craving: 90 }, { levels: { ...NORMAL, desire: "none" } }), [{ activity: "sleep", minutes: 120 }]);
  assert.ok(out.state.values.willpower >= 60);
});

// ---- Pressures in the prompt ----

test("pressures: strong urges, low willpower, and 'can no longer hold back' only at zero willpower", () => {
  const body = (values) => makeBody({ craving: 70, ...values });
  assert.doesNotMatch(Body.toPrompt(makeBody({ craving: 30 })), /Pressures/);
  const strong = Body.toPrompt(body({ willpower: 90 }));
  assert.match(strong, /Pressures: the urge to eat is strong, resisting takes real effort\./);
  assert.doesNotMatch(strong, /low|hold back/);
  const low = Body.toPrompt(body({ willpower: 20 }));
  assert.match(low, /willpower is low, so resisting is hard/);
  assert.doesNotMatch(low, /hold back/);
  const nearly = Body.toPrompt(body({ willpower: 0.6 }));
  assert.doesNotMatch(nearly, /hold back/);
  const none = Body.toPrompt(body({ willpower: 0 }));
  assert.match(none, /the hero can no longer hold back against the urge to eat/);
  for (const text of [strong, low, none]) assert.doesNotMatch(text.split("Pressures")[1], /\d/);
});

test("pressures ignore appetites the hero does not have, and list the strongest first", () => {
  const body = makeBody({ craving: 65, desire: 90, viceUrge: 99, willpower: 80 }, { levels: { ...NORMAL, viceUrge: "none" } });
  const facts = Body.pressures(body);
  assert.equal(facts.length, 2);
  assert.match(facts[0], /desire/);
  assert.match(facts[1], /urge to eat/);
  assert.ok(!facts.some((f) => /habit/.test(f)));
});

// ---- Cues and giving in ----

test("a cue bumps the felt urge, fades with its half-life, and is capped", () => {
  const body = makeBody({ craving: 10 });
  assert.equal(Body.cue(body, "craving", 40), true);
  assert.equal(body.values.craving, 10); // the stored value is not touched
  assert.equal(Body.felt(body, "craving"), 50);
  assert.ok(body.bands.craving >= 2);
  const later = run(body, idle(120)).state; // two half-lives
  assert.ok(later.cues.craving > 8 && later.cues.craving < 12, "cue " + later.cues.craving);
  Body.cue(body, "craving", 999);
  assert.equal(body.cues.craving, BODY_CUE_MAX);
  for (const bad of [0, -5, NaN, "20", null]) assert.equal(Body.cue(body, "craving", bad), false);
  assert.equal(Body.cue(body, "hunger", 10), false); // not an appetite
});

test("giving in drops the urge at once; guilt only for guilt-prone heroes and only for appetites that carry it", () => {
  const prone = makeBody({ craving: 80, contactNeed: 80 }, { hero: { guiltProne: true } });
  Body.cue(prone, "craving", 20);
  const result = Body.giveIn(prone, "craving");
  assert.equal(result.ok, true);
  assert.equal(result.guilt, true);
  assert.equal(prone.values.craving, 80 * BODY_GIVE_IN_FACTOR);
  assert.equal(prone.cues.craving, 0);
  assert.equal(result.relieved, 80 - 80 * BODY_GIVE_IN_FACTOR);
  assert.equal(Body.giveIn(prone, "contactNeed").guilt, false); // calling a friend is not a guilty pleasure
  const easygoing = makeBody({ craving: 80 }, { hero: { guiltProne: false } });
  assert.equal(Body.giveIn(easygoing, "craving").guilt, false);
  assert.equal(Body.giveIn(easygoing, "hunger").ok, false);
});

// ---- Sleep interruptions ----

const CUT = { variance: false }; // interruptions on (the default), variance off so that the times are exact

test("a sleep with a full bladder is cut within one sub-step of the exact time, and later segments are dropped", () => {
  const start = makeBody({ bladder: 70, sleepiness: 90 });
  const out = run(start, [{ activity: "sleep", minutes: 480 }, { activity: "walk", minutes: 30 }], at(23), CUT);
  assert.equal(out.interrupted.reason, "bladder");
  const exact = ((80 - 70) / 3) * 60; // 200 min: bladder 3 /h while asleep
  assert.ok(out.interrupted.minutesDone >= exact && out.interrupted.minutesDone <= exact + 15, "cut at " + out.interrupted.minutesDone);
  assert.equal(out.interrupted.minutesPlanned, 480);
  assert.equal(out.elapsedMinutes, out.interrupted.minutesDone);
  assert.equal(out.clockMs, at(23) + out.elapsedMinutes * 60000);
  assert.equal(out.interrupted.atMs, out.clockMs);
  assert.equal(out.journal.segments.length, 1); // the walk was not applied
  assert.equal(out.clockMs % 60000, 0);
  assert.equal(out.journal.interrupted.reason, "bladder");
});

test("a hunger above the limit also wakes the sleeper", () => {
  const out = run(makeBody({ hunger: 85, sleepiness: 90 }), [{ activity: "sleep", minutes: 480 }], at(23), CUT);
  assert.equal(out.interrupted.reason, "hunger");
  assert.ok(out.interrupted.minutesDone >= 100 && out.interrupted.minutesDone <= 200, "cut at " + out.interrupted.minutesDone); // hunger builds up more slowly near the top
});

test("an alarm cuts the sleep exactly at its time, even between two sub-steps", () => {
  const alarm = at(23) + (7 * 60 + 40) * 60000; // 06:40 the next day
  const out = run(makeBody({ sleepiness: 100 }), [{ activity: "sleep", minutes: 600 }], at(23), { ...CUT, alarmMs: alarm });
  assert.equal(out.interrupted.reason, "alarm");
  assert.equal(out.interrupted.minutesDone, 460);
  assert.equal(out.clockMs, alarm);
  assert.equal(out.elapsedMinutes, 460);
  const past = run(makeBody({ sleepiness: 100 }), [{ activity: "sleep", minutes: 120 }], at(23), { ...CUT, alarmMs: at(22) });
  assert.equal(past.interrupted, null); // an alarm in the past does nothing
  const after = run(makeBody({ sleepiness: 100 }), [{ activity: "sleep", minutes: 120 }], at(23), { ...CUT, alarmMs: at(23) + 200 * 60000 });
  assert.equal(after.interrupted, null); // the alarm is after the end of the sleep
});

test("the sleeper wakes rested in the morning: the body clock keeps a night sleeper asleep, and the minimum duration holds", () => {
  const hour = (ms) => new Date(ms).getUTCHours() + new Date(ms).getUTCMinutes() / 60;
  const rested = run(makeBody({ sleepiness: 60 }), [{ activity: "sleep", minutes: 720 }], at(23), CUT);
  assert.equal(rested.interrupted.reason, "rested");
  assert.ok(Body.felt(rested.state, "sleepiness") <= app.BODY_SLEEP_WAKE.restedBelow);
  const wake = hour(rested.interrupted.atMs);
  assert.ok(wake >= 5.5 && wake <= 9.5, "woke at " + wake);
  // Tired only a little: the recovery is over long before, but at night the felt sleepiness stays high, so he sleeps on.
  const slept = run(makeBody({ sleepiness: 10 }), [{ activity: "sleep", minutes: 720 }], at(23), CUT);
  assert.equal(slept.interrupted.reason, "rested");
  assert.ok(slept.interrupted.minutesDone >= 180);
  assert.ok(hour(slept.interrupted.atMs) >= 5 && hour(slept.interrupted.atMs) <= 9.5, "woke at " + hour(slept.interrupted.atMs));
  // A daytime sleeper wakes as soon as the recovery is done (after the minimum): no night to hold him.
  const day = run(makeBody({ sleepiness: 40 }), [{ activity: "sleep", minutes: 600 }], at(9), CUT);
  assert.equal(day.interrupted.reason, "rested");
  assert.ok(day.interrupted.minutesDone >= 180 && day.interrupted.minutesDone <= 540, "slept " + day.interrupted.minutesDone);
  // The minimum duration of a nap.
  const nap = run(makeBody({ sleepiness: 10 }), [{ activity: "nap", minutes: 120 }], at(14), CUT);
  assert.equal(nap.interrupted.reason, "rested");
  assert.ok(nap.interrupted.minutesDone >= 20 && nap.interrupted.minutesDone <= 60);
});

test("a sleep that goes to its end, a non-sleeping activity or interrupt:false are never cut", () => {
  const whole = run(makeBody({ sleepiness: 100 }), [{ activity: "sleep", minutes: 240 }], at(23), CUT);
  assert.equal(whole.interrupted, null);
  assert.equal(whole.elapsedMinutes, 240);
  const walk = run(makeBody({ bladder: 95, hunger: 95 }), [{ activity: "walk", minutes: 120 }], at(10), CUT);
  assert.equal(walk.interrupted, null);
  const off = run(makeBody({ bladder: 70, sleepiness: 90 }), [{ activity: "sleep", minutes: 480 }], at(23), { interrupt: false, variance: false });
  assert.equal(off.interrupted, null);
  assert.equal(off.elapsedMinutes, 480);
});

// ---- Scripted evening ----

test("obsessive hunger evening: the hero resists, the urge and the pressure grow, willpower runs out, then he gives in", () => {
  let body = makeBody(
    { hunger: 55, sleepiness: 20, boredom: 30, stress: 30, craving: 25, willpower: 60 },
    { clockMs: at(18), hero: { guiltProne: true, appetites: { craving: "obsessive" } }, levels: { craving: "obsessive", desire: "none", contactNeed: "none", solitudeNeed: "none", viceUrge: "none" } },
  );
  let clock = at(18);
  const urges = [body.values.craving];
  const wills = [body.values.willpower];
  let sawPressure = false;
  let sawHoldBack = false;
  for (let hour = 0; hour < 8; hour++) {
    const out = run(body, idle(60), clock);
    body = out.state;
    clock = out.clockMs;
    urges.push(body.values.craving);
    wills.push(body.values.willpower);
    const prompt = Body.toPrompt(body);
    const holdBack = /no longer hold back/.test(prompt);
    assert.equal(holdBack, body.values.willpower <= 0.5, `hold back at hour ${hour}: willpower ${body.values.willpower}`);
    if (/resisting takes real effort/.test(prompt)) sawPressure = true;
    if (holdBack) { sawHoldBack = true; break; }
  }
  assert.ok(urges.every((u, i) => i === 0 || u >= urges[i - 1] - 1e-9), "the urge never falls while resisting: " + urges.join(","));
  assert.ok(wills[wills.length - 1] < wills[1] - 30, "willpower ran out: " + wills.join(","));
  assert.ok(sawPressure && sawHoldBack);
  // He gives in: the urge collapses and the pressure line disappears, with the guilt flag for the mood module.
  const result = Body.giveIn(body, "craving");
  assert.equal(result.guilt, true);
  assert.ok(body.values.craving <= 100 * BODY_GIVE_IN_FACTOR + 1e-9);
  const meal = run(body, [{ activity: "eat_meal", minutes: 25, portion: "large" }], clock);
  assert.ok(meal.state.values.hunger < body.values.hunger - 50);
  assert.doesNotMatch(Body.toPrompt(meal.state), /Pressures/);
});
