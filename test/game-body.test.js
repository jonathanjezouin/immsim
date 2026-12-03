// M6: the body / mood state inside the game: turns, undo, edit, regenerate, persistence, journal.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const at = (h, m = 0) => Date.UTC(1995, 2, 14, h, m);
const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
const seg = (activity, minutes, extra = {}) => ({ activity, minutes, ...extra });

const initReply = (extra = {}) => narrationReply("I wake up in a quiet room.", { startDateTime: "1995-03-14T08:42", durationMinutes: 3, update: [], adult: true, ...extra });
const turnReply = (text, footer) => narrationReply(text, { update: [], ...footer });

function setup(routes = {}, seed = 7) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const app = loadApp({ ai });
  app.Game.setSeed(seed);
  return { ai, ...app };
}

// The whole observable state of a game, for comparisons.
const stateOf = (env) => plain({
  clockMs: env.game.clockMs, bible: env.game.bible, body: env.game.body, rng: env.game.rng && env.game.rng.getState(), bodyInfo: env.game.bodyInfo,
});

// ---- First turn ----

test("the first turn creates the body at the start time, with the seed and the random state in the game", async () => {
  const { Game, game, Body } = setup({ NARRATION: [initReply()] });
  await Game.begin("A quiet town.");
  assert.equal(game.seed, 7);
  assert.ok(game.rng);
  assert.ok(game.body);
  assert.equal(game.body.hero.adult, true);
  assert.equal(game.clockMs, at(8, 45));
  assert.deepEqual(plain(game.turns[0].report.segments.map((s) => [s.activity, s.minutes])), [["idle", 3]]);
  assert.equal(game.turns[0].durationMinutes, 3);
  assert.equal(game.turns[0].interrupted, null);
  assert.ok(game.turns[0].journal.integrate.after.values.hunger >= 0);
  assert.equal(game.turns[0].before.body, null); // nothing existed before the first turn
  assert.ok(game.turns[0].before.rng); // but the generator did
  assert.ok(Body.signifiers);
});

