// M9: representative days (dev/simulate-day.js) as regression tests of the tuning in src/body-data.js.
// If a number is retuned and one of these fails, look at the day first (node dev/simulate-day.js <day>): the invariants
// describe what an ordinary day should feel like, not the exact values.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { DAYS, START, playDay, hhmm } = require("../dev/simulate-day");

const app = loadApp({ files: ["clock.js", "rng.js", "body-data.js", "body.js"] });
const { Rng, Body, BODY_TRACKERS, BODY_EASE_FACTOR } = app;

const hourOf = (ms) => new Date(ms).getUTCHours() + new Date(ms).getUTCMinutes() / 60;
// The row of the step that STARTS at `time`: its values are the state at the END of that step.
const rowAt = (result, time) => result.rows.find((r) => hhmm(r.startMs) === time);
// The state of the hero when the diary reaches `time` (the last step that ended at or before it).
const stateAt = (result, time) => {
  const [h, m] = time.split(":").map(Number);
  let target = Date.UTC(1995, 2, 14, h, m);
  while (target < result.rows[0].startMs) target += 86400000; // a diary that crosses midnight
  const done = result.rows.filter((r) => r.endMs <= target);
  return done.length ? done[done.length - 1] : result.rows[0];
};
const last = (result) => result.rows[result.rows.length - 1];
const maxOf = (result, id) => Math.max(...result.rows.map((r) => r.values[id]));
const minOf = (result, id) => Math.min(...result.rows.map((r) => r.values[id]));
const play = (name, options = {}) => playDay(DAYS[name], { startValues: START[name] || {}, ...options });

// ---- The ordinary office day ----

test("office day: meals come when the hero is hungry, not before and not long after", () => {
  const day = play("office");
  const noon = stateAt(day, "12:30"); // 4.8 h after breakfast
  assert.ok(noon.values.hunger >= 30 && noon.values.hunger <= 50, "hunger before lunch " + noon.values.hunger);
  const supper = stateAt(day, "19:30"); // 5.8 h after lunch
  assert.ok(supper.values.hunger >= 40 && supper.values.hunger <= 65, "hunger before supper " + supper.values.hunger);
  const morning = stateAt(day, "11:00"); // 3.3 h after breakfast: a faint emptiness at most
  assert.ok(morning.values.hunger < 40 && morning.values.hunger >= 15, "hunger at 11:00 " + morning.values.hunger);
});

test("office day: tired in the evening, but not collapsing", () => {
  const day = play("office");
  const evening = stateAt(day, "22:10");
  assert.ok(evening.values.sleepiness >= 55 && evening.values.sleepiness <= 80, "evening " + evening.values.sleepiness);
  assert.ok(evening.felt.sleepiness < 85, "felt " + evening.felt.sleepiness);
  assert.ok(stateAt(day, "15:00").felt.sleepiness < 60, "felt at 15:00"); // the afternoon dip is a dip, not exhaustion
});

test("office day: a night's sleep lasts 7 to 9 hours and the hero wakes in the morning", () => {
  const night = last(play("office"));
  assert.ok(night.elapsed >= 420 && night.elapsed <= 540, "slept " + night.elapsed + " min");
  assert.ok(hourOf(night.endMs) >= 5.5 && hourOf(night.endMs) <= 8.5, "woke at " + hhmm(night.endMs));
  assert.ok(night.values.sleepiness <= 10);
  assert.ok(night.values.discomfort <= 5 && night.values.stress <= 10); // the night also rests the body
});

test("office day: needs never become desperate when the hero takes care of them", () => {
  const day = play("office");
  day.rows.forEach((r, i) => {
    if (r.step.activity === "toilet") assert.ok(day.rows[i - 1].values.bladder <= 60, `bladder before the toilet at ${hhmm(r.startMs)}: ${day.rows[i - 1].values.bladder}`);
  });
  assert.ok(maxOf(day, "thirst") <= 85, "thirst " + maxOf(day, "thirst"));
  for (const id of ["hunger", "thirst", "bladder", "boredom", "stress", "discomfort", "craving"]) assert.ok(maxOf(day, id) < 80, `${id} reached ${maxOf(day, id)}`);
});

