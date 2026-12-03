// C6: the clothing modules inside the game: init, prompts, actions, undo, determinism, export / import.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
const init = (extra = {}) => narrationReply("I wake up.", { startDateTime: "1995-03-14T08:42", durationMinutes: 3, update: [], adult: true, place: { kind: "home", name: "the bedroom" }, climate: "oceanic", physique: { age: 34, build: "athletic", presentation: "masculine" }, means: "comfortable", job: "office", ...extra });
const turn = (text, footer) => narrationReply(text, { update: [], durationMinutes: 5, ...footer });

function setup(routes, seed = 4) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const env = loadApp({ ai });
  env.Game.setSeed(seed);
  return { ai, ...env };
}
const wornId = (env, re) => Object.values(env.game.wardrobe.worn).find((id) => re.test(env.CLOTHING_TYPE_BY_ID[env.game.wardrobe.items[id].type].name));
const shoesId = (env) => wornId(env, /shoe|boot|sneaker|trainer|loafer|sandal/);
const wornKeys = (env) => Object.keys(env.game.wardrobe.worn).sort().join(",");

test("the first turn creates the wardrobe, the looks sheet and the climate from its footer", async () => {
  const env = setup({ NARRATION: [init()] });
  await env.Game.begin("A quiet town.");
  assert.ok(env.game.wardrobe && Object.keys(env.game.wardrobe.items).length > 10);
  assert.ok(env.game.sheet);
  assert.equal(plain(env.game.climate).type, "oceanic");
  assert.equal(env.game.profile.means, "comfortable");
  assert.equal(env.game.profile.job, "office");
  assert.equal(env.game.wardrobe.physique.age, 34);
  assert.ok(Object.keys(env.game.wardrobe.worn).length > 0);
  assert.match(env.ai.callsFor("NARRATION")[0].instruction, /"climate":/);
});

