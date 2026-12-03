// C6: the turn orchestration (ClothingTurn) and the view-model (ClothingView).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Rng, Body, Clothing, ClothingTurn, ClothingView, ClothingProtocol, Weather } = app;

const HOME = { kind: "home", name: "the flat" };
const STREET = { kind: "street", name: "the street" };
const WORK = { kind: "work", name: "the office" };

function fresh(seed = 3) {
  const rng = Rng.create(seed);
  const wardrobe = Clothing.startingWardrobe(rng.fork("wardrobe"), { year: 1995, means: "comfortable", job: "office", physique: { age: 30, build: "average", presentation: "mixed" } });
  const sheet = app.Appearance.drawSheet ? app.Appearance.drawSheet(rng.fork("looks"), { physique: wardrobe.physique }) : null;
  return { rng, wardrobe, sheet };
}
const run = (f, over = {}) => ClothingTurn.run({
  body: Body.init(Rng.create(1), { clockMs: Date.UTC(1995, 2, 14, 8, 0), adult: true }), wardrobe: f.wardrobe, sheet: f.sheet, place0: HOME, place1: HOME, climate: Weather.climateFor({ type: "oceanic" }),
  seed: 5, clockMs: Date.UTC(1995, 2, 14, 8, 0), segments: [{ activity: "idle", minutes: 10 }], events: [], actionsRaw: [], rng: Rng.create(8), job: "office", lastKey: null, options: {}, ...over,
});

test("placeForSegment: same place stays; walking is the street, transit is transit, others stay then arrive", () => {
  const { placeForSegment } = ClothingTurn;
  assert.deepEqual(plain(placeForSegment(HOME, HOME, 0, 2, "walk")), plain(HOME));
  assert.equal(placeForSegment(HOME, WORK, 0, 2, "walk").kind, "street");
  assert.equal(placeForSegment(HOME, WORK, 0, 2, "transit").kind, "transit");
  assert.deepEqual(plain(placeForSegment(HOME, WORK, 0, 2, "idle")), plain(HOME));
  assert.deepEqual(plain(placeForSegment(HOME, WORK, 1, 2, "idle")), plain(WORK));
});

test("outfitKey changes when a garment comes off, and not otherwise", () => {
  const f = fresh();
  const k0 = ClothingTurn.outfitKey(f.wardrobe, "home_alone");
  assert.equal(ClothingTurn.outfitKey(f.wardrobe, "home_alone"), k0);
  assert.notEqual(ClothingTurn.outfitKey(f.wardrobe, "work"), k0);
  const outer = ClothingView.wearing(f.wardrobe)[0].id;
  const r = ClothingProtocol.applyActions(f.wardrobe, ClothingProtocol.parseActions([{ action: "remove", item: outer }]).actions, { place: HOME });
  assert.notEqual(ClothingTurn.outfitKey(r.state, "home_alone"), k0);
});

test("a turn without actions changes no garment and is deterministic", () => {
  const f = fresh();
  const a = run(f);
  const b = run(f);
  assert.deepEqual(plain(a.wardrobe.worn), plain(f.wardrobe.worn));
  assert.deepEqual(plain(a), plain(b));
  assert.equal(a.clothing.results.length, 0);
});

test("the turn does not mutate its inputs", () => {
  const f = fresh();
  const w0 = JSON.stringify(plain(f.wardrobe));
  const body0 = Body.snapshot(Body.init(Rng.create(1), { clockMs: Date.UTC(1995, 2, 14, 8, 0), adult: true }));
  run(f, { actionsRaw: [{ action: "remove", item: ClothingView.wearing(f.wardrobe)[0].id }] });
  assert.equal(JSON.stringify(plain(f.wardrobe)), w0);
  assert.ok(body0);
});

test("an action 'after' is applied once the hero has moved; an unknown item is refused without stopping the rest", () => {
  const f = fresh();
  const outer = ClothingView.wearing(f.wardrobe)[0].id;
  const out = run(f, { place1: WORK, segments: [{ activity: "walk", minutes: 10 }], actionsRaw: [{ action: "remove", item: "i9999" }, { action: "remove", item: outer, when: "after" }] });
  assert.equal(out.clothing.results.length, 2);
  assert.equal(out.clothing.refusals.length, 1);
  assert.equal(out.clothing.results.filter((r) => r.ok).length, 1);
  assert.equal(Object.values(out.wardrobe.worn).includes(outer), false);
});

test("view: chips are phrases with no numbers; panel lists wearing, containers and weather", () => {
  const f = fresh();
  const out = run(f, { clockMs: Date.UTC(1995, 0, 10, 6, 0), place0: STREET, place1: STREET });
  const profile = app.ClothingComfort.profile(out.wardrobe, { ambient: out.ambient, activity: "idle" });
  for (const c of ClothingView.chips(out.wardrobe, profile)) assert.doesNotMatch(c.label, /\d/);
  const panel = ClothingView.panel({ wardrobe: out.wardrobe, place: STREET, ambient: out.ambient, profile, assessment: null, self: null });
  assert.ok(panel.wearing.length > 0);
  assert.ok(panel.containers.some((c) => c.here !== undefined));
  assert.equal(typeof panel.weather, "string");
  assert.match(ClothingView.debugText({ wardrobe: out.wardrobe, profile, climate: {}, ambient: out.ambient, sheet: f.sheet }), /^CLOTHES/);
  assert.match(ClothingView.debugText({ wardrobe: null }), /No clothes yet/);
});

test("view: the panel shows the shop, its hours and what is for sale", () => {
  const f = fresh();
  const place = { kind: "shop", name: "the clothes shop" };
  const clockMs = Date.UTC(1995, 2, 14, 11, 0);
  const offers = app.Shop.stock("chain", { seed: 1, place, clockMs, year: 1995, physique: f.wardrobe.physique, job: "office" });
  const shop = { kind: "chain", offers, clockMs, year: 1995, currency: "£", isOpen: (ms) => app.Shop.hours("chain", ms, 1995).open };
  const profile = app.ClothingComfort.profile(f.wardrobe, { activity: "idle" });
  const panel = ClothingView.panel({ wardrobe: f.wardrobe, place, ambient: null, profile, assessment: null, self: null, shop });
  assert.equal(panel.shop.kind, "clothes shop");
  assert.match(panel.shop.hours, /open until/);
  assert.equal(panel.shop.offers.length, offers.length);
  assert.equal(ClothingView.panel({ wardrobe: f.wardrobe, place, ambient: null, profile, assessment: null, self: null }).shop, null);
});
