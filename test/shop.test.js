// C8: shops, buying, trying on, selling, tailor and cobbler.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Rng, Clothing, ClothingCare, ClothingProtocol, ClothingWear, Shop, Money, CLOTHING_SHOPS, CLOTHING_TYPE_BY_ID } = app;

const SHOP = { kind: "shop", name: "the clothes shop on the high street" };
const TUE = Date.UTC(1995, 2, 14, 11, 0); // Tuesday 11:00
const SUN = Date.UTC(1995, 2, 12, 11, 0); // Sunday 11:00 in 1995
function wardrobe(seed = 3) {
  return ClothingCare.ensureContainers(Clothing.startingWardrobe(Rng.create(seed), { year: 1995, means: "comfortable", job: "office", physique: { age: 30, build: "average", presentation: "mixed" } }));
}
const stockOf = (kind, w, over = {}) => Shop.stock(kind, { seed: 5, place: SHOP, clockMs: TUE, year: 1995, physique: w.physique, job: "office", means: "comfortable", ...over });
const shopCtx = (kind, w, offers, extra = {}) => ({ kind, offers, year: 1995, buys: !!CLOTHING_SHOPS[kind].buys, isOpen: (ms) => Shop.hours(kind, ms, 1995).open, ...extra });
const act = (raw) => ClothingProtocol.parseActions(raw).actions;

test("a place is a shop by the words of its name; other places sell nothing", () => {
  const k = (name, kind = "shop") => Shop.kindFor({ kind, name });
  assert.equal(k("the clothes shop on the high street"), "chain");
  assert.equal(k("a second-hand shop"), "second_hand");
  assert.equal(k("Oxfam"), "second_hand");
  assert.equal(k("the department store"), "department");
  assert.equal(k("a little boutique"), "boutique");
  assert.equal(k("the shoe shop"), "shoes");
  assert.equal(k("the tailor"), "tailor");
  assert.equal(k("the cobbler under the bridge"), "cobbler");
  assert.equal(k("the Saturday market", "street"), "market");
  assert.equal(k("the bakery"), null);
  assert.equal(k("the clothes shop", "home"), null);
  assert.equal(Shop.kindFor(null), null);
});

test("hours: weekdays, Saturday, Sunday depends on the era, markets and craftsmen", () => {
  assert.equal(Shop.hours("chain", TUE, 1995).open, true);
  assert.equal(Shop.hours("chain", Date.UTC(1995, 2, 14, 7, 0), 1995).open, false);
  assert.equal(Shop.hours("chain", Date.UTC(1995, 2, 14, 19, 0), 1995).open, false);
  assert.equal(Shop.hours("chain", SUN, 1995).open, true);
  assert.equal(Shop.hours("chain", SUN, 1985).open, false);
  assert.equal(Shop.hours("boutique", SUN, 1995).open, false);
  assert.equal(Shop.hours("second_hand", Date.UTC(1995, 2, 13, 11, 0), 1995).open, false); // Monday closed
  assert.equal(Shop.hours("tailor", Date.UTC(1995, 2, 18, 11, 0), 1995).open, true); // Saturday morning
  assert.equal(Shop.hours("tailor", Date.UTC(1995, 2, 18, 14, 0), 1995).open, false);
  assert.equal(Shop.hours("market", Date.UTC(1995, 2, 15, 10, 0), 1995).open, true); // Wednesday
  assert.equal(Shop.hours("market", TUE, 1995).open, false);
  assert.match(Shop.hoursWords("chain", TUE, 1995), /open until 18:30/);
  assert.match(Shop.hoursWords("chain", Date.UTC(1995, 2, 14, 7, 0), 1995), /closed until 9:00/);
});

