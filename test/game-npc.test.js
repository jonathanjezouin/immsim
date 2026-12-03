// The NPC module in the game: footer actions, the prompt block, undo/export, and the gate on intimate scenes.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
const HOME = { kind: "home", name: "the flat" };
const init = (extra = {}) => narrationReply("Evening at the flat.", { startDateTime: "1995-03-14T22:00", durationMinutes: 3, update: [], adult: true, place: HOME, climate: "oceanic", means: "comfortable", job: "office", ...extra });
const turn = (text, footer = {}) => narrationReply(text, { update: [], durationMinutes: 20, place: HOME, ...footer });
const MEET = { action: "meet", name: "Sam", role: "partner", age: 30, presentation: "mixed" };
function setup(routes) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const env = loadApp({ ai });
  env.Game.setSeed(4);
  return { ai, ...env };
}
const prompt = (env, i) => env.ai.callsFor("NARRATION")[i].instruction;
const willing = (env) => Object.assign(env.game.npcs.list[0], { orientation: "bi", desire: "marked", bond: 90, warmth: 80, mood: 30, taste: 0.8 });

test("a met person is kept, shown in the next prompt, and undo/export carry them", async () => {
  const env = setup({ NARRATION: [init(), turn("Sam arrives.", { npcs: [MEET] }), turn("We talk.")] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("Sam arrives.");
  assert.match(prompt(env, 1), /"npcs":/);
  assert.equal(env.game.npcs.list[0].name, "Sam");
  await env.Game.submit("We talk.");
  assert.match(prompt(env, 2), /# People/);
  assert.match(prompt(env, 2), /Sam/);
  const data = JSON.parse(env.Game.exportJson());
  const other = setup({ NARRATION: [] });
  other.Game.importJson(JSON.stringify(data));
  assert.equal(other.game.npcs.list[0].name, "Sam");
  env.Game.deleteLast(); env.Game.deleteLast();
  assert.equal(env.game.npcs.list.length, 0);
  const bad = JSON.parse(JSON.stringify(data));
  bad.npcs = { list: "x" };
  assert.throws(() => setup({ NARRATION: [] }).Game.importJson(JSON.stringify(bad)), /invalid people/);
  const old = JSON.parse(JSON.stringify(data));
  delete old.npcs;
  const o = setup({ NARRATION: [] });
  o.Game.importJson(JSON.stringify(old));
  assert.equal(o.game.npcs.list.length, 0);
});

test("an intimate scene needs a listed, adult, willing partner; the AI is told why otherwise", async () => {
  const BEGIN = { scene: "begin", partner_adult: true, partner: "Sam" };
  const env = setup({ NARRATION: [init(), turn("Someone is here.", { intimacy: BEGIN }), turn("Sam arrives.", { npcs: [{ ...MEET, role: "acquaintance" }], intimacy: BEGIN }), turn("We talk.")] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("Someone is here.");
  assert.equal(env.game.intimacy.scene, null);
  assert.equal(plain(env.game.turns[1].intimacy.refused), "partner_unknown");
  await env.Game.submit("Sam arrives.");
  assert.equal(env.game.intimacy.scene, null); // just met: not willing
  await env.Game.submit("We talk.");
  assert.match(prompt(env, 3), /not willing|not in the list/);
});

test("a willing partner begins the scene; a decline ends it; a minor is never accepted", async () => {
  const BEGIN = { scene: "begin", partner_adult: true, partner: "Sam" };
  const env = setup({ NARRATION: [init(), turn("Sam arrives.", { npcs: [MEET] }), turn("We kiss.", { intimacy: BEGIN }), turn("Sam pulls away.", { npcs: [{ action: "event", name: "Sam", event: "decline", size: "large" }] })] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("Sam arrives.");
  willing(env);
  await env.Game.submit("We kiss.");
  assert.equal(env.game.intimacy.scene.partner, "Sam");
  await env.Game.submit("Sam pulls away.");
  assert.equal(env.game.intimacy.scene, null);

  const kid = setup({ NARRATION: [init(), turn("Mia arrives.", { npcs: [{ action: "meet", name: "Mia", role: "teen", age: 15 }] }), turn("x", { intimacy: { scene: "begin", partner_adult: true, partner: "Mia" } })] });
  await kid.Game.begin("A quiet town.");
  await kid.Game.submit("Mia arrives.");
  Object.assign(kid.game.npcs.list[0], { bond: 100, warmth: 100 });
  await kid.Game.submit("x");
  assert.equal(kid.game.intimacy.scene, null);
  assert.equal(plain(kid.game.turns[2].intimacy.refused), "partner_minor");
});

test("a scene needs the partner to be here, and ends when they leave", async () => {
  const BEGIN = { scene: "begin", partner_adult: true, partner: "Sam" };
  const env = setup({ NARRATION: [init(), turn("Sam arrives.", { npcs: [MEET] }), turn("Sam steps out.", { npcs: [{ action: "leave", name: "Sam" }], intimacy: BEGIN }), turn("Sam returns.", { npcs: [{ action: "arrive", name: "Sam" }], intimacy: BEGIN }), turn("Sam goes home.", { npcs: [{ action: "leave", name: "Sam" }] })] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("Sam arrives.");
  willing(env);
  await env.Game.submit("Sam steps out.");
  assert.equal(plain(env.game.turns[2].intimacy.refused), "partner_absent");
  await env.Game.submit("Sam returns.");
  assert.equal(env.game.intimacy.scene.partner, "Sam");
  await env.Game.submit("Sam goes home.");
  assert.equal(env.game.intimacy.scene, null);
});
