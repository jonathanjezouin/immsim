#!/usr/bin/env node
// M9 helper (development only): plays representative days through the body model, without any AI, and prints how the
// trackers evolve. Used to tune src/body-data.js and to write the regression tests of test/body-day.test.js.
//
//   node dev/simulate-day.js [office|student|lazy|fasting|nightshift] [--seed N] [--levels craving=obsessive,desire=none]
//                            [--variance] [--every]
//
// A day is a list of steps: { at: "HH:MM", activity, minutes, portion?, with? }. The simulator jumps to `at` with idle time
// if the previous step ended earlier, so the schedule reads like a diary.

"use strict";
const { loadApp } = require("../test/helpers/load");

const app = loadApp({ files: ["clock.js", "rng.js", "body-data.js", "body.js"] });
const { Body, Rng, BODY_TRACKERS } = app;

const DAYS = {
  // A normal weekday of an office worker.
  office: [
    { at: "07:00", activity: "idle", minutes: 10 }, { at: "07:10", activity: "toilet", minutes: 5 }, { at: "07:15", activity: "shower", minutes: 15 },
    { at: "07:30", activity: "dress", minutes: 10 }, { at: "07:40", activity: "eat_meal", minutes: 20, portion: "medium" },
    { at: "08:00", activity: "drink", minutes: 2, portion: "medium" }, { at: "08:05", activity: "walk", minutes: 20 }, { at: "08:25", activity: "transit", minutes: 30 },
    { at: "09:00", activity: "desk_work", minutes: 120 }, { at: "11:00", activity: "drink", minutes: 2, portion: "small" }, { at: "11:05", activity: "desk_work", minutes: 85 },
    { at: "12:30", activity: "toilet", minutes: 5 }, { at: "12:40", activity: "eat_meal", minutes: 35, portion: "medium", with: ["chat_light"] },
    { at: "13:30", activity: "desk_work", minutes: 150 }, { at: "16:00", activity: "drink", minutes: 2, portion: "small" }, { at: "16:05", activity: "desk_work", minutes: 85 },
    { at: "17:30", activity: "transit", minutes: 30 }, { at: "18:00", activity: "toilet", minutes: 5 }, { at: "18:10", activity: "chores", minutes: 40 },
    { at: "19:00", activity: "cook", minutes: 30 }, { at: "19:30", activity: "eat_meal", minutes: 30, portion: "medium" },
    { at: "20:00", activity: "screen_leisure", minutes: 120 }, { at: "22:00", activity: "toilet", minutes: 5 }, { at: "22:10", activity: "shower", minutes: 15 },
    { at: "22:25", activity: "drink", minutes: 2, portion: "medium" }, { at: "22:30", activity: "sleep", minutes: 540 },
  ],
  // A student day with long classes.
  student: [
    { at: "07:30", activity: "idle", minutes: 10 }, { at: "07:45", activity: "eat_snack", minutes: 10, portion: "medium" }, { at: "08:00", activity: "transit", minutes: 30 },
    { at: "08:30", activity: "class_listen", minutes: 120 }, { at: "10:30", activity: "chat_light", minutes: 10 }, { at: "10:40", activity: "drink", minutes: 3, portion: "medium" }, { at: "10:43", activity: "toilet", minutes: 5 }, { at: "10:50", activity: "class_listen", minutes: 90 },
    { at: "12:20", activity: "eat_meal", minutes: 40, portion: "medium", with: ["chat_light"] }, { at: "13:00", activity: "class_listen", minutes: 55 },
    { at: "13:55", activity: "toilet", minutes: 5 }, { at: "14:00", activity: "class_listen", minutes: 60 }, { at: "15:00", activity: "study", minutes: 55 }, { at: "15:55", activity: "drink", minutes: 3, portion: "medium" }, { at: "16:00", activity: "study", minutes: 60 }, { at: "17:00", activity: "transit", minutes: 30 }, { at: "17:30", activity: "exercise_light", minutes: 45 },
    { at: "18:30", activity: "shower", minutes: 15 }, { at: "19:00", activity: "eat_meal", minutes: 40, portion: "large" }, { at: "20:00", activity: "study", minutes: 55 },
    { at: "20:55", activity: "drink", minutes: 3, portion: "medium" }, { at: "21:00", activity: "study", minutes: 60 }, { at: "22:00", activity: "screen_leisure", minutes: 80 }, { at: "23:20", activity: "toilet", minutes: 5 }, { at: "23:30", activity: "sleep", minutes: 480 },
  ],
  // A lazy day at home.
  lazy: [
    { at: "09:00", activity: "sleep", minutes: 60 }, { at: "10:00", activity: "eat_meal", minutes: 25, portion: "medium" }, { at: "10:30", activity: "screen_leisure", minutes: 120 },
    { at: "12:30", activity: "drink", minutes: 3, portion: "medium" }, { at: "12:40", activity: "toilet", minutes: 5 }, { at: "12:50", activity: "screen_leisure", minutes: 40 },
    { at: "13:30", activity: "eat_meal", minutes: 30, portion: "medium" }, { at: "14:00", activity: "nap", minutes: 60 }, { at: "15:00", activity: "screen_leisure", minutes: 120 },
    { at: "17:00", activity: "drink", minutes: 3, portion: "medium" }, { at: "17:10", activity: "toilet", minutes: 5 }, { at: "17:20", activity: "screen_leisure", minutes: 130 },
    { at: "19:30", activity: "eat_meal", minutes: 30, portion: "large" }, { at: "20:00", activity: "screen_leisure", minutes: 150 }, { at: "22:30", activity: "drink", minutes: 3, portion: "small" }, { at: "22:40", activity: "toilet", minutes: 5 },
    { at: "22:50", activity: "screen_leisure", minutes: 40 }, { at: "23:30", activity: "sleep", minutes: 540 },
  ],
  // A whole day without eating or drinking.
  fasting: [
    { at: "08:00", activity: "idle", minutes: 60 }, { at: "09:00", activity: "walk", minutes: 60 }, { at: "10:00", activity: "desk_work", minutes: 240 },
    { at: "14:00", activity: "idle", minutes: 180 }, { at: "17:00", activity: "walk", minutes: 60 }, { at: "18:00", activity: "screen_leisure", minutes: 230 },
    { at: "21:50", activity: "toilet", minutes: 5 }, { at: "22:00", activity: "sleep", minutes: 480 },
  ],
  // A night shift worker sleeping by day.
  nightshift: [
    { at: "07:30", activity: "transit", minutes: 30 }, { at: "08:00", activity: "eat_meal", minutes: 25, portion: "medium" }, { at: "08:25", activity: "toilet", minutes: 5 }, { at: "08:30", activity: "sleep", minutes: 480 },
    { at: "16:30", activity: "toilet", minutes: 5 }, { at: "16:40", activity: "idle", minutes: 20 }, { at: "17:00", activity: "eat_meal", minutes: 30, portion: "medium" }, { at: "18:00", activity: "chores", minutes: 90 },
    { at: "19:30", activity: "drink", minutes: 3, portion: "medium" }, { at: "20:00", activity: "transit", minutes: 30 }, { at: "20:30", activity: "desk_work", minutes: 180 }, { at: "23:30", activity: "drink", minutes: 3, portion: "medium" },
    { at: "23:35", activity: "toilet", minutes: 5 }, { at: "23:40", activity: "desk_work", minutes: 50 }, { at: "00:30", activity: "eat_snack", minutes: 15, portion: "medium" },
    { at: "00:45", activity: "desk_work", minutes: 195 }, { at: "04:00", activity: "toilet", minutes: 5 }, { at: "04:05", activity: "drink", minutes: 3, portion: "medium" }, { at: "04:10", activity: "desk_work", minutes: 200 }, { at: "07:30", activity: "transit", minutes: 30 },
  ],
};