test("stock: deterministic for a shop and a day, different on another day or in another shop, fits the shop", () => {
  const w = wardrobe();
  const a = stockOf("chain", w);
  assert.deepEqual(plain(a), plain(stockOf("chain", w)));
  assert.notDeepEqual(plain(a.map((o) => o.item.type)), plain(stockOf("chain", w, { clockMs: TUE + 86400000 }).map((o) => o.item.type)));
  assert.equal(a.length, CLOTHING_SHOPS.chain.size);
  assert.deepEqual(plain(a.map((o) => o.sku).sort()), plain(Array.from({ length: a.length }, (_, i) => "s" + (i + 1)).sort()));
  for (const o of a) { assert.ok(Object.keys(CLOTHING_SHOPS.chain.tiers).includes(o.item.tier)); assert.equal(o.item.defects.length, 0); assert.ok(o.cents > 0); assert.equal(Clothing.wearLevel(o.item), "new"); }
  const shoes = stockOf("shoes", w);
  assert.ok(shoes.every((o) => ["shoes", "socks"].includes(CLOTHING_TYPE_BY_ID[o.item.type].family)));
  const boutique = stockOf("boutique", w);
  const chainAvg = a.reduce((x, o) => x + o.cents, 0) / a.length;
  assert.ok(boutique.reduce((x, o) => x + o.cents, 0) / boutique.length > chainAvg);
  const sh = stockOf("second_hand", w);
  assert.ok(sh.every((o) => o.item.origin === "second_hand"));
  assert.equal(Shop.stock("tailor", { seed: 1, place: SHOP, clockMs: TUE, year: 1995, physique: w.physique }).length, 0);
  // the era limits what exists: no item before its time
  const old = Shop.stock("chain", { seed: 5, place: SHOP, clockMs: Date.UTC(1925, 2, 14, 11), year: 1925, physique: w.physique, job: "none" });
  assert.ok(old.every((o) => CLOTHING_TYPE_BY_ID[o.item.type].from <= 1925));
});

test("prices follow the era and the shop; cents are integers", () => {
  const w = wardrobe();
  const now = Shop.stock("chain", { seed: 5, place: SHOP, clockMs: Date.UTC(2024, 2, 14, 11), year: 2024, physique: w.physique, job: "office" });
  const then = Shop.stock("chain", { seed: 5, place: SHOP, clockMs: Date.UTC(1962, 2, 14, 11), year: 1962, physique: w.physique, job: "office" });
  const avg = (l) => l.reduce((x, o) => x + o.cents, 0) / l.length;
  assert.ok(avg(now) > avg(then) * 4);
  for (const o of now) assert.ok(Number.isInteger(o.cents));
});

test("buy: the garment goes into the shopping bag, the money is asked for, the sku is not sold twice", () => {
  const w = wardrobe();
  const offers = stockOf("chain", w);
  const o = offers[0];
  const r = ClothingProtocol.applyActions(w, act([{ action: "buy", sku: o.sku }]), { place: SHOP, clockMs: TUE, shop: shopCtx("chain", w, offers), budgetCents: 1e6, era: 1 });
  assert.equal(r.results[0].ok, true);
  assert.deepEqual(plain(r.bought), [o.sku]);
  assert.deepEqual(plain(r.charges.map((c) => c.cents)), [o.cents]);
  const id = r.results[0].item;
  assert.equal(r.state.items[id].loc, "c_shopping");
  assert.equal(Clothing.check(r.state).length, 0);
  assert.equal(ClothingWear.reachable(r.state, r.state.containers.c_shopping, { kind: "home", name: "x" }), true); // carried everywhere
  assert.equal(ClothingWear.reachable(r.state, r.state.containers.c_shopping, SHOP), true);
  // twice in one turn: the second is refused
  const twice = ClothingProtocol.applyActions(w, act([{ action: "buy", sku: o.sku }, { action: "buy", sku: o.sku }]), { place: SHOP, clockMs: TUE, shop: shopCtx("chain", w, offers), budgetCents: 1e6, era: 1 });
  assert.deepEqual(plain(twice.results.map((x) => x.ok)), [true, false]);
  // and on the next visit the same sku is already gone (sold list)
  const sold = ClothingProtocol.applyActions(w, act([{ action: "buy", sku: o.sku }]), { place: SHOP, clockMs: TUE, shop: shopCtx("chain", w, offers.filter((x) => x.sku !== o.sku), { sold: [o.sku] }), budgetCents: 1e6, era: 1 });
  assert.equal(sold.results[0].reason, "sold");
});