test("the opening prompt asks for segments, events and whether the hero is an adult, and has no body numbers", async () => {
  const { Game, ai } = setup({ NARRATION: [initReply()] });
  await Game.begin("A quiet town.");
  const p = ai.callsFor("NARRATION")[0].instruction;
  assert.match(p, /# Hero's body and mood/);
  assert.match(p, /created by the app after this opening scene/);
  assert.match(p, /"segments"/);
  assert.match(p, /"adult": <true or false>/);
  assert.match(p, /- adult: true only if/);
});

test("the hero is an adult only if the AI says so: otherwise there is no desire, ever", async () => {
  for (const extra of [{ adult: false }, { adult: "yes" }, { adult: undefined }, { adult: 1 }]) {
    for (let seed = 1; seed <= 8; seed++) {
      const { Game, game } = setup({ NARRATION: [initReply(extra), turnReply("Days pass.", { durationMinutes: 3000, segments: [seg("idle", 3000)] })] }, seed);
      await Game.begin("A teenager in a quiet town.");
      assert.equal(game.body.hero.adult, false, JSON.stringify(extra));
      assert.equal(game.body.hero.appetites.desire, "none");
      await Game.submit("I wait.");
      assert.equal(game.body.values.desire, 0);
    }
  }
  const adult = setup({ NARRATION: [initReply({ adult: true })] }, 3);
  await adult.Game.begin("A quiet town.");
  assert.equal(adult.game.body.hero.adult, true);
});

// ---- Normal turns ----

test("a turn integrates its segments and events: trackers move, mood changes, the journal keeps everything", async () => {
  const env = setup({
    NARRATION: [initReply(), turnReply("I jog, then a dog scares me.", { durationMinutes: 30, segments: [seg("exercise_light", 25), seg("idle", 5)], events: [{ type: "scare", intensity: 3 }] })],
  });
  await env.Game.begin("A quiet town.");
  const before = plain(env.game.body.values);
  await env.Game.submit("I jog around the block.");
  const { game } = env;
  const turn = game.turns[1];
  assert.equal(game.clockMs, at(9, 15));
  assert.equal(turn.durationMinutes, 30);
  assert.ok(game.body.values.thirst > before.thirst + 4);
  assert.ok(game.body.values.mood < 0);
  assert.ok(game.body.masks.length > 0); // scare 3 masks fatigue and hunger
  assert.deepEqual(plain(turn.report.events.map((e) => e.type)), ["scare"]);
  assert.equal(turn.journal.events.applied.length, 1);
  assert.equal(turn.journal.integrate.segments.length, 2);
  assert.equal(turn.journal.integrate.startMs, at(8, 45));
  assert.deepEqual(plain(turn.report.warnings), []);
});

test("the body state reaches the next prompt as feelings and 'since last turn', never as numbers", async () => {
  const env = setup({
    NARRATION: [initReply(), turnReply("I walk for an hour.", { durationMinutes: 60, segments: [seg("walk", 60)] }), turnReply("I stop.", { durationMinutes: 1 })],
  });
  await env.Game.begin("A quiet town.");
  env.game.body.hero.metabolism = 1;
  env.Body.set(env.game.body, "hunger", 36); // band 1; one hour of walking takes it past 40
  await env.Game.submit("I walk.");
  assert.ok(env.game.bodyInfo.crossings.some((c) => c.id === "hunger" && c.up));
  await env.Game.submit("I stop.");
  const prompt = env.ai.callsFor("NARRATION")[2].instruction;
  assert.match(prompt, /Hero feels: [^\n]*hungry/);
  assert.match(prompt, /Since last turn: [^\n]*now hungry/);
  assert.doesNotMatch(prompt.split("# Hero's body and mood")[1].split("# Hero's action")[0], /\b4[0-9]\.[0-9]|\b36\b/);
});

test("a sleep cut short advances the clock by the real elapsed time and the next prompt says why", async () => {
  const env = setup({
    NARRATION: [initReply(), turnReply("I sleep through the night.", { durationMinutes: 480, segments: [seg("sleep", 480)] }), turnReply("I get up.", { durationMinutes: 2 })],
  });
  await env.Game.begin("A quiet town.");
  env.game.body.hero.bladder = 1;
  env.Body.set(env.game.body, "bladder", 79);
  env.Body.set(env.game.body, "sleepiness", 95);
  const start = env.game.clockMs;
  await env.Game.submit("I go to sleep.");
  const turn = env.game.turns[1];
  assert.equal(turn.interrupted.reason, "bladder");
  assert.ok(turn.durationMinutes > 0 && turn.durationMinutes < 60, "elapsed " + turn.durationMinutes);
  assert.equal(env.game.clockMs, start + turn.durationMinutes * 60000);
  assert.equal(turn.report.durationMinutes, 480); // what the AI said it was
  await env.Game.submit("I get up.");
  assert.match(env.ai.callsFor("NARRATION")[2].instruction, /sleep was cut short: a full bladder/);
});

test("without segments in the footer (legacy footer) the turn is integrated as idle time", async () => {
  const env = setup({ NARRATION: [initReply(), turnReply("I wait.", { durationMinutes: 90 })] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I wait.");
  assert.deepEqual(plain(env.game.turns[1].report.segments.map((s) => [s.activity, s.minutes])), [["idle", 90]]);
  assert.equal(env.game.clockMs, at(10, 15));
});

test("the fallback analysis call carries the body block and its segments are used", async () => {
  const env = setup({
    NARRATION: [initReply(), "I walk and walk.\n### STATE\n{broken"],
    ANALYSIS: [JSON.stringify({ durationMinutes: 40, update: [], segments: [seg("walk", 40)], events: [{ type: "pleasant_sensation", intensity: 1 }] })],
  });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I walk.");
  assert.match(env.ai.callsFor("ANALYSIS")[0].instruction, /# Hero's body and mood[\s\S]*"segments"/);
  assert.deepEqual(plain(env.game.turns[1].report.segments.map((s) => [s.activity, s.minutes])), [["walk", 40]]);
  assert.equal(env.game.turns[1].report.events.length, 1);
  assert.equal(env.game.clockMs, at(9, 25));
});

test("a bad footer and a bad analysis: one minute of idling, no event, and a warning", async () => {
  const env = setup({ NARRATION: [initReply(), "I wait.\n### STATE\nnope"], ANALYSIS: ["I cannot do that."] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I wait.");
  assert.equal(env.game.clockMs, at(8, 46));
  assert.deepEqual(plain(env.game.turns[1].report.segments.map((s) => [s.activity, s.minutes])), [["idle", 1]]);
  assert.equal(env.game.notice.type, "warning");
});

// ---- Undo ----

const twoTurns = (extra = []) => ({
  NARRATION: [
    initReply(),
    turnReply("I walk to the shop. It is far.", { durationMinutes: 40, segments: [seg("walk", 25), seg("shop", 15)], events: [{ type: "unpleasant_sensation", intensity: 2 }] }),
    ...extra,
  ],
});

test("a failed narration rolls the body and the random state back", async () => {
  const env = setup(twoTurns([new Error("down")]));
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I go shopping.");
  const before = stateOf(env);
  assert.equal(await env.Game.submit("I buy bread."), false);
  assert.deepEqual(stateOf(env), before);
});

test("deleting the last turn restores the exact state from before it", async () => {
  const env = setup(twoTurns());
  await env.Game.begin("A quiet town.");
  const afterInit = stateOf(env);
  await env.Game.submit("I go shopping.");
  assert.notDeepEqual(stateOf(env), afterInit);
  env.Game.deleteLast();
  assert.deepEqual(stateOf(env), afterInit);
});

test("regenerating gives exactly the state of a clean run (no effect applied twice, same random draws)", async () => {
  const again = turnReply("I walk to the shop. It is far.", { durationMinutes: 40, segments: [seg("walk", 25), seg("shop", 15)], events: [{ type: "unpleasant_sensation", intensity: 2 }] });
  const regenerated = setup(twoTurns([again]));
  await regenerated.Game.begin("A quiet town.");
  await regenerated.Game.submit("I go shopping.");
  await regenerated.Game.regenerateLast();
  const clean = setup(twoTurns());
  await clean.Game.begin("A quiet town.");
  await clean.Game.submit("I go shopping.");
  assert.deepEqual(stateOf(regenerated), stateOf(clean));
  assert.deepEqual(plain(regenerated.game.turns[1].journal), plain(clean.game.turns[1].journal));
});

test("regenerating with a different outcome replays from the same point", async () => {
  const other = turnReply("I stay home and sleep.", { durationMinutes: 120, segments: [seg("nap", 120)] });
  const env = setup(twoTurns([other]));
  await env.Game.begin("A quiet town.");
  const afterInit = plain(env.game.body);
  await env.Game.submit("I go shopping.");
  await env.Game.regenerateLast();
  assert.equal(env.game.turns.length, 2);
  assert.equal(env.game.turns[1].narration, "I stay home and sleep.");
  assert.equal(env.game.turns[1].before.body.values.hunger, afterInit.values.hunger);
  assert.ok(env.game.body.values.sleepiness <= afterInit.values.sleepiness + 5); // the nap, not the walk
  assert.equal(env.game.body.masks.length, 0); // the unpleasant sensation of the first version is gone
  assert.equal(env.game.body.offsets.length, 0);
});

test("editing the last narration undoes the body effects, and committing re-applies them from the analysis", async () => {
  const env = setup({ ...twoTurns(), ANALYSIS: [JSON.stringify({ durationMinutes: 20, update: [], segments: [seg("chores", 20)] })] });
  await env.Game.begin("A quiet town.");
  const afterInit = stateOf(env);
  await env.Game.submit("I go shopping.");
  env.Game.onNarrationEdited("I tidy the flat instead.");
  assert.deepEqual(stateOf(env), afterInit); // undone
  assert.equal(env.game.turns[1].dirty, true);
  await env.Game.commitEdits();
  assert.equal(env.game.clockMs, at(9, 5)); // 08:45 + 20
  assert.deepEqual(plain(env.game.turns[1].report.segments.map((s) => [s.activity, s.minutes])), [["chores", 20]]);
  const clean = setup({ NARRATION: [initReply(), turnReply("I tidy the flat instead.", { durationMinutes: 20, segments: [seg("chores", 20)] })] });
  await clean.Game.begin("A quiet town.");
  await clean.Game.submit("I go shopping.");
  assert.deepEqual(stateOf(env), stateOf(clean)); // same as if the edited text had been the narration
});

// ---- Determinism ----

test("the same seed and the same script give the same game, journal included; another seed gives another hero", async () => {
  const run = async (seed) => {
    const env = setup(twoTurns(), seed);
    await env.Game.begin("A quiet town.");
    await env.Game.submit("I go shopping.");
    return env;
  };
  const a = await run(11);
  const b = await run(11);
  assert.deepEqual(stateOf(a), stateOf(b));
  assert.deepEqual(plain(a.game.turns), plain(b.game.turns));
  const c = await run(12);
  assert.notDeepEqual(plain(c.game.body.hero), plain(a.game.body.hero));
});

// ---- Persistence ----

test("export then import restores the body, the generator and the journal, and play continues identically", async () => {
  const third = turnReply("I eat the bread.", { durationMinutes: 15, segments: [seg("eat_snack", 15, { portion: "medium" })], events: [{ type: "treat", intensity: 2 }] });
  const original = setup(twoTurns([third]));
  await original.Game.begin("A quiet town.");
  await original.Game.submit("I go shopping.");
  const json = original.Game.exportJson();
  const data = JSON.parse(json);
  assert.equal(data.version, 5);
  assert.equal(data.seed, 7);
  assert.ok(data.body && data.rng && data.turns[1].report && data.turns[1].journal);

  const restored = setup({ NARRATION: [third] }, 999);
  restored.Game.importJson(json);
  assert.deepEqual(stateOf(restored), stateOf(original));
  assert.deepEqual(plain(restored.game.turns), plain(original.game.turns));
  assert.equal(restored.game.seed, 7);

  await original.Game.submit("I eat the bread.");
  await restored.Game.submit("I eat the bread.");
  assert.deepEqual(stateOf(restored), stateOf(original));
  // and the undo of an imported turn works
  restored.Game.deleteLast();
  original.Game.deleteLast();
  assert.deepEqual(stateOf(restored), stateOf(original));
});

test("a version 1 export (no body) imports: the body is created from the clock, its hero is not an adult", async () => {
  const v1 = JSON.stringify({
    format: "immsim", version: 1, description: "A quiet town.", clockMs: at(9), bible: { hero: "HERO: ok" },
    turns: [
      { action: "A quiet town.", isInit: true, narration: "I wake up.", durationMinutes: 3, updated: ["hero"], before: { clockMs: null, bible: {} } },
      { action: "I wait.", isInit: false, narration: "Time passes.", durationMinutes: 15, updated: [], before: { clockMs: at(8, 45), bible: { hero: "HERO: ok" } } },
    ],
  });
  const env = setup({ NARRATION: [turnReply("I read.", { durationMinutes: 30, segments: [seg("hobby", 30)] }), turnReply("I sit.", { durationMinutes: 5 })] });
  env.Game.importJson(v1);
  assert.equal(env.game.phase, "playing");
  assert.ok(env.game.body);
  assert.equal(env.game.body.hero.adult, false);
  assert.equal(env.game.turns[1].before.body, null);
  assert.equal(await env.Game.submit("I read a book."), true);
  assert.equal(env.game.clockMs, at(9, 30));
  assert.match(env.ai.callsFor("NARRATION")[0].instruction, /# Hero's body and mood[\s\S]*Hero feels/);
  assert.ok(env.game.turns[2].before.body); // from now on the snapshots carry the body
  env.Game.deleteLast();
  env.Game.deleteLast(); // back to the imported turn, whose snapshot has no body
  assert.equal(env.game.turns.length, 1);
  assert.equal(await env.Game.submit("I sit down."), true);
  assert.ok(env.game.body);
});

test("a version 1 export with no clock imports without a body and without crashing", () => {
  const env = setup({});
  env.Game.importJson(JSON.stringify({ format: "immsim", version: 1, description: "", clockMs: null, bible: {}, turns: [] }));
  assert.equal(env.game.phase, "setup");
  assert.equal(env.game.body, null);
});

test("corrupt body, random state or turn snapshots are rejected with a readable message and the game is untouched", async () => {
  const env = setup(twoTurns());
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I go shopping.");
  const good = JSON.parse(env.Game.exportJson());
  const before = stateOf(env);
  const mutate = (fn) => { const d = JSON.parse(JSON.stringify(good)); fn(d); return JSON.stringify(d); };
  const cases = [
    [mutate((d) => { d.body = { values: { hunger: "x" } }; }), /invalid body state/],
    [mutate((d) => { d.body = "nope"; }), /invalid body state/],
    [mutate((d) => { d.rng = { s: "x" }; }), /invalid random state/],
    [mutate((d) => { d.turns[1].before.body = { values: {} }; }), /Turn 2 has an invalid body state/],
    [mutate((d) => { d.turns[0].before.rng = { s: -4 }; }), /Turn 1 has an invalid random state/],
  ];
  for (const [text, message] of cases) {
    assert.throws(() => env.Game.importJson(text), message);
    assert.deepEqual(stateOf(env), before);
    assert.equal(env.game.turns.length, 2);
  }
});

test("garbage in the journal, report or crossings of an export is dropped, not trusted", async () => {
  const env = setup(twoTurns());
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I go shopping.");
  const d = JSON.parse(env.Game.exportJson());
  d.turns[1].report = "x";
  d.turns[1].journal = [1, 2];
  d.turns[1].interrupted = 5;
  d.bodyInfo = { crossings: [{ id: "bogus", from: 0, to: 1 }, { id: "hunger", from: "a", to: 1 }, null, { id: "hunger", from: 0, to: 2, atMs: 5 }], interrupted: { reason: 7 } };
  env.Game.importJson(JSON.stringify(d));
  assert.equal(env.game.turns[1].report, null);
  assert.equal(env.game.turns[1].journal, null);
  assert.equal(env.game.turns[1].interrupted, null);
  assert.deepEqual(plain(env.game.bodyInfo.crossings.map((c) => c.id)), ["hunger"]);
  assert.equal(env.game.bodyInfo.interrupted, null);
});

test("new game forgets the body, the generator and the seed", async () => {
  const env = setup(twoTurns());
  await env.Game.begin("A quiet town.");
  env.Game.newGame();
  assert.equal(env.game.body, null);
  assert.equal(env.game.rng, null);
  assert.equal(env.game.seed, null);
  assert.equal(env.game.bodyInfo, null);
});

test("N1: the needs display is a preference: always by default, kept in the export, kept across a new game", async () => {
  const { loadApp: load } = require("./helpers/load");
  const { createFakeAI: mk, narrationReply: nr } = require("./helpers/fake-ai");
  const env = load({ ai: mk([nr({ text: "Morning.", footer: { startDateTime: "1995-03-14T07:30", durationMinutes: 5, update: [] } })]) });
  const { Game, game } = env;
  assert.equal(game.prefs.needsDisplay, "always");
  Game.setPref("needsDisplay", "relevant");
  Game.setPref("needsDisplay", "bogus");
  assert.equal(game.prefs.needsDisplay, "relevant");
  const json = Game.exportJson();
  assert.equal(JSON.parse(json).prefs.needsDisplay, "relevant");
  Game.newGame();
  assert.equal(game.prefs.needsDisplay, "relevant");
  Game.setPref("needsDisplay", "always");
  Game.importJson(json);
  assert.equal(game.prefs.needsDisplay, "relevant");
  const old = JSON.parse(json); delete old.prefs;
  Game.importJson(JSON.stringify(old));
  assert.equal(game.prefs.needsDisplay, "always"); // an export without the option gets the default
});
