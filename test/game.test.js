// Turn pipeline, undo, editing, auto-completion and import/export, driven by the scripted fake AI.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const at = (h, m) => Date.UTC(1995, 2, 14, h, m);
const ALL = ["hero", "characters", "locations", "plot"];
const INIT_FOOTER = { startDateTime: "1995-03-14T08:42", durationMinutes: 3, update: ["hero"] };

// A BIBLE_UPDATE route that returns "<SECTION>: ok".
function echoBible(instruction) {
  return /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
}

// A BIBLE_UPDATE route that appends one "X" line to the existing content: lets tests detect effects applied twice.
function appendBible(instruction) {
  const m = /# Existing content of this section\n([\s\S]*?)\n\n# /.exec(instruction);
  const existing = !m || m[1] === "(empty)" ? "" : m[1];
  return existing ? existing + "\nX" : "X";
}

function setup(routes = {}) {
  const full = { BIBLE_UPDATE: echoBible, ...routes };
  const ai = createFakeAI(full);
  const app = loadApp({ ai });
  return { ai, ...app };
}

const initReply = () => narrationReply("I wake up in a quiet room.", INIT_FOOTER);
const turnReply = (text, minutes, update = []) => narrationReply(text, { durationMinutes: minutes, update });

// Starts a game and plays one normal turn of 12 minutes updating "hero".
async function startedGame(routes = {}) {
  const env = setup({
    NARRATION: [initReply(), turnReply("I open the door. It creaks.", 12, ["hero"])],
    ...routes,
  });
  assert.equal(await env.Game.begin("A quiet town."), true);
  assert.equal(await env.Game.submit("I open the door."), true);
  return env;
}

// ---- Beginning ----

test("begin: the first turn sets the clock from the footer and initialises every section", async () => {
  const { Game, game, ai } = setup({ NARRATION: [initReply()] });
  let changes = 0;
  Game.hooks.onChange = () => { changes++; };
  assert.equal(await Game.begin("  A quiet town.  "), true);
  assert.equal(game.phase, "playing");
  assert.equal(game.description, "A quiet town.");
  assert.equal(game.clockMs, at(8, 45)); // start 08:42 + 3 minutes
  assert.equal(game.turns.length, 1);
  assert.equal(game.turns[0].isInit, true);
  assert.equal(game.turns[0].narration, "I wake up in a quiet room.");
  assert.deepEqual(plain(game.turns[0].updated), ALL);
  assert.equal(ai.callsFor("BIBLE_UPDATE").length, 4);
  assert.equal(game.bible.hero, "HERO: ok");
  assert.equal(game.bible.plot, "PLOT: ok");
  assert.equal(game.busy, false);
  assert.ok(changes > 0);
});

test("begin: a missing start date falls back to the default start", async () => {
  const { Game, game, Clock } = setup({ NARRATION: [narrationReply("I wake up.", { durationMinutes: 4, update: [] })] });
  await Game.begin("A quiet town.");
  assert.equal(game.clockMs, Clock.DEFAULT_START_MS + 4 * 60000);
});

test("begin and submit ignore empty input", async () => {
  const { Game, game, ai } = setup({});
  assert.equal(await Game.begin("   "), false);
  assert.equal(await Game.submit("   "), false);
  assert.equal(ai.calls.length, 0);
  assert.equal(game.phase, "setup");
});

test("begin: a failed first turn goes back to the setup", async () => {
  const { Game, game } = setup({ NARRATION: [new Error("down")] });
  assert.equal(await Game.begin("A quiet town."), false);
  assert.equal(game.phase, "setup");
  assert.equal(game.description, "");
  assert.equal(game.turns.length, 0);
  assert.equal(game.clockMs, null);
  assert.equal(game.notice.type, "error");
  assert.match(game.notice.text, /Generation failed: down/);
  assert.equal(game.busy, false);
});

// ---- Normal turns ----