test("office day: mood stays ordinary, willpower is used up slowly", () => {
  const day = play("office");
  assert.ok(minOf(day, "mood") >= -25 && maxOf(day, "mood") <= 10, `mood ${minOf(day, "mood")}..${maxOf(day, "mood")}`);
  assert.ok(stateAt(day, "18:00").values.willpower >= 40, "willpower at 18:00 " + stateAt(day, "18:00").values.willpower);
  assert.ok(stateAt(day, "18:00").values.willpower <= 80); // a day of work does cost something
});

test("office day: an ordinary person has no noticeable urge to eat, a marked one sometimes, an obsessive one often", () => {
  const peak = (level) => maxOf(play("office", { levels: { craving: level } }), "craving");
  const [low, normal, marked, obsessive] = ["low", "normal", "marked", "obsessive"].map(peak);
  assert.ok(low <= normal && normal < marked && marked < obsessive, [low, normal, marked, obsessive].join(" "));
  assert.ok(normal < 20, "normal " + normal); // never a noticeable urge
  assert.ok(marked >= 15 && marked < 50, "marked " + marked);
  assert.ok(obsessive >= 35, "obsessive " + obsessive);
});

test("office day: company is missed a little in the evening, quiet is wanted after people, nothing runs away", () => {
  const day = play("office");
  assert.ok(stateAt(day, "22:00").values.contactNeed >= 20 && maxOf(day, "contactNeed") < 60, "company " + stateAt(day, "22:00").values.contactNeed);
  assert.ok(maxOf(day, "solitudeNeed") < 40);
  assert.ok(maxOf(day, "desire") < 40); // a normal level of desire is a background
});

// ---- Other days ----

test("student day: long classes bore and tire, but not to the breaking point", () => {
  const day = play("student");
  assert.ok(stateAt(day, "15:00").values.boredom >= 50, "bored at 15:00 " + stateAt(day, "15:00").values.boredom);
  assert.ok(maxOf(day, "boredom") <= 100);
  assert.ok(stateAt(day, "22:00").values.sleepiness <= 85, "tired at 22:00 " + stateAt(day, "22:00").values.sleepiness);
  assert.ok(minOf(day, "mood") >= -45, "mood " + minOf(day, "mood"));
  const night = last(day);
  assert.ok(night.elapsed >= 420, "slept " + night.elapsed);
});

test("lazy day: little tiredness, a shorter night but still a night, a lower mood from boredom is not required", () => {
  const day = play("lazy");
  assert.ok(stateAt(day, "23:30").values.sleepiness < 60, "tired at 23:30 " + stateAt(day, "23:30").values.sleepiness);
  const night = last(day);
  assert.ok(night.elapsed >= 360 && night.elapsed <= 560, "slept " + night.elapsed);
  assert.ok(hourOf(night.endMs) >= 5.5 && hourOf(night.endMs) <= 9.5, "woke at " + hhmm(night.endMs));
  assert.ok(minOf(day, "mood") >= -25);
});

test("fasting day: hunger builds up to gnawing by the evening and prevents sleep, the hero is miserable", () => {
  const day = play("fasting");
  assert.ok(stateAt(day, "14:00").values.hunger >= 60 && stateAt(day, "14:00").values.hunger < 95, "hunger at 14:00 " + stateAt(day, "14:00").values.hunger);
  assert.ok(stateAt(day, "17:00").values.hunger >= 75, "hunger at 17:00 " + stateAt(day, "17:00").values.hunger);
  assert.ok(stateAt(day, "10:00").values.hunger < 60, "not yet starving at 10:00");
  assert.ok(maxOf(day, "hunger") <= 100);
  assert.ok(minOf(day, "mood") <= -25, "mood " + minOf(day, "mood"));
  assert.ok(stateAt(day, "18:00").values.craving >= 50, "craving " + stateAt(day, "18:00").values.craving);
  const bed = last(day);
  assert.equal(bed.interrupted && bed.interrupted.reason, "hunger"); // too hungry to sleep on
});

test("night shift: a day sleep of 6 to 9 hours, and a night of work that is hard but survivable", () => {
  const day = play("nightshift");
  const sleep = day.rows.find((r) => r.step.activity === "sleep");
  assert.ok(sleep.elapsed >= 360 && sleep.elapsed <= 540, "day sleep " + sleep.elapsed);
  const lowPoint = stateAt(day, "04:10"); // the body clock's lowest point, after 8 h awake of work
  assert.ok(lowPoint.felt.sleepiness >= 75, "exhausted at 4 am: " + lowPoint.felt.sleepiness);
  assert.ok(minOf(day, "willpower") >= 0 && minOf(day, "mood") >= -50);
});

