// C10 in the game: the adult gate, the facts block, the tone option, undo and export.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
const HOME = { kind: "home", name: "the flat" };
const init = (extra = {}) => narrationReply("Evening at the flat.", { startDateTime: "1995-03-14T22:00", durationMinutes: 3, update: [], adult: true, place: HOME, climate: "oceanic", means: "comfortable", job: "office", ...extra });
const turn = (text, footer = {}) => narrationReply(text, { update: [], durationMinutes: 20, place: HOME, ...footer });
const BEGIN = { scene: "begin", partner_adult: true, partner: "Sam" };
function setup(routes, seed = 4) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const env = loadApp({ ai });
  env.Game.setSeed(seed);
  return { ai, ...env };
}
// Sam is a listed, willing adult (the NPC module decides who may share a scene).
function addSam(env, over = {}) {
  const meet = env.Npc.applyActions(env.Npc.create(), [{ action: "meet", name: "Sam", role: "partner", age: 30, presentation: "mixed" }], { clockMs: env.game.clockMs, rng: env.Rng.create(1) }).state;
  Object.assign(meet.list[0], { orientation: "bi", desire: "marked", bond: 90, warmth: 80, mood: 30, taste: 0.8, present: true }, over);
  env.game.npcs = meet;
}
const prompt = (env, i) => env.ai.callsFor("NARRATION")[i].instruction;

test("an adult hero: a scene begins, the next prompt carries the facts and the footer field, and it ends", async () => {
  const env = setup({ NARRATION: [init(), turn("Sam arrives.", { intimacy: BEGIN }), turn("We kiss."), turn("Later.", { intimacy: { scene: "end" } }), turn("Morning.")] });
  await env.Game.begin("A quiet town.");
  addSam(env);
  await env.Game.submit("Sam arrives.");
  assert.match(prompt(env, 1), /"intimacy":/);
  assert.doesNotMatch(prompt(env, 1), /# Intimate scene/);
  assert.equal(env.game.intimacy.scene.partner, "Sam");
  await env.Game.submit("We kiss.");
  assert.match(prompt(env, 2), /# Intimate scene \(adults only/);
  assert.match(prompt(env, 2), /With: Sam/);
  assert.ok(prompt(env, 2).includes(env.INTIMACY_TONES.explicit));
  await env.Game.submit("Later.");
  assert.equal(env.game.intimacy.scene, null);
  await env.Game.submit("Morning.");
  assert.doesNotMatch(prompt(env, 4), /# Intimate scene/);
});

test("a hero who is not an adult never gets the block, the field or a scene, whatever the AI says", async () => {
  const env = setup({ NARRATION: [init({ adult: false }), turn("Sam arrives.", { intimacy: BEGIN }), turn("We kiss.")] });
  await env.Game.begin("A quiet town.");
  addSam(env);
  await env.Game.submit("Sam arrives.");
  assert.equal(env.game.intimacy.scene, null);
  await env.Game.submit("We kiss.");
  assert.doesNotMatch(prompt(env, 1), /"intimacy":/);
  assert.doesNotMatch(prompt(env, 2), /Intimate scene/);
});

test("a partner not stated as an adult is refused and the AI is told", async () => {
  const env = setup({ NARRATION: [init(), turn("Someone arrives.", { intimacy: { scene: "begin", partner: "Sam" } }), turn("We talk.")] });
  await env.Game.begin("A quiet town.");
  addSam(env);
  await env.Game.submit("Someone arrives.");
  assert.equal(env.game.intimacy.scene, null);
  assert.equal(plain(env.game.turns[1].intimacy.refused), "partner_not_adult");
  await env.Game.submit("We talk.");
  assert.match(prompt(env, 2), /needs the other person to be stated as an adult/);
  assert.doesNotMatch(prompt(env, 2), /# Intimate scene/);
});

test("the tone option is kept, used in the prompt, and survives a new game", async () => {
  const env = setup({ NARRATION: [init(), turn("Sam arrives.", { intimacy: BEGIN }), turn("We kiss.")] });
  env.Game.setTone("veiled");
  await env.Game.begin("A quiet town.");
  addSam(env);
  await env.Game.submit("Sam arrives.");
  await env.Game.submit("We kiss.");
  assert.ok(prompt(env, 2).includes(env.INTIMACY_TONES.veiled));
  env.Game.setTone("bogus");
  assert.equal(env.game.intimacy.tone, "explicit");
  env.Game.setTone("sensual");
  env.Game.newGame();
  assert.equal(env.game.intimacy.tone, "sensual");
  assert.equal(env.game.intimacy.scene, null);
});

test("undo restores the scene; export keeps it; an imported non-adult game loses a forged scene; corrupt state is rejected", async () => {
  const env = setup({ NARRATION: [init(), turn("Sam arrives.", { intimacy: BEGIN }), turn("Later.", { intimacy: { scene: "end" } })] });
  await env.Game.begin("A quiet town.");
  addSam(env);
  await env.Game.submit("Sam arrives.");
  await env.Game.submit("Later.");
  assert.equal(env.game.intimacy.scene, null);
  env.Game.deleteLast();
  assert.equal(env.game.intimacy.scene.partner, "Sam");
  const data = JSON.parse(env.Game.exportJson());
  const other = setup({ NARRATION: [] });
  other.Game.importJson(JSON.stringify(data));
  assert.equal(other.game.intimacy.scene.partner, "Sam");
  const forged = JSON.parse(JSON.stringify(data));
  forged.body.hero.adult = false;
  const third = setup({ NARRATION: [] });
  third.Game.importJson(JSON.stringify(forged));
  assert.equal(third.game.intimacy.scene, null);
  const bad = JSON.parse(JSON.stringify(data));
  bad.intimacy.scene = { sinceMs: "x", partner: "Sam" };
  assert.throws(() => setup({ NARRATION: [] }).Game.importJson(JSON.stringify(bad)), /invalid intimacy/);
  const old = JSON.parse(JSON.stringify(data));
  delete old.intimacy;
  const fourth = setup({ NARRATION: [] });
  fourth.Game.importJson(JSON.stringify(old));
  assert.equal(fourth.game.intimacy.scene, null);
});

test("the Clothes view shows the tone option only for an adult hero", async () => {
  const env = setup({ NARRATION: [init()] });
  await env.Game.begin("A quiet town.");
  addSam(env);
  assert.equal(env.Game.clothesNow().intimacy.adult, true);
  const kid = setup({ NARRATION: [init({ adult: false })] });
  await kid.Game.begin("A quiet town.");
  assert.equal(kid.Game.clothesNow().intimacy.adult, false);
});