test("submit: advances the clock by the reported duration and updates only the flagged sections", async () => {
  const { game, ai } = await startedGame();
  assert.equal(game.clockMs, at(8, 57));
  assert.equal(game.turns.length, 2);
  assert.equal(game.turns[1].durationMinutes, 12);
  assert.deepEqual(plain(game.turns[1].updated), ["hero"]);
  assert.equal(ai.callsFor("BIBLE_UPDATE").length, 5);
  const prompt = ai.callsFor("NARRATION")[1].instruction;
  assert.match(prompt, /Tuesday 14 March 1995, 08:45/); // the time BEFORE the action
  assert.match(prompt, /I open the door\./);
  assert.match(prompt, /I wake up in a quiet room\./); // history
});

test("submit: the turn stores the state from before it ran", async () => {
  const { game } = await startedGame();
  assert.equal(game.turns[1].before.clockMs, at(8, 45));
  assert.deepEqual(plain(game.turns[1].before.bible), { hero: "HERO: ok", characters: "CHARACTERS: ok", locations: "LOCATIONS: ok", plot: "PLOT: ok" });
});

test("submit: a reply without footer triggers the analysis call", async () => {
  const { Game, game, ai } = setup({
    NARRATION: [initReply(), "I wait for a while."],
    ANALYSIS: ['{"durationMinutes": 7, "update": ["plot"]}'],
  });
  await Game.begin("A quiet town.");
  await Game.submit("I wait.");
  assert.equal(game.clockMs, at(8, 52));
  assert.deepEqual(plain(game.turns[1].updated), ["plot"]);
  assert.equal(ai.callsFor("ANALYSIS").length, 1);
});

test("submit: a bad footer and a bad analysis assume one minute and update nothing, with a warning", async () => {
  const { Game, game, ai } = setup({
    NARRATION: [initReply(), "I wait for a while.\n### STATE\n{oops"],
    ANALYSIS: ["I cannot do that."],
  });
  await Game.begin("A quiet town.");
  const bibleCalls = ai.callsFor("BIBLE_UPDATE").length;
  await Game.submit("I wait.");
  assert.equal(game.clockMs, at(8, 46));
  assert.deepEqual(plain(game.turns[1].updated), []);
  assert.equal(ai.callsFor("BIBLE_UPDATE").length, bibleCalls);
  assert.equal(game.notice.type, "warning");
  assert.match(game.notice.text, /1 minute/);
});

test("submit: a failed section update leaves that section unchanged and warns", async () => {
  const { Game, game } = setup({
    NARRATION: [initReply()],
    BIBLE_UPDATE: (instruction) => (/^SECTION: characters/m.test(instruction) ? new Error("nope") : echoBible(instruction)),
  });
  await Game.begin("A quiet town.");
  assert.equal(game.bible.characters, "");
  assert.equal(game.bible.hero, "HERO: ok");
  assert.equal(game.notice.type, "warning");
  assert.match(game.notice.text, /characters/);
});

test("submit: a failed narration rolls everything back", async () => {
  const { Game, game } = await startedGame({ NARRATION: [initReply(), turnReply("I open the door.", 12, ["hero"]), new Error("down")] });
  const before = plain({ clockMs: game.clockMs, bible: game.bible, turns: game.turns.length });
  assert.equal(await Game.submit("I walk away."), false);
  assert.deepEqual(plain({ clockMs: game.clockMs, bible: game.bible, turns: game.turns.length }), before);
  assert.equal(game.notice.type, "error");
  assert.equal(game.busy, false);
});

test("submit: an empty narration is an error and rolls back", async () => {
  const { Game, game } = setup({ NARRATION: [initReply(), "\n### STATE\n" + JSON.stringify({ durationMinutes: 5, update: [] })] });
  await Game.begin("A quiet town.");
  assert.equal(await Game.submit("I wait."), false);
  assert.equal(game.turns.length, 1);
  assert.equal(game.clockMs, at(8, 45));
  assert.match(game.notice.text, /empty narration/);
});

// ---- Undo: delete and regenerate ----

