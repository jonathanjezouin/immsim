// P1: the place of the hero inside the game: footer, prompts, undo, export / import.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
const init = (extra = {}) => narrationReply("I wake up.", { startDateTime: "1995-03-14T08:42", durationMinutes: 3, update: [], adult: true, place: { kind: "home", name: "the bedroom" }, ...extra });
const turn = (text, footer) => narrationReply(text, { update: [], durationMinutes: 5, ...footer });

function setup(routes) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const env = loadApp({ ai });
  env.Game.setSeed(4);
  return { ai, ...env };
}

test("the first turn declares the place, which is then shown to the AI at every turn", async () => {
  const env = setup({ NARRATION: [init(), turn("I walk out.", { place: { kind: "street", name: "the street outside" } }), turn("I stop.", {})] });
  await env.Game.begin("A quiet town.");
  assert.deepEqual(plain(env.game.place), { kind: "home", name: "the bedroom" });
  assert.deepEqual(plain(env.game.turns[0].place), { kind: "home", name: "the bedroom" });
  assert.match(env.ai.callsFor("NARRATION")[0].instruction, /Not known yet: say where the hero is/);
  assert.match(env.ai.callsFor("NARRATION")[0].instruction, /"place": \{"kind"/);
  await env.Game.submit("I leave the flat.");
  assert.match(env.ai.callsFor("NARRATION")[1].instruction, /Hero is at: home \(the bedroom\)\./);
  assert.deepEqual(plain(env.game.place), { kind: "street", name: "the street outside" });
  await env.Game.submit("I stop.");
  assert.match(env.ai.callsFor("NARRATION")[2].instruction, /Hero is at: street \(the street outside\)\./);
  assert.deepEqual(plain(env.game.place), { kind: "street", name: "the street outside" }); // no place in the footer: kept
});

test("an unusable place keeps the previous one; a missing first place stays unknown", async () => {
  const env = setup({ NARRATION: [init(), turn("I wait.", { place: 42 }), turn("I wait.", { place: { kind: "", name: "" } })] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I wait.");
  await env.Game.submit("I wait.");
  assert.equal(env.game.place.kind, "home");
  const none = setup({ NARRATION: [init({ place: undefined })] });
  await none.Game.begin("A quiet town.");
  assert.equal(none.game.place, null);
});

test("delete, regenerate and edit restore the place from before the turn", async () => {
  const env = setup({
    NARRATION: [init(), turn("I go to work.", { place: { kind: "work", name: "the office" } }), turn("I stay home instead.", { place: { kind: "home", name: "the bedroom" } })],
    ANALYSIS: [JSON.stringify({ durationMinutes: 5, update: [], place: { kind: "shop", name: "the bakery" } })],
  });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I leave.");
  assert.equal(env.game.place.kind, "work");
  assert.equal(env.game.turns[1].before.place.kind, "home");
  await env.Game.regenerateLast();
  assert.equal(env.game.place.kind, "home"); // the second version of the turn
  env.Game.onNarrationEdited("I walk to the bakery.");
  assert.equal(env.game.place.kind, "home"); // the edit undoes the turn
  await env.Game.commitEdits();
  assert.deepEqual(plain(env.game.place), { kind: "shop", name: "the bakery" }); // re-read from the analysis
  env.Game.deleteLast();
  assert.equal(env.game.place.kind, "home");
});

test("export version 3 carries the place; versions 1 and 2 import without one", async () => {
  const env = setup({ NARRATION: [init(), turn("I go to work.", { place: { kind: "work", name: "the office" } })] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I leave.");
  const json = env.Game.exportJson();
  const data = JSON.parse(json);
  assert.equal(data.version, 3);
  assert.deepEqual(data.place, { kind: "work", name: "the office" });
  assert.deepEqual(data.turns[1].place, { kind: "work", name: "the office" });
  assert.deepEqual(data.turns[1].before.place, { kind: "home", name: "the bedroom" });
  const copy = setup({});
  copy.Game.importJson(json);
  assert.deepEqual(plain(copy.game.place), { kind: "work", name: "the office" });
  assert.deepEqual(plain(copy.game.turns), plain(env.game.turns));
  for (const version of [1, 2]) {
    const old = JSON.parse(json);
    old.version = version;
    delete old.place;
    old.turns.forEach((t) => { delete t.place; delete t.before.place; });
    const other = setup({});
    other.Game.importJson(JSON.stringify(old));
    assert.equal(other.game.place, null);
    assert.equal(other.game.turns[1].place, null);
  }
  const bad = JSON.parse(json);
  bad.place = 12;
  bad.turns[0].before.place = "nonsense in the header";
  const tolerant = setup({});
  tolerant.Game.importJson(JSON.stringify(bad)); // junk places are dropped, not fatal
  assert.equal(tolerant.game.place, null);
  assert.equal(tolerant.game.turns[0].before.place.kind, "other");
});

test("new game forgets the place", async () => {
  const env = setup({ NARRATION: [init()] });
  await env.Game.begin("A quiet town.");
  env.Game.newGame();
  assert.equal(env.game.place, null);
});
