// P2: money inside the game: first footer, prompt, purchases, flows, undo, export / import, dry cleaning costs.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const echoBible = (instruction) => /^SECTION: (\w+)/m.exec(instruction)[1].toUpperCase() + ": ok";
const init = (extra = {}) => narrationReply("I wake up.", { startDateTime: "1995-03-14T08:42", durationMinutes: 3, update: [], adult: true, place: { kind: "home", name: "the bedroom" }, climate: "oceanic", means: "modest", job: "office", currency: "£", ...extra });
const turn = (text, footer) => narrationReply(text, { update: [], durationMinutes: 5, ...footer });
function setup(routes, seed = 4) {
  const ai = createFakeAI({ BIBLE_UPDATE: echoBible, ...routes });
  const env = loadApp({ ai });
  env.Game.setSeed(seed);
  return { ai, ...env };
}

test("the first turn creates the money from the setting: currency, means and job; the AI sees the balance, the prices and the rules", async () => {
  const env = setup({ NARRATION: [init(), turn("I look around.", {})] });
  await env.Game.begin("A quiet town.");
  assert.ok(env.game.money);
  assert.equal(env.game.money.currency, "£");
  assert.equal(env.game.money.means, "modest");
  assert.match(env.ai.callsFor("NARRATION")[0].instruction, /"currency"/);
  await env.Game.submit("I look around.");
  const prompt = env.ai.callsFor("NARRATION")[1].instruction;
  assert.match(prompt, /# Money/);
  assert.match(prompt, /The hero has about £/);
  assert.match(prompt, /Usual prices here/);
  assert.match(prompt, /"money": \[/);
});

test("purchases reported by the AI are debited at the app's price; the ledger and the turn keep them", async () => {
  const env = setup({ NARRATION: [init(), turn("I buy a coffee.", { money: [{ type: "spend", kind: "coffee", what: "a coffee" }, { type: "earn", kind: "found", size: "small" }] })] });
  await env.Game.begin("A quiet town.");
  const b0 = env.game.money.balance;
  const price = env.Money.price(env.game.money, "coffee", "medium");
  const found = env.Money.earning(env.game.money, "found", "small");
  await env.Game.submit("I buy a coffee.");
  assert.equal(env.game.money.balance, b0 - price + found);
  assert.equal(env.game.turns[1].money.entries.length, 2);
  assert.equal(env.game.money.ledger[env.game.money.ledger.length - 2].w, "a coffee");
});

test("an unaffordable purchase is refused and told at the next turn; the balance is untouched", async () => {
  const env = setup({ NARRATION: [init(), turn("I order a feast.", { money: [{ type: "spend", kind: "meal_fancy", size: "large", what: "a feast" }] }), turn("I leave.", {})] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 500; env.game.money.overdraft = 0;
  await env.Game.submit("I order a feast.");
  assert.equal(env.game.money.balance, 500);
  assert.equal(env.game.turns[1].money.refusals.length, 1);
  await env.Game.submit("I leave.");
  assert.match(env.ai.callsFor("NARRATION")[2].instruction, /could not pay for a feast/);
});

test("days pass: pay, rent, bills and food are booked by the app; a long wait is processed", async () => {
  const week = { durationMinutes: 60 * 24 * 7 };
  const env = setup({ NARRATION: [init({ startDateTime: "1995-03-24T08:42" }), turn("I wait.", week), turn("I wait.", week), turn("I wait.", week)] });
  await env.Game.begin("A quiet town.");
  const n0 = env.game.money.ledger.length;
  for (let i = 0; i < 3; i++) await env.Game.submit("I wait.");
  const kinds = env.game.turns.flatMap((t) => (t.money ? t.money.entries.map((e) => e.k) : []));
  assert.ok(kinds.includes("pay") && kinds.includes("rent") && kinds.includes("bills") && kinds.includes("living"));
  assert.ok(env.game.money.ledger.length > n0);
});

test("a fall to nearly broke gives the hero a worry", async () => {
  const env = setup({ NARRATION: [init({ startDateTime: "1995-03-08T08:42" }), turn("I wait.", { durationMinutes: 60 * 24 * 5 })] });
  await env.Game.begin("A quiet town.");
  env.game.money.balance = 20000; env.game.money.income = 0; env.game.money.bills = 19000; // the bills of the 10th take nearly everything
  env.game.money.living = 0; env.game.money.rent = 0;
  await env.Game.submit("I wait.");
  assert.ok(env.game.turns[1].money.events.some((e) => e.type === "worry"));
  assert.ok(env.game.turns[1].money.balance < 5000);
});

test("undo, delete and regenerate restore the money", async () => {
  const env = setup({ NARRATION: [init(), turn("I buy a coffee.", { money: [{ type: "spend", kind: "coffee" }] })] });
  await env.Game.begin("A quiet town.");
  const before = JSON.stringify(plain(env.game.money));
  await env.Game.submit("I buy a coffee.");
  assert.notEqual(JSON.stringify(plain(env.game.money)), before);
  assert.equal(JSON.stringify(plain(env.game.turns[1].before.money)), before);
  env.Game.deleteLast();
  assert.equal(JSON.stringify(plain(env.game.money)), before);
});

test("same seed and same script give the same money", async () => {
  const run = async () => {
    const env = setup({ NARRATION: [init(), turn("I buy.", { money: [{ type: "spend", kind: "meal" }], durationMinutes: 60 * 24 * 9 })] }, 77);
    await env.Game.begin("A quiet town.");
    await env.Game.submit("I buy.");
    return JSON.stringify(plain(env.game.money));
  };
  assert.equal(await run(), await run());
});

test("export keeps the money; old exports get a default; a corrupt one is rejected", async () => {
  const env = setup({ NARRATION: [init(), turn("I buy a coffee.", { money: [{ type: "spend", kind: "coffee" }] })] });
  await env.Game.begin("A quiet town.");
  await env.Game.submit("I buy a coffee.");
  const data = JSON.parse(env.Game.exportJson());
  assert.equal(data.version, 5);
  assert.ok(data.money && data.turns[1].before.money && data.turns[1].money);
  const other = setup({ NARRATION: [] });
  other.Game.importJson(JSON.stringify(data));
  assert.deepEqual(plain(other.game.money), plain(env.game.money));
  const old = JSON.parse(JSON.stringify(data));
  old.version = 4; delete old.money; delete old.moneyInfo;
  for (const t of old.turns) { delete t.money; delete t.before.money; delete t.before.moneyInfo; }
  other.Game.importJson(JSON.stringify(old));
  assert.ok(other.game.money && Number.isInteger(other.game.money.balance));
  const bad = JSON.parse(JSON.stringify(data));
  bad.money.balance = "a lot";
  assert.throws(() => other.Game.importJson(JSON.stringify(bad)), /invalid money/);
});

test("dry cleaning is paid with the hero's money, and refused when the hero cannot afford it", async () => {
  let env;
  let item;
  env = setup({ NARRATION: [
    init({ place: { kind: "shop", name: "the dry cleaner" } }),
    () => narrationReply("I hand over the coat.", { update: [], durationMinutes: 5, clothing: [{ action: "care", task: "dry_clean", items: [item] }] }),
    () => narrationReply("I hand over another.", { update: [], durationMinutes: 5, clothing: [{ action: "care", task: "dry_clean", items: [item] }] }),
  ] });
  await env.Game.begin("A quiet town.");
  // a coat in the here-container of the shop, within reach
  const w = env.game.wardrobe;
  item = Object.keys(w.items).find((id) => w.items[id].loc !== "worn" && w.items[id].loc !== "c_bag");
  const from = w.containers[w.items[item].loc];
  from.items = from.items.filter((x) => x !== item);
  const key = "c_here:shop:the dry cleaner";
  w.containers[key] = { id: key, name: "counter", type: "floor", capacity: 9, access: 1, place: "shop:the dry cleaner", items: [item] };
  w.items[item].loc = key;
  env.game.money.balance = 100000;
  const b0 = env.game.money.balance;
  await env.Game.submit("I hand over the coat.");
  assert.equal(env.game.turns[1].clothing.results[0].ok, true);
  assert.ok(env.game.money.balance < b0);
  assert.ok(env.game.money.ledger.some((e) => e.k === "clothes_care"));
  // broke: refused
  const w2 = env.game.wardrobe;
  const other = Object.keys(w2.items).find((id) => w2.items[id].loc !== "worn" && !w2.items[id].task);
  w2.containers[w2.items[other].loc].items = w2.containers[w2.items[other].loc].items.filter((x) => x !== other);
  w2.containers[key].items.push(other); w2.items[other].loc = key;
  item = other;
  env.game.money.balance = 0; env.game.money.overdraft = 0;
  await env.Game.submit("I hand over another.");
  assert.equal(env.game.turns[2].clothing.results[0].ok, false);
  assert.equal(env.game.turns[2].clothing.results[0].reason, "cannot_afford");
  assert.equal(env.game.money.balance, 0);
});
