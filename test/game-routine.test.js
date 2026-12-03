// R2: the routine inside the game: first footer (declared job title and workplace), prompt, alarm, undo, export / import, old saves.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
// Tuesday 14 March 1995.
const init = (extra = {}) => narrationReply("I wake up.", { startDateTime: "1995-03-14T06:30", durationMinutes: 3, update: [], adult: true, place: { kind: "home", name: "the bedroom" }, climate: "oceanic", means: "modest", job: "office", currency: "£", ...extra });
const turn = (text, footer) => narrationReply(text, { update: [], durationMinutes: 5, ...footer });
function setup(routes, seed = 4) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const env = loadApp({ ai });
  env.Game.setSeed(seed);
  return { ai, ...env };
}

test("the first turn creates the routine from the job; the cadence of the pay is the one of the money; the prompt carries it", async () => {
  const env = setup({ NARRATION: [init(), turn("I look around.", {})] });
  await env.Game.begin("A quiet town.");
  const r = env.game.routine;
  assert.ok(r && r.job && r.job.id === "office");
  assert.equal(r.job.pay.every, env.game.money.every);
  assert.equal(r.job.pay.day, env.game.money.payDay);
  assert.match(env.ai.callsFor("NARRATION")[0].instruction, /"jobTitle"/);
  await env.Game.submit("I look around.");
  const prompt = env.ai.callsFor("NARRATION")[1].instruction;
  assert.match(prompt, /# Routine of the hero/);
  assert.match(prompt, /Right now \(by the routine\)/);
  assert.match(prompt, /never a refusal/);
});

test("the job title and the workplace of the setup are kept; without them the app draws them", async () => {
  const a = setup({ NARRATION: [init({ jobTitle: "claims handler", workplace: "Hartley Insurance" })] });
  await a.Game.begin("A claims handler at Hartley Insurance.");
  assert.equal(a.game.routine.job.title, "claims handler");
  assert.equal(a.game.routine.job.workplace, "Hartley Insurance");
  assert.match(a.Routine.jobLine(a.game.routine), /claims handler at Hartley Insurance/);
  const b = setup({ NARRATION: [init()] });
  await b.Game.begin("A quiet town.");
  assert.ok(b.game.routine.job.title);
});

test("a hero without a job has no work hours; the routine says what the days are made of", async () => {
  const env = setup({ NARRATION: [init({ job: "none" })] });
  await env.Game.begin("A quiet town.");
  assert.equal(env.game.routine.job, null);
  assert.match(env.Routine.jobLine(env.game.routine), /No regular job/);
});

test("the alarm cuts a sleep on a working morning; a hero without a job sleeps on", async () => {
  const sleepFooter = { durationMinutes: 600, segments: [{ activity: "sleep", minutes: 600 }] };
  const run = async (job) => {
    // Tuesday 22:30: the next working morning is Wednesday.
    const env = setup({ NARRATION: [init({ startDateTime: "1995-03-14T22:30", job }), turn("I sleep.", sleepFooter)] });
    await env.Game.begin("A quiet town.");
    env.Body.set(env.game.body, "sleepiness", 90);
    await env.Game.submit("I go to bed and sleep.");
    return env;
  };
  const worker = await run("office");
  const wake = worker.Routine.toMin(worker.game.routine.sleep.wake);
  assert.equal(worker.game.clockMs, Date.UTC(1995, 2, 15, 0, 0) + wake * 60000);
  assert.equal(worker.Game.lastTurn().interrupted.reason, "alarm");
  const idle = await run("none");
  assert.ok(idle.game.clockMs > worker.game.clockMs || idle.Game.lastTurn().interrupted, "no alarm without a job");
  assert.ok(!idle.Game.lastTurn().interrupted || idle.Game.lastTurn().interrupted.reason !== "alarm");
});

test("undo restores the routine; export keeps it; an old export (version 5) gets one drawn", async () => {
  const env = setup({ NARRATION: [init(), turn("I look around.", {})] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I look around.");
  const before = plain(env.game.routine);
  const data = JSON.parse(env.Game.exportJson());
  assert.equal(data.version, 6);
  assert.deepEqual(plain(data.routine), before);
  assert.ok(data.turns[1].before.routine);
  const other = setup({ NARRATION: [] });
  other.Game.importJson(JSON.stringify(data));
  assert.deepEqual(plain(other.game.routine), before);
  const old = JSON.parse(JSON.stringify(data));
  old.version = 5; delete old.routine;
  for (const t of old.turns) delete t.before.routine;
  other.Game.importJson(JSON.stringify(old));
  assert.ok(other.game.routine && other.game.routine.job);
  const bad = JSON.parse(JSON.stringify(data));
  bad.routine = { job: "x", sleep: 5 };
  other.Game.importJson(JSON.stringify(bad));
  assert.ok(other.game.routine && other.game.routine.sleep); // an unusable routine is drawn again, never an error
  env.Game.deleteLast();
  assert.deepEqual(plain(env.game.routine), before); // the routine does not change by itself (nothing to prune)
});

// ---- R3 ----

const HOME = { kind: "home", name: "the flat" };
const OFFICE = { kind: "work", name: "the office" };
async function started(extra = {}, routes = []) {
  const env = setup({ NARRATION: [init({ startDateTime: "1995-03-14T08:00", ...extra }), ...routes] });
  await env.Game.begin("A quiet town.");
  env.game.routine.job.hours = [{ days: [1, 2, 3, 4, 5], from: "09:00", to: "17:30" }];
  env.game.routine.job.commute = 30;
  env.game.routine.job.workplace = "the office";
  env.game.routine.recurring = [];
  return env;
}
const dayAt = (h) => ({ durationMinutes: h * 60, segments: [{ activity: "idle", minutes: h * 60 }] });

test("R3: a workday spent at home is missed: the AI is told, the body worries, the strike counts; the next turn forgets it", async () => {
  const env = await started({}, [turn("I stay in bed all day.", { ...dayAt(10), place: HOME }), turn("I get up.", { place: HOME })]);
  await env.Game.submit("I stay in bed all day.");
  assert.equal(env.game.turns[1].routine.missed.length, 1);
  assert.equal(env.game.routine.strikes.length, 1);
  assert.ok(env.game.routineInfo && /work at the office/.test(env.game.routineInfo.missed[0]));
  assert.ok(env.game.body.offsets.some((o) => o.type === "worry"), "a worry event reached the body");
  await env.Game.submit("I get up.");
  const prompt = env.ai.callsFor("NARRATION")[2].instruction;
  assert.match(prompt, /did not show up for: work at the office/);
  assert.equal(env.game.routineInfo, null); // told once
});

test("R3: the same day at the office is not missed", async () => {
  const env = await started({}, [turn("I go to work.", { ...dayAt(10), place: OFFICE })]);
  await env.Game.submit("I go to work.");
  assert.equal(env.game.turns[1].routine.missed.length, 0);
  assert.equal(env.game.turns[1].routine.kept, 1);
  assert.equal(env.game.routineInfo, null);
});

test("R3: pay is docked for a missed shift of a weekly-paid job, not of a monthly one", async () => {
  const weekly = await started({ job: "retail" }, [turn("I stay home.", { ...dayAt(10), place: HOME })]);
  assert.equal(weekly.game.money.every, "week");
  const b0 = weekly.game.money.balance;
  await weekly.Game.submit("I stay home.");
  assert.ok(weekly.game.turns[1].routine.docked > 0);
  assert.ok(weekly.game.money.balance < b0);
  assert.ok(weekly.game.money.ledger.some((e) => e.k === "docked"));
  const monthly = await started({ job: "office" }, [turn("I stay home.", { ...dayAt(10), place: HOME })]);
  await monthly.Game.submit("I stay home.");
  assert.equal(monthly.game.turns[1].routine.docked, 0);
});

test("R3: appointments, leave, a new job: the footer changes the agenda, the money and the profile follow; refusals come back as facts", async () => {
  const env = await started({}, [
    turn("Sam and I agree to meet.", { routine: [{ type: "appointment", label: "coffee with Sam", start: "1995-03-17T19:00", place: "the Corner Cafe", with: "Sam" }, { type: "appointment", label: "too late", start: "1990-01-01T10:00" }] }),
    turn("I fall ill.", { routine: [{ type: "sick", days: 2 }] }),
    turn("I take a new job.", { routine: [{ type: "new_job", job: "manual", title: "fitter", workplace: "the works" }] }),
    turn("I look around.", {}),
  ]);
  await env.Game.submit("I meet Sam.");
  assert.equal(env.game.routine.appointments.length, 1);
  assert.match(env.game.routineInfo.notes[0], /too late/);
  await env.Game.submit("I fall ill.");
  assert.equal(env.Routine.at(env.game.routine, env.game.clockMs).state, "off");
  const income0 = env.game.money.income;
  await env.Game.submit("I take a new job.");
  assert.equal(env.game.profile.job, "manual");
  assert.equal(env.game.routine.job.title, "fitter");
  assert.equal(env.game.money.every, "week");
  assert.equal(env.game.routine.job.pay.every, "week");
  assert.notEqual(env.game.money.income, income0);
  await env.Game.submit("I look around.");
  assert.match(env.ai.callsFor("NARRATION")[4].instruction, /Appointment: coffee with Sam with Sam at the Corner Cafe/);
});

test("R3: sick leave declared on the day excuses the duty; undo gives the agenda and the money back", async () => {
  const env = await started({}, [turn("I call in sick and stay in bed.", { ...dayAt(10), place: HOME, routine: [{ type: "sick", days: 1 }] })]);
  const before = plain(env.game.routine);
  const moneyBefore = plain(env.game.money);
  await env.Game.submit("I call in sick.");
  assert.equal(env.game.turns[1].routine.missed.length, 0);
  assert.equal(env.game.routine.leave.length, 1);
  env.Game.deleteLast();
  assert.deepEqual(plain(env.game.routine), before);
  assert.deepEqual(plain(env.game.money), moneyBefore);
  assert.equal(env.game.routineInfo, null);
});

test("R3: the agenda survives an export and an import, turn records included", async () => {
  const env = await started({}, [turn("I stay home.", { ...dayAt(10), place: HOME, routine: [{ type: "appointment", label: "dentist", start: "1995-03-20T15:00", place: "the surgery", kind: "medical" }] })]);
  await env.Game.submit("I stay home.");
  const data = JSON.parse(env.Game.exportJson());
  assert.ok(data.routineInfo);
  assert.equal(data.turns[1].routine.missed.length, 1);
  const other = setup({ NARRATION: [] });
  other.Game.importJson(JSON.stringify(data));
  assert.deepEqual(plain(other.game.routine), plain(env.game.routine));
  assert.deepEqual(plain(other.game.routineInfo), plain(env.game.routineInfo));
  assert.equal(other.game.turns[1].routine.missed.length, 1);
});