test("buy and wear: the new garment is put on at once when the slot is free", () => {
  let w = wardrobe();
  const offers = stockOf("chain", w);
  const o = offers.find((x) => { const t = CLOTHING_TYPE_BY_ID[x.item.type]; return t.family === "top" && t.occupies.length === 1; });
  // strip the slot first
  const occupant = w.worn[CLOTHING_TYPE_BY_ID[o.item.type].occupies[0]];
  w = ClothingWear.remove(w, occupant, { place: SHOP, auto: true }).state;
  const r = ClothingProtocol.applyActions(w, act([{ action: "buy", sku: o.sku, wear: true }]), { place: SHOP, clockMs: TUE, shop: shopCtx("chain", w, offers), budgetCents: 1e6, era: 1 });
  assert.equal(r.results[0].ok, true);
  assert.equal(r.results[0].worn, true);
  assert.equal(r.state.items[r.results[0].item].loc, "worn");
});

test("buy refusals: closed, not in a shop, cannot afford, unknown sku, bag full", () => {
  const w = wardrobe();
  const offers = stockOf("chain", w);
  const run = (raw, extra) => ClothingProtocol.applyActions(w, act(raw), { place: SHOP, clockMs: TUE, shop: shopCtx("chain", w, offers), budgetCents: 1e6, era: 1, ...extra });
  assert.equal(run([{ action: "buy", sku: "s1" }], { clockMs: SUN - 5 * 3600000 }).results[0].reason, "closed");
  assert.equal(run([{ action: "buy", sku: "s1" }], { shop: null }).results[0].reason, "no_shop");
  assert.equal(run([{ action: "buy", sku: "s1" }], { budgetCents: 5 }).results[0].reason, "cannot_afford");
  assert.equal(run([{ action: "buy", sku: "s99" }]).results[0].reason, "unknown_sku");
  const full = JSON.parse(JSON.stringify(w));
  full.containers.c_shopping.capacity = 0;
  assert.equal(ClothingProtocol.applyActions(full, act([{ action: "buy", sku: "s1" }]), { place: SHOP, clockMs: TUE, shop: shopCtx("chain", w, offers), budgetCents: 1e6, era: 1 }).results[0].reason, "full");
  // the money spent in one call counts for the next purchase
  const two = run([{ action: "buy", sku: "s1" }, { action: "buy", sku: "s2" }], { budgetCents: offers.find((o) => o.sku === "s1").cents + 1 });
  assert.deepEqual(plain(two.results.map((x) => x.ok)), [true, false]);
  assert.match(ClothingProtocol.refusalsToPrompt(w, two.refusals).join(" "), /could not afford/);
  assert.match(ClothingProtocol.refusalsToPrompt(w, run([{ action: "buy", sku: "s1" }], { shop: null }).refusals).join(" "), /not in a clothes shop/);
});

test("try on: tells how it fits, takes a few minutes, costs nothing", () => {
  const w = wardrobe();
  const offers = stockOf("chain", w);
  const r = ClothingProtocol.applyActions(w, act([{ action: "try", sku: "s2" }]), { place: SHOP, clockMs: TUE, shop: shopCtx("chain", w, offers), budgetCents: 0, era: 1 });
  assert.equal(r.results[0].ok, true);
  assert.equal(r.charges.length, 0);
  assert.match(r.notes[0], /fits|snug|too small|loose|too big/);
  assert.ok(r.minutes >= 4);
  assert.equal(r.state, w);
});

