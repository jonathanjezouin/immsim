// R1: the routine module: generation by job, the week as blocks, "what is the hero expected to be doing now", appointments, leave,
// sleep window, prompt block, tolerant reading of a saved routine.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Rng, Routine, ROUTINE_JOBS } = app;
const JOBS = ["office", "manual", "retail", "student", "none"];
const MEANS = ["tight", "modest", "comfortable", "wealthy"];
const at = (y, mo, d, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi);
// Monday 17 March 1997, Saturday 22 March 1997.
const MON = (h, m = 0) => at(1997, 3, 17, h, m);
const SAT = (h, m = 0) => at(1997, 3, 22, h, m);
const gen = (seed, over = {}) => Routine.generate(Rng.create(seed), { job: "office", means: "modest", year: 1997, age: 30, pay: { every: "month", day: 27 }, ...over });
const minutes = (t) => Routine.toMin(t);

test("generation is deterministic by seed and differs across seeds", () => {
  assert.deepEqual(plain(gen(5)), plain(gen(5)));
  const set = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(gen(i + 1))));
  assert.ok(set.size > 10);
});

test("every job x means x era x age gives a plausible week", () => {
  for (const job of JOBS) for (const means of MEANS) for (const year of [1962, 1985, 2005, 2024]) for (let seed = 1; seed <= 25; seed++) {
    const r = Routine.generate(Rng.create(seed), { job, means, year, age: 16 + (seed % 50), wakeHour: 6 + (seed % 4) });
    const label = `${job} ${means} ${year} seed ${seed}`;
    if (job === "none") assert.equal(r.job, null, label);
    else {
      assert.ok(r.job && r.job.title && r.job.workplace, label);
      let total = 0;
      for (const h of r.job.hours) { assert.ok(minutes(h.from) < minutes(h.to), label); total += (minutes(h.to) - minutes(h.from)) * h.days.length; }
      assert.ok(total / 60 >= 15 && total / 60 <= 50, `${label}: ${total / 60} h a week`);
      assert.ok(r.job.commute >= 5 && r.job.commute <= 60, label);
    }
    // The wake-up leaves time to get ready before the first duty; sleep lasts about a night.
    const wake = minutes(r.sleep.wake);
    const bed = minutes(r.sleep.bed);
    assert.ok(wake >= ROUTINE_SLEEP_MIN && wake <= 600, `${label}: wake ${r.sleep.wake}`);
    const night = (wake - bed + 1440) % 1440;
    assert.ok(night >= 420 && night <= 540, `${label}: night ${night}`);
    if (r.job) {
      const first = Math.min(...r.job.hours.map((h) => minutes(h.from)));
      assert.ok(wake + 30 <= first - r.job.commute || wake === 330, `${label}: wake ${r.sleep.wake}, first ${first}, commute ${r.job.commute}`);
    }
    assert.deepEqual(plain(Routine.sanitize(plain(r))), plain(r), label); // a generated routine survives sanitize unchanged
  }
});
const ROUTINE_SLEEP_MIN = 330;

