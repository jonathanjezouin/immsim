// C8 in the game: shops in the prompt, buying with the hero's money, the stock of the day, undo, export.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
const SHOP = { kind: "shop", name: "the clothes shop on the high street" };
const init = (extra = {}) => narrationReply("I step into the shop.", { startDateTime: "1995-03-14T11:00", durationMinutes: 3, update: [], adult: true, place: SHOP, climate: "oceanic", means: "comfortable", job: "office", currency: "£", ...extra });
const turn = (text, footer) => narrationReply(text, { update: [], durationMinutes: 10, place: SHOP, ...footer });
function setup(routes, seed = 4) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const env = loadApp({ ai });
  env.Game.setSeed(seed);
  return { ai, ...env };
}

test("in a clothes shop the AI is shown the stock with skus and prices; elsewhere it is not", async () => {
  const env = setup({ NARRATION: [init(), turn("I look at the rails.", {}), turn("I go home.", { place: { kind: "home", name: "the flat" } }), turn("I rest.", {})] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I look at the rails.");
  const p1 = env.ai.callsFor("NARRATION")[1].instruction;
  assert.match(p1, /This is a clothes shop \(open until 18:30\)/);
  assert.match(p1, /For sale[^\n]*\[s1\][^\n]*£/);
  await env.Game.submit("I go home.");
  await env.Game.submit("I rest.");
  assert.doesNotMatch(env.ai.callsFor("NARRATION")[3].instruction, /For sale/);
});

test("buying: the money is debited, the garment is in the shopping bag, and the sku is gone the next turn", async () => {
  let env;
  let sku;
  env = setup({ NARRATION: [
    init(),
    (p) => { sku = /\[(s\d+)\]/.exec(p.split("\n").find((l) => l.startsWith("For sale")))[1]; return narrationReply("I buy it.", { update: [], durationMinutes: 10, place: SHOP, clothing: [{ action: "try", sku }, { action: "buy", sku }] }); },
    turn("I look again.", {}),
  ] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  const w0 = Object.keys(env.game.wardrobe.items).length;
  const b0 = env.game.money.balance;
  await env.Game.submit("I try it and buy it.");
  const r = env.game.turns[1].clothing.results;
  assert.deepEqual(plain(r.map((x) => x.ok)), [true, true]);
  assert.equal(Object.keys(env.game.wardrobe.items).length, w0 + 1);
  assert.ok(env.game.money.balance < b0);
  assert.ok(env.game.money.ledger.some((e) => e.k === "clothes" && /bought/.test(e.w)));
  assert.equal(env.game.wardrobe.containers.c_shopping.items.length, 1);
  assert.match(env.game.clothingInfo.notes.join(" "), /fits|snug|too small|loose|too big/);
  await env.Game.submit("I look again.");
  const prompt = env.ai.callsFor("NARRATION")[2].instruction;
  assert.doesNotMatch(prompt.split("\n").find((l) => l.startsWith("For sale")), new RegExp("\\[" + sku + "\\]"));
  assert.match(prompt, /shopping bag \(c_shopping\)/);
  assert.deepEqual(plain(env.game.shops.log[Object.keys(env.game.shops.log)[0]]), [sku]);
});

test("a purchase the hero cannot afford is refused, told next turn, and nothing is bought", async () => {
  let env;
  env = setup({ NARRATION: [
    init(),
    () => narrationReply("I take it to the till.", { update: [], durationMinutes: 10, place: SHOP, clothing: [{ action: "buy", sku: "s1" }] }),
    turn("I put it back.", {}),
  ] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 1; env.game.money.overdraft = 0;
  await env.Game.submit("I take it to the till.");
  assert.equal(env.game.turns[1].clothing.results[0].reason, "cannot_afford");
  assert.equal(env.game.wardrobe.containers.c_shopping.items.length, 0);
  assert.equal(env.game.money.balance, 1);
  await env.Game.submit("I put it back.");
  assert.match(env.ai.callsFor("NARRATION")[2].instruction, /could not afford/);
});

test("undo and export: the stock log and the bag come back; a corrupt shop log is cleaned", async () => {
  const env = setup({ NARRATION: [init(), () => narrationReply("Bought.", { update: [], durationMinutes: 10, place: SHOP, clothing: [{ action: "buy", sku: "s1" }] })] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  const before = JSON.stringify(plain(env.game.shops));
  await env.Game.submit("I buy.");
  assert.ok(env.game.shops && Object.keys(env.game.shops.log).length === 1);
  const data = JSON.parse(env.Game.exportJson());
  const other = setup({ NARRATION: [] });
  data.shops.log["x|1"] = ["s1", "evil", 5];
  other.Game.importJson(JSON.stringify(data));
  assert.deepEqual(plain(other.game.shops.log["x|1"]), ["s1"]);
  assert.equal(other.game.wardrobe.containers.c_shopping.items.length, 1);
  env.Game.deleteLast();
  assert.equal(JSON.stringify(plain(env.game.shops)), before);
  assert.equal(env.game.wardrobe.containers.c_shopping.items.length, 0);
});

test("the stock of the shop is the same when the hero comes back the same day, and the closed shop sells nothing", async () => {
  const env = setup({ NARRATION: [init(), turn("I look.", {}), turn("I look again.", {}), turn("I wait for the evening.", { durationMinutes: 8 * 60 }), turn("I try the door.", { clothing: [{ action: "buy", sku: "s1" }] })] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I look.");
  await env.Game.submit("I look again.");
  const lines = env.ai.callsFor("NARRATION").slice(1, 3).map((c) => c.instruction.split("\n").find((l) => l.startsWith("For sale")));
  assert.equal(lines[0], lines[1]);
  await env.Game.submit("I wait.");
  env.game.money.balance = 500000;
  await env.Game.submit("I try the door.");
  assert.match(env.ai.callsFor("NARRATION")[4].instruction, /closed/);
  assert.equal(env.game.turns[4].clothing.results[0].reason, "closed");
});