test("deleteLast restores the clock and the Bible from before the turn", async () => {
  const { Game, game } = await startedGame();
  game.bible.hero = "HERO: edited by hand"; // a manual edit is part of the current state only
  Game.deleteLast();
  assert.equal(game.turns.length, 1);
  assert.equal(game.clockMs, at(8, 45));
  assert.equal(game.bible.hero, "HERO: ok");
  assert.equal(game.notice, null);
});

test("deleteLast on the first turn goes back to the setup", async () => {
  const { Game, game } = setup({ NARRATION: [initReply()] });
  await Game.begin("A quiet town.");
  Game.deleteLast();
  assert.equal(game.phase, "setup");
  assert.equal(game.description, "");
  assert.equal(game.clockMs, null);
  assert.deepEqual(plain(game.bible), { hero: "", characters: "", locations: "", plot: "" });
});

test("regenerateLast replaces the last turn and never applies effects twice", async () => {
  const { Game, game } = await startedGame({
    BIBLE_UPDATE: appendBible,
    NARRATION: [initReply(), turnReply("I open the door. It creaks.", 12, ["hero"]), turnReply("I open the door. It slams.", 5, ["hero"])],
  });
  assert.equal(game.bible.hero, "X\nX");
  await Game.regenerateLast();
  assert.equal(game.turns.length, 2);
  assert.equal(game.turns[1].narration, "I open the door. It slams.");
  assert.equal(game.clockMs, at(8, 50)); // 08:45 + 5, not 08:57 + 5
  assert.equal(game.bible.hero, "X\nX"); // not "X\nX\nX"
});

test("regenerateLast keeps the previous version if the new generation fails", async () => {
  const { Game, game } = await startedGame({
    NARRATION: [initReply(), turnReply("I open the door. It creaks.", 12, ["hero"]), new Error("down")],
  });
  await Game.regenerateLast();
  assert.equal(game.turns.length, 2);
  assert.equal(game.turns[1].narration, "I open the door. It creaks.");
  assert.equal(game.clockMs, at(8, 57));
  assert.equal(game.phase, "playing");
  assert.equal(game.notice.type, "error");
});

// ---- Editing and auto-completion ----

test("editing the last narration undoes its effects until committed, then re-applies them from the new text", async () => {
  const { Game, game, ai } = await startedGame({ ANALYSIS: ['{"durationMinutes": 20, "update": ["hero"]}'] });
  Game.onNarrationEdited("I open the door and step in.");
  assert.equal(game.turns[1].dirty, true);
  assert.equal(game.clockMs, at(8, 45)); // effects undone
  await Game.commitEdits();
  assert.equal(game.turns[1].dirty, false);
  assert.equal(game.clockMs, at(9, 5)); // 08:45 + 20
  assert.equal(game.turns[1].narration, "I open the door and step in.");
  const lastBible = ai.callsFor("BIBLE_UPDATE").pop().instruction;
  assert.match(lastBible, /step in/);
});

test("submitting while an edit is pending commits it first", async () => {
  const { Game, game, ai } = await startedGame({
    NARRATION: [initReply(), turnReply("I open the door.", 12, ["hero"]), turnReply("I go in.", 2)],
    ANALYSIS: ['{"durationMinutes": 20, "update": []}'],
  });
  Game.onNarrationEdited("I open the door wide.");
  await Game.submit("I go in.");
  assert.equal(ai.callsFor("ANALYSIS").length, 1);
  assert.equal(game.clockMs, at(9, 7)); // 08:45 + 20 + 2
  assert.equal(game.turns.length, 3);
});

test("committing an empty narration is refused", async () => {
  const { Game, game } = await startedGame();
  Game.onNarrationEdited("   ");
  await Game.commitEdits();
  assert.equal(game.notice.type, "error");
  assert.match(game.notice.text, /empty/);
  assert.equal(game.turns[1].dirty, true);
  assert.equal(game.clockMs, at(8, 45));
});

