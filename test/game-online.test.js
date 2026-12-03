// C8b: ordering clothes from home (online since 2000, catalogue from 1950), delivery days later, the fee, undo and export.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
const HOME = { kind: "home", name: "the flat" };
const init = (year = 2024, extra = {}) => narrationReply("Evening at the flat.", { startDateTime: `${year}-03-14T20:00`, durationMinutes: 3, update: [], adult: true, place: HOME, climate: "oceanic", means: "comfortable", job: "office", ...extra });
const turn = (text, footer = {}) => narrationReply(text, { update: [], durationMinutes: 20, place: HOME, ...footer });
const ORDER = { action: "order", sku: "s1" };
function setup(routes, seed = 4) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const env = loadApp({ ai });
  env.Game.setSeed(seed);
  return { ai, ...env };
}
const prompt = (env, i) => env.ai.callsFor("NARRATION")[i].instruction;

test("the offers are shown only when the player talks about ordering, and the parcels on the way always", async () => {
  const env = setup({ NARRATION: [init(), turn("I scroll."), turn("I order it.", { clothing: [ORDER] }), turn("I wait.")] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I look at the sofa.");
  assert.doesNotMatch(prompt(env, 1), /Available to order/);
  env.game.money.balance = 500000;
  await env.Game.submit("I browse the online shop for something to wear.");
  assert.match(prompt(env, 2), /Available to order[^\n]*\[s1\]/);
  assert.match(prompt(env, 2), /cannot be tried on; delivery fee/);
  await env.Game.submit("I wait.");
  assert.match(prompt(env, 3), /Parcels on the way[^\n]*due in about \d days?/);
});

test("ordering: debited with the delivery fee, nothing in the wardrobe yet, the parcel arrives days later at the door", async () => {
  let label;
  const env = setup({ NARRATION: [init(), turn("I order it.", { clothing: [ORDER] }), turn("A few days go by.", { durationMinutes: 6 * 24 * 60 }), turn("I open the door.")] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  const items0 = Object.keys(env.game.wardrobe.items).length;
  const b0 = env.game.money.balance;
  await env.Game.submit("I order a garment online.");
  const r = env.game.turns[1].clothing.results[0];
  assert.equal(plain(r.ok), true);
  assert.ok(b0 - env.game.money.balance >= r.cents - 1, "the price and the fee are debited");
  assert.equal(Object.keys(env.game.wardrobe.items).length, items0);
  assert.equal(env.game.orders.length, 1);
  label = env.game.orders[0].label;
  assert.ok(env.game.money.ledger.some((e) => /ordered/.test(e.w)));
  await env.Game.submit("I wait a few days.");
  assert.equal(env.game.orders.length, 0);
  assert.equal(Object.keys(env.game.wardrobe.items).length, items0 + 1);
  assert.equal(env.game.wardrobe.containers.c_parcel.items.length, 1);
  assert.match(env.game.clothingInfo.notes.join(" "), /A parcel arrived/);
  await env.Game.submit("I open the door.");
  assert.match(prompt(env, 3), /parcels by the door/);
  assert.ok(label);
});

test("what cannot be ordered: too poor, the same sku twice in a day, no online before 1950", async () => {
  const env = setup({ NARRATION: [init(), turn("Too dear.", { clothing: [ORDER] }), turn("Twice.", { clothing: [ORDER, ORDER] })] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 50;
  env.game.money.overdraft = 0;
  await env.Game.submit("I order it online.");
  assert.equal(plain(env.game.turns[1].clothing.results[0].reason), "cannot_afford");
  assert.equal(env.game.orders.length, 0);
  env.game.money.balance = 500000;
  await env.Game.submit("I order it online twice.");
  assert.deepEqual(plain(env.game.turns[2].clothing.results.map((x) => x.ok)), [true, false]);
  assert.equal(env.game.orders.length, 1);
  const old = setup({ NARRATION: [init(1930), turn("No such thing.", { clothing: [ORDER] })] });
  await old.Game.begin("A quiet town.");
  await old.Game.submit("I order a coat from a catalogue.");
  assert.equal(plain(old.game.turns[1].clothing.results[0].reason), "no_online");
  assert.doesNotMatch(prompt(old, 1), /Available to order/);
});

test("before 2000 it is a mail-order catalogue: slower, and the prompt says so", async () => {
  const env = setup({ NARRATION: [init(1975), turn("I leaf through it."), turn("I send the form.", { clothing: [ORDER] })] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  await env.Game.submit("I browse the mail-order catalogue.");
  assert.match(prompt(env, 1), /mail-order catalogue[^\n]*arrives in 7 to 14 days/);
  await env.Game.submit("I send the order form.");
  const days = (env.game.orders[0].arriveMs - env.game.orders[0].placedMs) / 86400000;
  assert.ok(days >= 6 && days <= 15, "days: " + days);
});

test("fees: free over the threshold, a fee under it, scaled by the era", () => {
  const { Shop } = loadApp();
  assert.ok(Shop.deliveryFee("online", 1000, 2024) > 0);
  assert.equal(Shop.deliveryFee("online", 100000, 2024), 0);
  assert.ok(Shop.deliveryFee("online", 1000, 1990) === 0 || Shop.deliveryFee("catalogue", 1000, 1975) > 0);
  assert.equal(Shop.onlineMode(2024), "online");
  assert.equal(Shop.onlineMode(1975), "catalogue");
  assert.equal(Shop.onlineMode(1930), null);
});

test("undo restores the order and the money; export keeps the parcels; a corrupt order is dropped", async () => {
  const env = setup({ NARRATION: [init(), turn("I order it.", { clothing: [ORDER] })] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500000;
  await env.Game.submit("I order online.");
  assert.equal(env.game.orders.length, 1);
  const data = JSON.parse(env.Game.exportJson());
  const other = setup({ NARRATION: [] });
  other.Game.importJson(JSON.stringify(data));
  assert.equal(other.game.orders.length, 1);
  assert.equal(other.game.orders[0].label, env.game.orders[0].label);
  const bad = JSON.parse(JSON.stringify(data));
  bad.orders.push({ id: "x", sku: "s9", label: "evil", cents: "lots", placedMs: 1, arriveMs: 2, mode: "online", item: { type: "tshirt" } });
  bad.orders.push({ id: "y", sku: "s9", label: "evil", cents: 5, placedMs: 1, arriveMs: 2, mode: "teleport", item: { type: "tshirt" } });
  const third = setup({ NARRATION: [] });
  third.Game.importJson(JSON.stringify(bad));
  assert.equal(third.game.orders.length, 1);
  env.Game.deleteLast();
  assert.equal(env.game.orders.length, 0);
  assert.equal(env.game.money.balance, 500000);
});