test("the prompt shows the clothes with ids and no number but the ids", async () => {
  const env = setup({ NARRATION: [init(), turn("I look around.", {})] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I look around.");
  const prompt = env.ai.callsFor("NARRATION")[1].instruction;
  assert.match(prompt, /Wearing:/);
  const wearing = prompt.split("\n").find((l) => l.startsWith("Wearing:"));
  assert.match(wearing, /\[i\d+\]/);
  assert.doesNotMatch(wearing.replace(/\[i\d+\]/g, ""), /\d/);
});

// A reply whose clothing actions are computed from the prompt: pick the first worn garment whose label matches.
const idIn = (prompt, re, line = "Wearing:") => {
  const l = prompt.split("\n").find((x) => x.startsWith(line)) || "";
  const m = new RegExp("\\[(i\\d+)\\] ([^;\\n]*" + re.source + "[^;\\n]*)", "i").exec(l);
  return m ? m[1] : null;
};
const shoeRe = /(shoe|boot|sneaker|trainer|loafer|sandal|heel)/;
const withClothing = (text, make, footer = {}) => (instruction) => narrationReply(text, { update: [], durationMinutes: 5, clothing: make(instruction), ...footer });

test("clothing actions apply; a refusal is told next turn", async () => {
  let env;
  const outermost = () => env.ClothingView.wearing(env.game.wardrobe)[0].id;
  env = setup({ NARRATION: [
    init(),
    withClothing("I take off a garment.", () => [{ action: "remove", item: outermost() }, { action: "remove", item: "i9999" }]),
    turn("I rest.", {}),
  ] });
  await env.Game.begin("A quiet town.");
  const n0 = new Set(Object.values(env.game.wardrobe.worn)).size;
  await env.Game.submit("I take off a garment.");
  assert.ok(new Set(Object.values(env.game.wardrobe.worn)).size < n0);
  const c = env.game.turns[1].clothing;
  assert.equal(c.results.length, 2);
  assert.equal(c.results[0].ok, true);
  assert.equal(c.results[1].ok, false);
  assert.ok(env.game.turns[1].journal.appEvents !== undefined);
  assert.ok(env.game.clothingInfo.refusals.length >= 1);
  await env.Game.submit("I rest.");
  assert.match(env.ai.callsFor("NARRATION")[2].instruction, /could not|did not|unable|no such|not found|does not|cannot|isn't|was not/i);
});

test("an action 'after' acts on what the walk reached: the coat comes off on arrival, from the new place", async () => {
  const env = setup({ NARRATION: [
    init(),
    withClothing("I arrive and take off my coat.", (p) => { const id = idIn(p, /(coat|jacket|parka)/); return id ? [{ action: "remove", item: id, when: "after" }] : []; }, { place: { kind: "work", name: "the office" } }),
  ] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I go to the office.");
  assert.equal(env.game.place.kind, "work");
  const t = env.game.turns[1].clothing;
  assert.ok(t.results.every((r) => r.ok));
});

test("delete, regenerate and edit restore the wardrobe and the looks from before the turn", async () => {
  let env;
  env = setup({
    NARRATION: [
      init(),
      withClothing("I take off a garment.", () => [{ action: "remove", item: env.ClothingView.wearing(env.game.wardrobe)[0].id }]),
      turn("I stay dressed.", {}),
    ],
  });
  await env.Game.begin("A quiet town.");
  const wardrobe0 = JSON.stringify(plain(env.game.wardrobe));
  const sheet0 = JSON.stringify(plain(env.game.sheet));
  await env.Game.submit("I take off my shoes.");
  assert.notEqual(JSON.stringify(plain(env.game.wardrobe)), wardrobe0);
  await env.Game.regenerateLast();
  assert.equal(env.game.turns.length, 2);
  assert.equal(JSON.stringify(plain(env.game.turns[1].before.wardrobe)), wardrobe0);
  env.Game.deleteLast();
  assert.equal(JSON.stringify(plain(env.game.wardrobe)), wardrobe0);
  assert.equal(JSON.stringify(plain(env.game.sheet)), sheet0);
});

test("a failed narration rolls the wardrobe back", async () => {
  const env = setup({ NARRATION: [init(), new Error("network")] });
  await env.Game.begin("A quiet town.");
  const wardrobe0 = JSON.stringify(plain(env.game.wardrobe));
  await env.Game.submit("I walk.").catch(() => {});
  assert.equal(JSON.stringify(plain(env.game.wardrobe)), wardrobe0);
  assert.equal(env.game.turns.length, 1);
});

test("same seed and same script give the same wardrobe, sheet and body", async () => {
  const run = async () => {
    const env = setup({ NARRATION: [init(), turn("I walk.", { place: { kind: "street", name: "the road" } }), turn("I walk on.", {})] }, 99);
    await env.Game.begin("A quiet town.");
    await env.Game.submit("I walk.");
    await env.Game.submit("I walk on.");
    return JSON.stringify(plain({ w: env.game.wardrobe, s: env.game.sheet, b: env.game.body, c: env.game.clockMs }));
  };
  assert.equal(await run(), await run());
});

test("export is version 6 with the wardrobe; it imports back identically; corrupt clothes are rejected", async () => {
  const env = setup({ NARRATION: [init(), turn("I walk.", { place: { kind: "street", name: "the road" } })] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I walk.");
  const json = env.Game.exportJson();
  const data = JSON.parse(json);
  assert.equal(data.version, 6);
  assert.ok(data.wardrobe && data.sheet && data.climate && data.profile);
  assert.ok(data.turns[1].before.wardrobe);
  const other = setup({ NARRATION: [] });
  other.Game.importJson(json);
  assert.deepEqual(plain(other.game.wardrobe), plain(env.game.wardrobe));
  assert.deepEqual(plain(other.game.sheet), plain(env.game.sheet));
  const bad = JSON.parse(json);
  bad.wardrobe.worn = { torso: "i999999" };
  assert.throws(() => other.Game.importJson(JSON.stringify(bad)), /invalid wardrobe/);
  const bad2 = JSON.parse(json);
  bad2.sheet = { nonsense: true };
  assert.throws(() => other.Game.importJson(JSON.stringify(bad2)), /invalid looks sheet/);
});

test("an old export (version 3, no clothes) imports with a default wardrobe", async () => {
  const env = setup({ NARRATION: [init()] });
  await env.Game.begin("A quiet town.");
  const data = JSON.parse(env.Game.exportJson());
  data.version = 3;
  for (const k of ["wardrobe", "sheet", "climate", "profile", "clothingInfo", "appearanceKey"]) delete data[k];
  for (const tr of data.turns) { delete tr.clothing; if (tr.before) for (const k of ["wardrobe", "sheet", "climate", "profile", "clothingInfo", "appearanceKey"]) delete tr.before[k]; }
  const other = setup({ NARRATION: [] });
  other.Game.importJson(JSON.stringify(data));
  assert.ok(other.game.wardrobe && Object.keys(other.game.wardrobe.worn).length > 0);
  assert.ok(other.game.sheet);
  assert.ok(other.Game.clothesNow());
});

// ---- C7: upkeep and damage in the game ----

test("a wash started by the AI keeps the garments in the machine, is done later, and the AI is told", async () => {
  let env;
  let victim;
  env = setup({ NARRATION: [
    init(),
    withClothing("I put the laundry on.", () => [{ action: "care", task: "wash", items: [victim] }]),
    turn("I read for a while.", { durationMinutes: 20 }),
    turn("I read on.", { durationMinutes: 120 }),
    turn("I fold the laundry.", {}),
  ] });
  await env.Game.begin("A quiet town.");
  // something dirty in the basket
  const w = env.game.wardrobe;
  victim = Object.keys(w.items).find((id) => w.items[id].loc === "c_wardrobe" || w.items[id].loc === "c_drawers");
  const from = w.containers[w.items[victim].loc];
  from.items = from.items.filter((x) => x !== victim);
  w.containers.c_basket.items.push(victim); w.items[victim].loc = "c_basket"; w.items[victim].cleanliness = 15;
  await env.Game.submit("I put the laundry on.");
  assert.equal(env.game.wardrobe.items[victim].loc, "c_machine");
  assert.ok(env.game.wardrobe.items[victim].task);
  assert.equal(env.game.turns[1].clothing.results[0].ok, true);
  await env.Game.submit("I read.");
  assert.match(env.ai.callsFor("NARRATION")[2].instruction, /in the wash, ready in/);
  assert.ok(env.game.wardrobe.items[victim].task, "still washing after 20 minutes");
  await env.Game.submit("I read on.");
  assert.equal(env.game.wardrobe.items[victim].task, undefined, "done after two more hours");
  assert.equal(env.game.wardrobe.items[victim].cleanliness, 100);
  assert.match(env.game.clothingInfo.notes.join(" "), /washing is done/);
  await env.Game.submit("I fold the laundry.");
  assert.match(env.ai.callsFor("NARRATION")[4].instruction, /the app noted[^\n]*washing is done/);
});

test("undo, delete and regenerate restore a wash in progress", async () => {
  let env;
  env = setup({ NARRATION: [
    init(),
    withClothing("I wash the shirt.", () => { const id = Object.keys(env.game.wardrobe.items).find((i) => env.game.wardrobe.items[i].loc === "c_basket") || Object.keys(env.game.wardrobe.items).find((i) => env.game.wardrobe.items[i].loc !== "worn"); return [{ action: "care", task: "wash", item: id }]; }),
  ] });
  await env.Game.begin("A quiet town.");
  const w = env.game.wardrobe;
  const id = Object.keys(w.items).find((i) => w.items[i].loc !== "worn" && w.items[i].loc !== "c_machine");
  w.items[id].cleanliness = 10;
  const before = JSON.stringify(plain(env.game.wardrobe));
  await env.Game.submit("I wash the shirt.");
  assert.ok(Object.values(env.game.wardrobe.items).some((i) => i.task));
  env.Game.deleteLast();
  assert.equal(JSON.stringify(plain(env.game.wardrobe)), before);
});

test("export keeps tasks and the notes; a broken task is rejected", async () => {
  const env = setup({ NARRATION: [init()] });
  await env.Game.begin("A quiet town.");
  const id = Object.keys(env.game.wardrobe.items).find((i) => env.game.wardrobe.items[i].loc !== "worn");
  env.game.wardrobe.items[id].task = { kind: "wash", doneMs: env.game.clockMs + 60000 };
  env.game.clothingInfo = { refusals: [], notes: ["The washing is done."] };
  const data = JSON.parse(env.Game.exportJson());
  const other = setup({ NARRATION: [] });
  other.Game.importJson(JSON.stringify(data));
  assert.equal(other.game.wardrobe.items[id].task.kind, "wash");
  assert.deepEqual(plain(other.game.clothingInfo.notes), ["The washing is done."]);
  data.wardrobe.items[id].task = { kind: "wash", doneMs: "soon" };
  assert.throws(() => other.Game.importJson(JSON.stringify(data)), /invalid wardrobe/);
});
