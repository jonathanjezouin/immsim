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