// ---- Robustness over heroes and chance ----

test("200 random heroes with variance live an office day without absurd values", () => {
  const rng = Rng.create(909);
  for (let i = 0; i < 200; i++) {
    const hero = {
      metabolism: rng.range(0.8, 1.2), bladder: rng.range(0.8, 1.2), sensitivity: rng.range(0.8, 1.2), reactivity: rng.range(0.8, 1.2),
      selfControl: rng.range(0.8, 1.2), chronotypeShiftHours: rng.range(-2, 2), guiltProne: rng.chance(0.3),
    };
    const levels = {};
    for (const id of ["craving", "desire", "contactNeed", "solitudeNeed", "viceUrge"]) levels[id] = rng.pick(["none", "low", "normal", "normal", "marked"]);
    levels.craving = levels.craving === "none" ? "low" : levels.craving;
    const day = play("office", { seed: i + 1, hero, levels, variance: true });
    for (const r of day.rows) for (const t of BODY_TRACKERS) assert.ok(Number.isFinite(r.values[t.id]) && r.values[t.id] >= t.min && r.values[t.id] <= t.max);
    const noon = stateAt(day, "12:30");
    assert.ok(noon.values.hunger >= 20 && noon.values.hunger <= 62, `hunger before lunch ${noon.values.hunger} (seed ${i + 1})`);
    const night = last(day);
    assert.ok(night.elapsed >= 360 && night.elapsed <= 560, `night ${night.elapsed} min (seed ${i + 1})`);
    assert.ok(minOf(day, "mood") >= -40, `mood ${minOf(day, "mood")} (seed ${i + 1})`);
    assert.ok(stateAt(day, "22:10").felt.sleepiness < 95, `felt tiredness at 22:10 ${stateAt(day, "22:10").felt.sleepiness} (seed ${i + 1})`);
  }
});

// ---- Taking shoes off ----

test("taking tight clothes off eases the discomfort in proportion to what has accumulated", () => {
  const body = (discomfort) => Body.sanitize({
    values: { hunger: 0, thirst: 0, bladder: 0, sleepiness: 0, discomfort, boredom: 0, stress: 0, craving: 0, desire: 0, contactNeed: 0, solitudeNeed: 0, viceUrge: 0, willpower: 100, mood: 0 },
    hero: { metabolism: 1, bladder: 1, sensitivity: 1, reactivity: 1, selfControl: 1, chronotypeShiftHours: 0, adult: true, appetites: { craving: "normal" } },
  });
  const relief = (discomfort) => {
    const out = Body.integrate(body(discomfort), [{ activity: "undress", minutes: 5 }], Date.UTC(1995, 2, 14, 19), Rng.create(1), { variance: false });
    return discomfort - out.state.values.discomfort;
  };
  const small = relief(20);
  const large = relief(60);
  assert.ok(Math.abs(small - 20 * BODY_EASE_FACTOR) < 0.5, "small " + small);
  assert.ok(Math.abs(large - 60 * BODY_EASE_FACTOR) < 0.5, "large " + large);
  assert.ok(large > 2.5 * small); // the longer the day in tight shoes, the better it feels
  assert.equal(relief(0), 0);
});

test("the walk to work in tight shoes builds discomfort that the evening undressing then relieves", () => {
  const day = playDay([
    { at: "08:00", activity: "walk", minutes: 60 }, { at: "09:00", activity: "desk_work", minutes: 240 }, { at: "13:00", activity: "walk", minutes: 60 },
    { at: "14:00", activity: "desk_work", minutes: 240 }, { at: "18:00", activity: "walk", minutes: 60 }, { at: "19:00", activity: "undress", minutes: 10 },
  ], { hero: { sensitivity: 1.2 } });
  const arrival = day.rows[day.rows.length - 2];
  const undressed = last(day);
  assert.ok(arrival.values.discomfort >= 35, "discomfort on arrival " + arrival.values.discomfort);
  assert.ok(undressed.values.discomfort <= arrival.values.discomfort * 0.75);
});