test("the declared title and workplace replace the drawn ones; junk is ignored", () => {
  const r = gen(3, { title: "baker", workplace: "Marlow's bakery" });
  assert.equal(r.job.title, "baker");
  assert.equal(r.job.workplace, "Marlow's bakery");
  const junk = gen(3, { title: "a\nb", workplace: '{"x"}' });
  assert.ok(junk.job.title && !/\n/.test(junk.job.title));
  assert.ok(!/[{"]/.test(junk.job.workplace));
});

test("the pay cadence is copied from the money state", () => {
  assert.deepEqual(plain(gen(1, { pay: { every: "week", day: 5 } }).job.pay), { every: "week", day: 5 });
  assert.deepEqual(plain(gen(1, { pay: { every: "month", day: 27 } }).job.pay), { every: "month", day: 27 });
});

test("at(): a Monday for an office worker, hour by hour", () => {
  const r = gen(2);
  r.job.hours = [{ days: [1, 2, 3, 4, 5], from: "09:00", to: "17:30" }];
  r.job.commute = 30;
  r.job.workplace = "the office";
  r.sleep = { bed: "23:00", wake: "07:00" };
  assert.equal(Routine.at(r, MON(3)).state, "sleep");
  assert.equal(Routine.at(r, MON(7, 30)).state, "free");
  assert.equal(Routine.at(r, MON(8, 40)).state, "commute");
  assert.equal(Routine.at(r, MON(9)).state, "work");
  assert.equal(Routine.at(r, MON(9)).place, "the office");
  assert.equal(Routine.at(r, MON(9)).register, "work_office");
  assert.equal(Routine.at(r, MON(17, 45)).state, "commute");
  assert.equal(Routine.at(r, MON(19)).state, "free");
  assert.equal(Routine.at(r, MON(23, 30)).state, "sleep");
  const n = Routine.at(r, MON(7, 30)).next;
  assert.equal(n.kind, "work");
  assert.equal(n.inMin, 90);
  assert.equal(n.leaveInMin, 60);
});

test("at(): the weekend is a day off, then Monday is the next duty", () => {
  const r = gen(2);
  r.job.hours = [{ days: [1, 2, 3, 4, 5], from: "09:00", to: "17:30" }];
  r.recurring = [];
  const sat = Routine.at(r, SAT(11));
  assert.equal(sat.state, "off");
  assert.match(sat.label, /day off/);
  assert.equal(sat.next.kind, "work");
  assert.equal(Routine.at(r, SAT(11)).next.inMin, 2 * 1440 - 11 * 60 + 9 * 60);
});

test("a student has classes, not work", () => {
  const r = gen(4, { job: "student" });
  const blocks = Routine.week(r, MON(0)).flatMap((d) => d.blocks).filter((b) => b.kind === "work");
  assert.ok(blocks.length >= 3);
  assert.ok(blocks.every((b) => /classes/.test(b.label)));
});

test("a retail rota has different hours on different days", () => {
  let found = false;
  for (let seed = 1; seed <= 20; seed++) {
    const r = gen(seed, { job: "retail" });
    if (r.job.hours.length > 1) found = true;
  }
  assert.ok(found);
});

test("an appointment shows in the week, in at() and in the prompt, and a friendly one is a block like any other", () => {
  let r = gen(2);
  r.job.hours = [{ days: [1, 2, 3, 4, 5], from: "09:00", to: "17:30" }];
  r.recurring = [];
  const res = Routine.addAppointment(r, { label: "coffee with Sam", kind: "friend", place: "the Corner Cafe", startMs: at(1997, 3, 21, 19), durationMin: 90, withName: "Sam" });
  assert.equal(res.ok, true);
  r = res.state;
  assert.equal(Routine.at(r, at(1997, 3, 21, 19, 30)).state, "appointment");
  const fri = Routine.week(r, MON(8)).find((d) => d.weekday === "Fri");
  assert.ok(fri.blocks.some((b) => b.kind === "appointment" && /Sam/.test(b.label)));
  const text = Routine.toPrompt(r, MON(8)).join("\n");
  assert.match(text, /Appointment: coffee with Sam with Sam at the Corner Cafe, Friday 19:00/);
  assert.equal(Routine.addAppointment(r, { label: "", startMs: 5 }).ok, false);
  assert.equal(Routine.addAppointment(r, { label: "x", startMs: NaN }).ok, false);
  assert.equal(Routine.prune(r, at(1997, 4, 30)).appointments.length, 0);
});

test("leave: no work blocks, the day is marked off with the reason", () => {
  const r = gen(2);
  r.job.hours = [{ days: [1, 2, 3, 4, 5], from: "09:00", to: "17:30" }];
  r.recurring = [];
  r.leave = [{ fromMs: MON(0), toMs: MON(0) + 3 * 86400000, reason: "holiday" }];
  const s = Routine.at(r, MON(10));
  assert.equal(s.state, "off");
  assert.match(s.label, /holiday/);
  assert.equal(Routine.at(r, at(1997, 3, 21, 10)).state, "work");
});

test("week(): seven days from today, pay day marked as the money module books it", () => {
  const r = gen(2, { pay: { every: "month", day: 27 } });
  const days = Routine.week(r, at(1997, 3, 24, 8));
  assert.equal(days.length, 7);
  assert.equal(days[0].today, true);
  assert.equal(days.filter((d) => d.pay).map((d) => d.weekday).join(), "Thu"); // 27 March 1997 is a Thursday
  const w = gen(2, { pay: { every: "week", day: 5 } });
  assert.equal(Routine.week(w, MON(8)).filter((d) => d.pay).length, 1);
});

test("prompt block: job line, sleep, where the hero is by the routine, rule that the player may ignore it, no engine numbers", () => {
  const r = gen(2);
  const text = Routine.toPrompt(r, MON(8)).join("\n");
  assert.match(text, /# Routine of the hero/);
  assert.match(text, / at the office: /);
  assert.match(text, /Sleeps about \d\d:\d\d to \d\d:\d\d/);
  assert.match(text, /Right now \(by the routine\)/);
  assert.match(text, /never a refusal/);
  assert.doesNotMatch(text, /undefined|NaN|\[object/);
});

test("dayText: runs and lists", () => {
  assert.equal(Routine.dayText([1, 2, 3, 4, 5]), "Mon–Fri");
  assert.equal(Routine.dayText([1, 2, 4]), "Mon, Tue, Thu");
  assert.equal(Routine.dayText([6, 0]), "Sat, Sun");
});

test("sanitize: junk gives null or safe defaults, never throws", () => {
  assert.equal(Routine.sanitize(null), null);
  assert.equal(Routine.sanitize("x"), null);
  const s = Routine.sanitize({ job: { id: "nope", hours: "x" }, recurring: [{ days: [9] }, null, 5], appointments: [{}, { label: "x", startMs: 1e30 }], leave: [{ fromMs: 5, toMs: 1 }], sleep: { bed: "25:00" } });
  assert.equal(s.job, null);
  assert.equal(s.recurring.length, 0);
  assert.equal(s.appointments.length, 0);
  assert.equal(s.leave.length, 0);
  assert.deepEqual(plain(s.sleep), { bed: "23:00", wake: "07:00" });
  const fuzz = Rng.create(99);
  for (let i = 0; i < 300; i++) {
    const raw = { job: fuzz.chance(0.5) ? { id: "office", title: fuzz.pick(["a", 5, null, {}]), workplace: "w", hours: [{ days: fuzz.pick([[1], [], "x", [7]]), from: fuzz.pick(["09:00", "x", 5]), to: "17:00" }] } : fuzz.pick([null, 3, []]), appointments: fuzz.pick([null, [{}], [{ label: "a", startMs: fuzz.pick([1, NaN, "x"]) }]]) };
    const r = Routine.sanitize(raw);
    assert.ok(r === null || typeof r === "object");
    if (r) { Routine.at(r, MON(10)); Routine.week(r, MON(10)); Routine.toPrompt(r, MON(10)); }
  }
});

// ---- R3: footer actions, missed duties ----

const CTX = () => ({ rng: Rng.create(7), means: "modest", year: 1997, age: 30, wakeHour: 7, pay: { every: "month", day: 27 } });
const office = (over = {}) => { const r = gen(2, over); r.job.hours = [{ days: [1, 2, 3, 4, 5], from: "09:00", to: "17:30" }]; r.job.commute = 30; r.job.workplace = "the office"; r.recurring = []; return r; };

test("parseActions: closed vocabulary, at most three, junk ignored, never throws", () => {
  const p = (raw) => plain(Routine.parseActions(raw));
  const ok = p([{ type: "appointment", label: "coffee with Sam", start: "1997-03-21T19:00", place: "the Corner Cafe", with: "Sam" }, { type: "sick", days: 2 }, { type: "quit" }, { type: "holiday", days: 5 }]);
  assert.equal(ok.actions.length, 3);
  assert.equal(ok.ignored.length, 1);
  assert.equal(p([{ type: "appointment", label: "x", start: "tomorrow" }]).ignored.length, 1);
  assert.equal(p([{ type: "holiday" }]).ignored.length, 1);
  assert.equal(p([{ type: "new_job", job: "astronaut" }]).ignored.length, 1);
  assert.equal(p({ type: "sick" }).actions[0].days, 1);
  assert.equal(p([{ type: "sick", days: 400 }]).actions[0].days, 14);
  for (const bad of [null, undefined, 5, "x", [null, 3, "x", {}, { type: 5 }]]) assert.doesNotThrow(() => Routine.parseActions(bad));
});

test("applyActions: appointments (future only), cancel, leave, new job, quit", () => {
  const now = MON(10);
  let r = office();
  const run = (actions) => { const res = Routine.applyActions(r, actions, now, CTX()); r = res.state; return res; };
  assert.equal(run(Routine.parseActions([{ type: "appointment", label: "dentist", start: "1997-03-19T15:00", place: "the dental surgery", kind: "medical" }]).actions).results[0].ok, true);
  assert.equal(r.appointments.length, 1);
  assert.equal(run(Routine.parseActions([{ type: "appointment", label: "old", start: "1997-03-10T15:00" }]).actions).results[0].ok, false);
  assert.equal(r.appointments.length, 1);
  assert.equal(run([{ type: "cancel", label: "Dentist" }]).results[0].ok, true);
  assert.equal(r.appointments.length, 0);
  assert.equal(run([{ type: "cancel", label: "nothing" }]).results[0].ok, false);
  run([{ type: "sick", days: 2 }]);
  assert.equal(Routine.at(r, MON(10)).state, "off");
  assert.match(Routine.at(r, MON(10)).label, /sick/);
  assert.equal(Routine.at(r, at(1997, 3, 19, 10)).state, "work");
  const j = run([{ type: "new_job", job: "retail", title: "baker", workplace: "Marlow's" }]);
  assert.equal(j.jobChange.job, "retail");
  assert.equal(r.job.title, "baker");
  assert.equal(r.job.workplace, "Marlow's");
  const q = run([{ type: "quit" }]);
  assert.equal(q.jobChange.job, "none");
  assert.equal(r.job, null);
  assert.equal(run([{ type: "quit" }]).results[0].ok, false); // already without a job
});

test("settle: a workday spent at home is missed; at the office it is kept; late arrival counts", () => {
  const r = office();
  const home = { kind: "home", name: "the flat" };
  const work = { kind: "work", name: "the office" };
  const missed = Routine.settle(r, MON(8), MON(18), [home, home]);
  assert.equal(missed.missed.length, 1);
  assert.equal(missed.missed[0].kind, "work");
  assert.equal(missed.missed[0].hours, 8.5);
  assert.equal(missed.state.strikes.length, 1);
  assert.equal(Routine.settle(r, MON(8), MON(18), [home, work]).missed.length, 0);
  assert.equal(Routine.settle(r, MON(8), MON(18), [home, work]).kept, 1);
  // Attendance carries over turns: at the office in the morning, at home in the evening: not missed.
  const am = Routine.settle(r, MON(8), MON(13), [home, work]);
  assert.equal(am.missed.length, 0);
  const pm = Routine.settle(am.state, MON(13), MON(19), [work, home]);
  assert.equal(pm.missed.length, 0);
  assert.equal(pm.kept, 1);
  // Not judged before the duty ends, and not twice.
  assert.equal(Routine.settle(r, MON(8), MON(12), [home, home]).missed.length, 0);
  assert.equal(Routine.settle(missed.state, MON(18), MON(20), [home, home]).missed.length, 0);
});

test("settle: a placed appointment is judged by the place; an unplaced one is not; leave excuses", () => {
  let r = office();
  r = Routine.addAppointment(r, { label: "coffee with Sam", kind: "friend", place: "the Corner Cafe", startMs: MON(19), durationMin: 60 }).state;
  r = Routine.addAppointment(r, { label: "call mum", kind: "family", startMs: MON(20), durationMin: 30 }).state;
  const home = { kind: "home", name: "the flat" };
  const cafe = { kind: "venue", name: "the corner cafe" };
  const bad = Routine.settle(r, MON(17), MON(22), [home, home]);
  assert.deepEqual(plain(bad.missed.map((m) => m.kind)).sort(), ["appointment", "work"]);
  assert.ok(bad.missed.some((m) => m.kind === "appointment" && /Sam/.test(m.label)));
  assert.ok(!bad.missed.some((m) => /mum/.test(m.label)));
  const good = Routine.settle(r, MON(17), MON(22), [home, cafe]);
  assert.ok(!good.missed.some((m) => /Sam/.test(m.label)));
  r.leave = [{ fromMs: MON(0), toMs: MON(0) + 86400000, reason: "sick" }];
  assert.equal(Routine.settle(r, MON(8), MON(18), [home, home]).missed.filter((m) => m.kind === "work").length, 0);
});

test("settle: a long turn over several days reports every missed shift once; the old ones are forgotten", () => {
  const r = office();
  const home = { kind: "home", name: "the flat" };
  const week = Routine.settle(r, MON(8), MON(8) + 6 * 86400000, [home, home]);
  assert.equal(week.missed.filter((m) => m.kind === "work").length, 5);
  assert.equal(week.state.strikes.length, 5);
  const much = Routine.settle(week.state, MON(8) + 6 * 86400000, MON(8) + 60 * 86400000, [home, home]);
  assert.ok(much.missed.length <= 15 * 1); // at most the last 15 days are looked at
  assert.ok(much.state.strikes.length <= 30);
});

test("prompt: what was missed and the employer's patience; the footer field is described", () => {
  const r = office();
  r.strikes = [MON(0) - 86400000, MON(0) - 2 * 86400000, MON(0) - 3 * 86400000];
  const text = Routine.toPrompt(r, MON(10), { missed: ["work at the office (Mon 09:00)"], notes: ["The agenda could not be changed: x."] }).join("\n");
  assert.match(text, /missed work 3 times/);
  assert.match(text, /warning, or worse/);
  assert.match(text, /did not show up for: work at the office/);
  assert.match(text, /The agenda could not be changed/);
  assert.match(Routine.jsonFields, /"routine"/);
  assert.ok(Routine.formatLines.join(" ").includes("new_job"));
});

test("sanitize keeps seen and strikes, and drops junk", () => {
  const r = office();
  r.seen = { "9999:540": 1, "appt:a1": 1, "bad key": 1 };
  r.strikes = [5, "x", NaN, 7];
  const s = Routine.sanitize(plain(r));
  assert.deepEqual(Object.keys(s.seen).sort(), ["9999:540", "appt:a1"]);
  assert.equal(s.strikes.join(), "5,7");
});

test("sick and holiday accept a start date: off sick from tomorrow covers tomorrow, not today", () => {
  const r = office();
  const a = Routine.parseActions([{ type: "sick", days: 2, from: "1997-03-18" }]).actions;
  assert.equal(a[0].fromMs, at(1997, 3, 18));
  const s = Routine.applyActions(r, a, MON(18), CTX()).state;
  assert.equal(Routine.at(s, MON(10)).state, "work");
  assert.equal(Routine.at(s, at(1997, 3, 18, 10)).state, "off");
  assert.equal(Routine.at(s, at(1997, 3, 19, 10)).state, "off");
  assert.equal(Routine.at(s, at(1997, 3, 20, 10)).state, "work");
});
