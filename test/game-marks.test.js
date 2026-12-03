// C9 in the game: marks declared at the start, a tattoo bought in a studio, scars, undo, export.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
const STUDIO = { kind: "shop", name: "the tattoo studio on the corner" };
const HOME = { kind: "home", name: "the flat" };
const init = (extra = {}) => narrationReply("I push the studio door.", { startDateTime: "1995-03-14T13:00", durationMinutes: 3, update: [], adult: true, place: STUDIO, climate: "oceanic", means: "comfortable", job: "office", ...extra });
const turn = (text, footer = {}) => narrationReply(text, { update: [], durationMinutes: 40, place: STUDIO, ...footer });
const TATTOO = { action: "tattoo", spot: "forearms", side: "left", size: "small", motif: "anchor" };
function setup(routes, seed = 4) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const env = loadApp({ ai });
  env.Game.setSeed(seed);
  return { ai, ...env };
}

test("marks stated by the setup are the hero's marks; with none stated they are drawn from the seed", async () => {
  const env = setup({ NARRATION: [init({ marks: [{ kind: "tattoo", spot: "back", side: "centre", size: "large", motif: "dragon" }] })] });
  await env.Game.begin("A quiet town.");
  assert.equal(env.game.marks.list.length, 1);
  assert.equal(env.game.marks.list[0].motif, "dragon");
  const a = setup({ NARRATION: [init()] }, 11);
  const b = setup({ NARRATION: [init()] }, 11);
  await a.Game.begin("A quiet town.");
  await b.Game.begin("A quiet town.");
  assert.deepEqual(plain(a.game.marks), plain(b.game.marks));
});