// Starting values for days that do not start just after waking up.
const START = { nightshift: { sleepiness: 70, hunger: 40, thirst: 40 } };

const minutesOfDay = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

// Plays a day. Returns { rows, finalState, endMs } where each row describes one step after it ran.
// `startMs` is the day's midnight (UTC wall clock); steps whose time is earlier than the previous end roll over to the next day.
function playDay(steps, { seed = 1, levels = {}, hero = {}, variance = false, startState = null, startValues = {}, midnightMs = Date.UTC(1995, 2, 14) } = {}) {
  const first = minutesOfDay(steps[0].at);
  let clock = midnightMs + first * 60000;
  const rng = Rng.create(seed);
  let state = startState;
  if (!state) {
    // A neutral hero (so that days can be compared) who has just got up, with the given appetite levels.
    const normal = { craving: "normal", desire: "normal", contactNeed: "normal", solitudeNeed: "normal", viceUrge: "none" };
    state = Body.sanitize({
      values: { hunger: 30, thirst: 30, bladder: 30, sleepiness: 5, discomfort: 0, boredom: 5, stress: 5, craving: 0, desire: 5, contactNeed: 8, solitudeNeed: 4, viceUrge: 0, willpower: 90, mood: 0, ...startValues },
      hero: { metabolism: 1, bladder: 1, sensitivity: 1, reactivity: 1, selfControl: 1, chronotypeShiftHours: 0, guiltProne: false, adult: true, appetites: { ...normal, ...levels }, ...hero },
    });
    Body.updateBands(state, clock);
  }
  const rows = [];
  let previousEnd = clock;
  let day = 0;
  for (const step of steps) {
    let target = midnightMs + day * 86400000 + minutesOfDay(step.at) * 60000;
    // A step earlier than the end of the previous one by more than 12 hours is the next day (the diary crossed midnight);
    // a smaller overlap is a mistake in the schedule.
    while (previousEnd - target > 12 * 3600000) { day++; target += 86400000; }
    if (target < previousEnd - 60000) throw new Error(`overlapping steps: ${step.at} ${step.activity} starts before ${hhmm(previousEnd)}`);
    if (target > previousEnd) {
      const gap = Math.round((target - previousEnd) / 60000);
      const idle = Body.integrate(state, [{ activity: "idle", minutes: gap }], previousEnd, rng, { variance, interrupt: false });
      state = idle.state;
      previousEnd = idle.clockMs;
    }
    const out = Body.integrate(state, [{ activity: step.activity, minutes: step.minutes, portion: step.portion, with: step.with }], previousEnd, rng, { variance });
    rows.push({ step, startMs: previousEnd, endMs: out.clockMs, elapsed: out.elapsedMinutes, interrupted: out.interrupted, crossings: out.crossings, values: { ...out.state.values }, felt: { sleepiness: Body.felt(out.state, "sleepiness") } });
    state = out.state;
    previousEnd = out.clockMs;
  }
  return { rows, state, endMs: previousEnd };
}

