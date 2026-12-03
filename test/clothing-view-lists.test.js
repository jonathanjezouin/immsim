// U2a: short names, the "Worn" regions and the "Wardrobe" tab of the Clothes panel.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/load");

const app = loadApp();
const { Rng, Clothing, ClothingView, CLOTHING_TYPES } = app;
const MEANS = ["tight", "modest", "comfortable", "wealthy"];
const JOBS = ["office", "manual", "retail", "student", "none"];
const wardrobe = (seed) => Clothing.startingWardrobe(Rng.create(seed), { year: 1990 + (seed % 35), means: MEANS[seed % 4], job: JOBS[seed % 5], physique: { age: 20 + (seed % 40), build: "average", presentation: seed % 2 ? "feminine" : "masculine" } });

test("short names: colour and type, no wear words, no notes; fabric only when notable", () => {
  const w = wardrobe(3);
  for (const id of Object.keys(w.items)) {
    const n = Clothing.shortName(w.items[id], false);
    assert.doesNotMatch(n, /worn|new |creased|dirty|\(/);
    assert.ok(n.endsWith(CLOTHING_TYPES.find((t) => t.id === w.items[id].type).name));
  }
});

test("short names are unique inside every container and every region, over 300 wardrobes", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const w = wardrobe(seed);
    for (const c of Object.values(w.containers)) {
      const names = Object.values(Clothing.shortNames(c.items, w.items));
      assert.equal(new Set(names).size, names.length, `container ${c.id}, seed ${seed}: ${names.join(" | ")}`);
    }
    const worn = ClothingView.regions(w).flatMap((r) => r.items.map((i) => i.name));
    assert.equal(new Set(worn).size, worn.length, `worn, seed ${seed}`);
  }
});

test("regions: every worn garment is in exactly one region, outermost first; the four body regions always exist", () => {
  for (let seed = 1; seed <= 100; seed++) {
    const w = wardrobe(seed);
    const regions = ClothingView.regions(w);
    assert.equal(regions.slice(0, 4).map((r) => r.id).join(","), "head,torso,legs,feet");
    const ids = regions.flatMap((r) => r.items.map((i) => i.id));
    assert.equal(ids.length, new Set(ids).size);
    assert.equal(ids.length, new Set(Object.values(w.worn)).size);
  }
});

test("wardrobe tab: only what is within reach is listed, the rest is summarised", () => {
  const w = wardrobe(5);
  const home = { kind: "home", name: "the flat" };
  const away = { kind: "street", name: "the street" };
  const atHome = ClothingView.wardrobeTab(w, home);
  const out = ClothingView.wardrobeTab(w, away);
  assert.ok(atHome.here.length >= out.here.length);
  const total = Object.values(w.containers).reduce((n, c) => n + c.items.length, 0);
  const listed = out.here.reduce((n, c) => n + c.items.length, 0) + (out.elsewhere ? out.elsewhere.count : 0);
  assert.equal(listed, total);
  for (const c of out.here) for (const i of c.items) assert.equal(typeof i.name, "string");
});

// ---- U2b: the read-only item card ----

test("item card: renders for every garment type, in phrases, with its place; never throws", () => {
  const w = wardrobe(11);
  const firstContainer = Object.values(w.containers)[0];
  const rng = Rng.create(4);
  for (const t of CLOTHING_TYPES) {
    const id = "card_" + t.id;
    w.items[id] = Clothing.makeItem(rng.fork(t.id), t.id, { id, means: "modest", physique: w.physique });
    firstContainer.items.push(id);
    const card = ClothingView.itemCard(w, id, { kind: "home", name: "the flat" });
    assert.ok(card && card.title && card.lines.length >= 2, t.id);
    const text = card.lines.join(" ");
    assert.doesNotMatch(text, /\d\.\d|undefined|NaN|\[object/, t.id);
    assert.match(text, /Condition:/);
    assert.match(text, /Where: /);
  }
  assert.equal(ClothingView.itemCard(w, "nope", null), null);
});

test("item card: says Worn for a worn garment and (not here) for a container out of reach", () => {
  const w = wardrobe(5);
  const wornId = Object.values(w.worn)[0];
  assert.match(ClothingView.itemCard(w, wornId, { kind: "home", name: "the flat" }).lines.join(" "), /Where: Worn\./);
  const away = Object.values(w.containers).find((c) => c.items.length && !app.ClothingWear.reachable(w, c, { kind: "street", name: "the street" }));
  if (away) assert.match(ClothingView.itemCard(w, away.items[0], { kind: "street", name: "the street" }).lines.join(" "), /not here/);
});