test("autocompleteLast appends the continuation, then recomputes the effects", async () => {
  const { Game, game, ai } = await startedGame({
    CONTINUE_PARAGRAPH: [" The rain thickens.\n"],
    ANALYSIS: ['{"durationMinutes": 10, "update": []}'],
  });
  await Game.autocompleteLast();
  assert.equal(game.turns[1].narration, "I open the door. It creaks. The rain thickens.");
  assert.equal(game.clockMs, at(8, 55)); // 08:45 + 10
  assert.equal(game.turns[1].dirty, false);
  const call = ai.callsFor("CONTINUE_PARAGRAPH")[0];
  assert.equal(call.startWith, "I open the door. It creaks.");
  assert.deepEqual(plain(call.stopSequences), ["\n\n"]);
});

// ---- New game, import / export ----

test("newGame resets everything", async () => {
  const { Game, game } = await startedGame();
  Game.newGame();
  assert.equal(game.phase, "setup");
  assert.equal(game.turns.length, 0);
  assert.equal(game.clockMs, null);
  assert.equal(game.description, "");
  assert.deepEqual(plain(game.bible), { hero: "", characters: "", locations: "", plot: "" });
});

test("export then import restores the whole game, and play can continue", async () => {
  const { Game, game, EXPORT_FORMAT, EXPORT_VERSION, ai } = await startedGame({
    NARRATION: [initReply(), turnReply("I open the door. It creaks.", 12, ["hero"]), turnReply("I step outside.", 3)],
  });
  const json = Game.exportJson();
  const data = JSON.parse(json);
  assert.equal(data.format, EXPORT_FORMAT);
  assert.equal(data.version, EXPORT_VERSION);
  assert.equal(data.turns.length, 2);
  const expected = plain({ description: game.description, clockMs: game.clockMs, bible: game.bible, turns: game.turns });

  Game.newGame();
  Game.importJson(json);
  assert.equal(game.phase, "playing");
  assert.deepEqual(plain({ description: game.description, clockMs: game.clockMs, bible: game.bible, turns: game.turns }), expected);

  assert.equal(await Game.submit("I step outside."), true);
  assert.equal(game.clockMs, at(9, 0));
  assert.equal(ai.callsFor("NARRATION").length, 3);
});

test("import rejects invalid files with a readable message and leaves the current game untouched", async () => {
  const { Game, game } = await startedGame();
  const good = JSON.parse(Game.exportJson());
  const withTurn = (turn) => JSON.stringify({ ...good, turns: [turn] });
  const cases = [
    ["not json at all", /not valid JSON/],
    ["null", /not an Immersive Simulator export/],
    [JSON.stringify({ ...good, format: "other" }), /not an Immersive Simulator export/],
    [JSON.stringify({ ...good, version: 99 }), /Unsupported export version: 99/],
    [JSON.stringify({ ...good, turns: "nope" }), /no turn list/],
    [JSON.stringify({ ...good, clockMs: "noon" }), /invalid clock/],
    [withTurn({ action: "x" }), /Turn 1 is invalid/],
    [withTurn({ narration: "x" }), /Turn 1 is invalid/],
  ];
  const before = plain({ clockMs: game.clockMs, bible: game.bible, turns: game.turns });
  for (const [text, message] of cases) {
    assert.throws(() => Game.importJson(text), message, text.slice(0, 40));
    assert.deepEqual(plain({ clockMs: game.clockMs, bible: game.bible, turns: game.turns }), before);
  }
});

test("import sanitises sections and durations of the imported turns", async () => {
  const { Game, game } = setup({});
  Game.importJson(JSON.stringify({
    format: "immsim", version: 1, description: "d", clockMs: null, bible: { hero: "H", bogus: "x" },
    turns: [{ action: "a", isInit: true, narration: "n", durationMinutes: "bad", updated: ["hero", "bogus"], before: { clockMs: "x", bible: null } }],
  }));
  assert.deepEqual(plain(game.bible), { hero: "H", characters: "", locations: "", plot: "" });
  assert.equal(game.turns[0].durationMinutes, 0);
  assert.deepEqual(plain(game.turns[0].updated), ["hero"]);
  assert.equal(game.turns[0].before.clockMs, null);
  assert.equal(game.phase, "playing");
});