const hhmm = (ms) => new Date(ms).toISOString().slice(11, 16);

function printDay(name, result, every) {
  console.log(`\n=== ${name} ===`);
  const cols = ["hunger", "thirst", "bladder", "sleepiness", "discomfort", "boredom", "stress", "craving", "contactNeed", "solitudeNeed", "willpower", "mood"];
  console.log("time  activity            min  " + cols.map((c) => c.slice(0, 5).padStart(5)).join(" ") + "  felt-sl");
  for (const r of result.rows) {
    const cut = r.interrupted ? ` CUT:${r.interrupted.reason}@${r.elapsed}` : "";
    console.log(`${hhmm(r.startMs)} ${r.step.activity.padEnd(19)} ${String(r.elapsed).padStart(3)}  ` + cols.map((c) => r.values[c].toFixed(0).padStart(5)).join(" ") + "  " + r.felt.sleepiness.toFixed(0).padStart(5) + cut);
    if (every) for (const c of r.crossings) console.log(`        ${hhmm(c.atMs)} ${c.id} band ${c.from}->${c.to}`);
  }
}

module.exports = { DAYS, START, playDay, hhmm, minutesOfDay };

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (name, fallback) => { const i = args.indexOf(name); return i === -1 ? fallback : args[i + 1]; };
  const name = args.find((a) => DAYS[a]) || "office";
  const levels = {};
  for (const pair of String(opt("--levels", "")).split(",").filter(Boolean)) { const [k, v] = pair.split("="); levels[k] = v; }
  const result = playDay(DAYS[name], { seed: Number(opt("--seed", 1)), levels, variance: args.includes("--variance"), startValues: START[name] || {} });
  printDay(name, result, args.includes("--every"));
}