test("sell and donate: only where the shop buys; value follows condition; the garment is gone", () => {
  const w = wardrobe();
  const id = Object.keys(w.items).find((i) => w.items[i].loc === "c_drawers");
  w.containers.c_drawers.items = w.containers.c_drawers.items.filter((x) => x !== id);
  w.containers.c_shopping.items.push(id); w.items[id].loc = "c_shopping"; // brought along in a bag
  const shop = shopCtx("second_hand", w, []);
  const sold = ClothingProtocol.applyActions(w, act([{ action: "sell", item: id }]), { place: SHOP, clockMs: TUE, shop, budgetCents: 0, era: 1 });
  assert.equal(sold.results[0].ok, true, sold.results[0].reason);
  assert.equal(sold.state.items[id], undefined);
  assert.ok(sold.charges[0].cents < 0);
  assert.equal(Clothing.check(sold.state).length, 0);
  const worse = JSON.parse(JSON.stringify(w)); worse.items[id].cleanliness = 10; worse.items[id].defects = ["loose_thread"];
  assert.ok(Shop.sellValue(worse.items[id], 1995) < Shop.sellValue(w.items[id], 1995));
  assert.equal(ClothingProtocol.applyActions(w, act([{ action: "sell", item: id }]), { place: SHOP, clockMs: TUE, shop: shopCtx("chain", w, []), budgetCents: 0, era: 1 }).results[0].reason, "no_buyer");
  const gift = ClothingProtocol.applyActions(w, act([{ action: "donate", item: id }]), { place: SHOP, clockMs: TUE, shop, budgetCents: 0, era: 1 });
  assert.equal(gift.results[0].ok, true);
  assert.equal(gift.charges.length, 0);
  const worn = Object.values(w.worn)[0];
  assert.equal(ClothingProtocol.applyActions(w, act([{ action: "sell", item: worn }]), { place: SHOP, clockMs: TUE, shop, budgetCents: 0, era: 1 }).results[0].reason, "worn_item");
});

test("tailor and cobbler: repair what the home cannot, alter sizes, three days, paid, back at home", () => {
  let w = wardrobe();
  const mk = (type, over) => { const n = JSON.parse(JSON.stringify(w)); const it = Clothing.makeItem(Rng.create(2), type, { means: "comfortable", physique: n.physique, id: "i" + n.nextId++ }); Object.assign(it, { defects: [], loc: "c_shopping", wearHours: 5 }, over); n.items[it.id] = it; n.containers.c_shopping.items.push(it.id); w = n; return it.id; };
  const jeans = mk("jeans", { defects: ["broken_zip"], size: w.physique.sizes.bottom + 1 });
  const boots = mk("boots", { defects: ["worn_heel", "scuffed"] });
  const at = (name) => ({ kind: "shop", name });
  assert.equal(ClothingCare.perform(w, "pro_repair", [jeans], { place: at("the tailor"), clockMs: TUE, shop: null }).reason, "wrong_place");
  const t = ClothingCare.perform(w, "pro_repair", [jeans], { place: at("the tailor"), clockMs: TUE, shop: "tailor" });
  assert.equal(t.ok, true);
  assert.ok(t.cost > 6);
  assert.equal(t.state.items[jeans].task.kind, "pro_repair");
  assert.equal(ClothingWear.wear(t.state, jeans, { place: at("the tailor") }).reason, "busy");
  assert.equal(ClothingCare.perform(w, "pro_repair", [boots], { place: at("the tailor"), clockMs: TUE, shop: "tailor" }).reason, "no_need");
  assert.equal(ClothingCare.perform(w, "pro_repair", [jeans], { place: at("the cobbler"), clockMs: TUE, shop: "cobbler" }).reason, "no_need");
  const c = ClothingCare.perform(t.state, "pro_repair", [boots], { place: at("the cobbler"), clockMs: TUE, shop: "cobbler" });
  assert.equal(c.ok, true);
  const early = ClothingCare.advanceTasks(c.state, TUE + 2 * 86400000);
  assert.equal(early.finished.length, 0);
  const done = ClothingCare.advanceTasks(c.state, TUE + 4 * 86400000);
  assert.equal(done.finished.length, 2);
  assert.deepEqual(plain(done.state.items[jeans].defects), []);
  assert.equal(done.state.items[jeans].size, w.physique.sizes.bottom);
  assert.equal(done.state.items[jeans].loc, "c_wardrobe");
  assert.deepEqual(plain(done.state.items[boots].defects), []);
  assert.equal(done.state.items[boots].loc, "c_shoes");
  assert.equal(Clothing.check(done.state).length, 0);
  assert.equal(ClothingCare.perform(w, "pro_repair", [jeans], { place: at("the tailor"), clockMs: TUE, shop: "tailor", budget: 1 }).reason, "cannot_afford");
});