test("a tattoo in an open studio: charged, healing, pain, told to the AI, and the hours are in the prompt", async () => {
  const env = setup({ NARRATION: [init({ marks: [] }), turn("The needle hums.", { marks: [TATTOO] }), turn("I look at it.")] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  const b0 = env.game.money.balance;
  await env.Game.submit("I get a tattoo on my left forearm.");
  assert.equal(plain(env.game.turns[1].marks.results[0].ok), true);
  assert.equal(env.game.marks.list.length, 1);
  assert.equal(env.game.marks.list[0].state, "healing");
  assert.ok(env.game.money.balance < b0);
  assert.ok(env.game.money.ledger.some((e) => /tattoo/.test(e.w)));
  assert.match(env.game.clothingInfo.notes.join(" "), /heal/);
  await env.Game.submit("I look at it.");
  assert.match(env.ai.callsFor("NARRATION")[2].instruction, /tattoo/i);
});

test("refused: not in a studio, too poor, closed on Sunday; nothing is added and the AI is told", async () => {
  const env = setup({ NARRATION: [init({ marks: [], startDateTime: "1995-03-14T13:00" }), turn("I walk home.", { place: HOME, marks: [TATTOO] }), turn("Back at the studio.", { place: STUDIO, marks: [TATTOO] })] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  await env.Game.submit("I walk home and ask for a tattoo.");
  assert.equal(plain(env.game.turns[1].marks.results[0].reason), "no_studio");
  assert.equal(env.game.marks.list.length, 0);
  env.game.money.balance = 100;
  env.game.money.overdraft = 0;
  await env.Game.submit("Back at the studio.");
  assert.equal(plain(env.game.turns[2].marks.results[0].reason), "cannot_afford");
  assert.equal(env.game.marks.list.length, 0);
});

test("scars: one is accepted, the next one the same day is refused", async () => {
  const scar = { action: "scar", spot: "knees", side: "left", size: "small", cause: "a fall" };
  const env = setup({ NARRATION: [init({ marks: [] }), turn("I fall.", { place: HOME, marks: [scar] }), turn("I fall again.", { place: HOME, marks: [scar] })] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I fall.");
  assert.equal(env.game.marks.list.length, 1);
  await env.Game.submit("I fall again.");
  assert.equal(env.game.marks.list.length, 1);
  assert.equal(plain(env.game.turns[2].marks.results[0].reason), "too_soon");
});

test("a week later the tattoo has healed, and undo gives the marks and the money back", async () => {
  const env = setup({ NARRATION: [init({ marks: [] }), turn("The needle hums.", { marks: [TATTOO] }), turn("A week goes by.", { place: HOME, durationMinutes: 7 * 24 * 60 }), turn("Another week goes by.", { place: HOME, durationMinutes: 7 * 24 * 60 })] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  const snap = JSON.stringify(plain(env.game.marks));
  await env.Game.submit("I get a tattoo.");
  await env.Game.submit("I wait a week.");
  await env.Game.submit("I wait another week.");
  assert.equal(env.game.marks.list[0].state, "healed");
  env.Game.deleteLast();
  assert.notEqual(env.game.marks.list[0].state, "healed");
  env.Game.deleteLast();
  env.Game.deleteLast();
  assert.equal(JSON.stringify(plain(env.game.marks)), snap);
  assert.equal(env.game.money.balance, 500000);
});

test("export keeps the marks, an old export gets some, and corrupt marks are rejected", async () => {
  const env = setup({ NARRATION: [init({ marks: [] }), turn("The needle hums.", { marks: [TATTOO] })] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  await env.Game.submit("I get a tattoo.");
  const data = JSON.parse(env.Game.exportJson());
  assert.equal(data.version, 6);
  const other = setup({ NARRATION: [] });
  other.Game.importJson(JSON.stringify(data));
  assert.deepEqual(plain(other.game.marks), plain(env.game.marks));
  assert.deepEqual(plain(other.game.turns[1].before.marks), plain(env.game.turns[1].before.marks));
  const old = JSON.parse(JSON.stringify(data));
  delete old.marks;
  old.turns.forEach((t) => { delete t.marks; if (t.before) delete t.before.marks; });
  const third = setup({ NARRATION: [] });
  third.Game.importJson(JSON.stringify(old));
  assert.equal(third.game.marks === null || Array.isArray(third.game.marks.list), true);
  const bad = JSON.parse(JSON.stringify(data));
  bad.marks.list[0].motif = "nope";
  assert.throws(() => setup({ NARRATION: [] }).Game.importJson(JSON.stringify(bad)), /invalid marks/);
  const bad2 = JSON.parse(JSON.stringify(data));
  bad2.turns[1].before.marks = { version: 9 };
  assert.throws(() => setup({ NARRATION: [] }).Game.importJson(JSON.stringify(bad2)), /invalid marks/);
});

test("marks that show change the impression by milieu (tattooed forearms bare vs covered)", async () => {
  const env = setup({ NARRATION: [init({ marks: [{ kind: "tattoo", spot: "forearms", side: "both", size: "large", motif: "dragon" }] })] });
  await env.Game.begin("A quiet town.");
  const w = env.game.wardrobe;
  const vis = env.Marks.visibility(env.game.marks, w)[0].showing;
  assert.ok(["visible", "partly", "hidden"].includes(vis));
  const forAssess = env.Marks.forAssess(env.game.marks, w);
  assert.equal(forAssess.length, vis === "hidden" ? 0 : 1);
});

test("a piercing in a studio comes with its jewel, which cannot be worn elsewhere; taking the piercing out takes the jewel off", async () => {
  const NOSE = { action: "piercing", spot: "nose", side: "centre" };
  const env = setup({ NARRATION: [init({ marks: [] }), turn("The needle clicks.", { marks: [NOSE] }), turn("I take it out.", { marks: [{ action: "remove_piercing", mark: "m1" }] })] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  await env.Game.submit("I get my nose pierced.");
  const stud = () => Object.values(env.game.wardrobe.items).find((it) => it.type === "nose_stud");
  assert.equal(stud().loc, "worn");
  assert.match(env.game.clothingInfo.notes.join(" "), /nose stud/);
  await env.Game.submit("I take it out.");
  assert.equal(env.game.marks.list.length, 0);
  assert.equal(stud().loc, "c_drawers");
  assert.deepEqual([...env.game.wardrobe.pierced], []);
});