test("prompt: a shop lists what is for sale with skus, prices and hours; closed shops say so; services are described", () => {
  const w = wardrobe();
  const offers = stockOf("chain", w);
  const text = ClothingProtocol.block({ wardrobe: w, place: SHOP, climate: app.Weather.climateFor({ type: "oceanic" }), seed: 1, clockMs: TUE, shop: { kind: "chain", place: SHOP, clockMs: TUE, year: 1995, offers, currency: "£" } });
  assert.match(text, /This is a clothes shop \(open until 18:30\)/);
  assert.match(text, /For sale[^\n]*\[s1\][^\n]*£\d/);
  const closed = ClothingProtocol.block({ wardrobe: w, place: SHOP, climate: app.Weather.climateFor({ type: "oceanic" }), seed: 1, clockMs: SUN - 5 * 3600000, shop: { kind: "chain", place: SHOP, clockMs: SUN - 5 * 3600000, year: 1995, offers, currency: "£" } });
  assert.match(closed, /closed/);
  assert.doesNotMatch(closed, /For sale/);
  const tailor = ClothingProtocol.block({ wardrobe: w, place: SHOP, climate: app.Weather.climateFor({ type: "oceanic" }), seed: 1, clockMs: TUE, shop: { kind: "tailor", place: SHOP, clockMs: TUE, year: 1995, offers: [], currency: "£" } });
  assert.match(tailor, /pro_repair/);
  assert.match(ClothingProtocol.formatLines.join(" "), /buy \(/);
});

test("parse: buy, try, sell, donate and the tailor aliases; bad skus are ignored", () => {
  const p = ClothingProtocol.parseActions([{ action: "buy", sku: "[s3]", wear: true }, { action: "purchase", item: "S4" }, { action: "try_on", sku: 2 }, { action: "buy", sku: "shirt" }, { action: "sell", item: "i5" }, { action: "give away", item: "i6" }, { action: "tailor", item: "i7" }, { action: "care", task: "alter", items: ["i8"] }]);
  assert.deepEqual(plain(p.actions.map((a) => a.action + (a.sku ? ":" + a.sku : "") + (a.task ? ":" + a.task : ""))), ["buy:s3", "buy:s4", "buy", "sell", "donate", "care:pro_repair", "care:pro_repair"]);
  assert.equal(p.actions[0].wear, true);
  assert.equal(p.ignored.length, 1);
});

test("a garment named instead of a sku is matched to the one offer it stands for, else refused", () => {
  const w = wardrobe();
  const offers = stockOf("chain", w);
  const one = offers[0];
  const name = CLOTHING_TYPE_BY_ID[one.item.type].name;
  const same = offers.filter((o) => o.item.type === one.item.type).length;
  const run = (raw) => ClothingProtocol.applyActions(w, ClothingProtocol.parseActions(raw).actions, { place: SHOP, clockMs: TUE, shop: shopCtx("chain", w, offers), budgetCents: 1e6, era: 1 });
  const r = run([{ action: "buy", item: name.replace(/ /g, "_") }]);
  assert.equal(r.results[0].ok, same === 1);
  if (same > 1) assert.equal(r.results[0].reason, "unknown_sku");
  assert.equal(run([{ action: "buy", item: "unicorn_cape" }]).results[0].reason, "unknown_sku");
});
