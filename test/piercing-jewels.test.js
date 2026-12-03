// Piercing jewellery: worn only where the hero is pierced; a new piercing comes with a jewel; taking the piercing out takes it off.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Rng, Clothing, ClothingCare, ClothingWear, ClothingProtocol, Marks } = app;

const wardrobe = (seed = 3) => ClothingCare.ensureContainers(Clothing.startingWardrobe(Rng.create(seed), { year: 2024, means: "comfortable", job: "office", physique: { age: 30, build: "average", presentation: "mixed" } }));
const marks = (...specs) => { const s = Marks.create(); specs.forEach((x, i) => s.list.push(Object.assign({ id: "m" + (i + 1), kind: "piercing", spot: "nose", side: "centre", size: "small", motif: null, why: null, cause: null, atMs: 0, state: "healed", healUntil: null, inflamedUntil: null, tendedDay: null, feeling: 0, faded: 0, lasered: [] }, x))); s.nextId = specs.length + 1; return s; };
const give = (w, typeId) => { const item = Clothing.makeItem(Rng.create(2), typeId, { means: "comfortable", physique: w.physique, id: "x" + typeId }); const n = JSON.parse(JSON.stringify(w)); n.items[item.id] = item; item.loc = "c_drawers"; n.containers.c_drawers.items.push(item.id); return { w: n, id: item.id }; };

test("a jewel needs its piercing: refused without, worn with (one ear is enough for earrings)", () => {
  let { w, id } = give(wardrobe(), "nose_stud");
  w.pierced = [];
  assert.equal(ClothingWear.wear(w, id, { place: "home" }).reason, "not_pierced");
  w.pierced = ["nose"];
  assert.equal(ClothingWear.wear(w, id, { place: "home" }).ok, true);
  ({ w, id } = give(wardrobe(), "earrings"));
  w.pierced = ["nose"];
  assert.equal(ClothingWear.wear(w, id, { place: "home" }).reason, "not_pierced");
  w.pierced = ["ears:left"];
  assert.equal(ClothingWear.wear(w, id, { place: "home" }).ok, true);
  delete w.pierced; // old data: no rule
  assert.equal(ClothingWear.wear(w, id, { place: "home" }).ok, true);
});

test("the refusal is told to the AI in words", () => {
  const { w, id } = give(wardrobe(), "navel_bar");
  w.pierced = [];
  const r = ClothingProtocol.applyActions(w, [{ action: "wear", item: { id }, when: "before" }], { place: "home" });
  assert.equal(r.results[0].reason, "not_pierced");
  assert.match(ClothingProtocol.refusalsToPrompt(w, r.refusals).join(" "), /no piercing for it/);
});

test("piercedSpots: sides of the ears, single spots, healing ones count", () => {
  assert.deepEqual([...Marks.piercedSpots(marks({ spot: "ears", side: "both" }))].sort(), ["ears:left", "ears:right"]);
  assert.deepEqual([...Marks.piercedSpots(marks({ spot: "ears", side: "right" }, { spot: "navel", state: "healing" }))].sort(), ["ears:right", "navel"]);
  assert.deepEqual([...Marks.piercedSpots(Marks.create())], []);
});

test("sync: the start drops jewels the hero cannot wear and gives each piercing its jewel; a new one gets a starter", () => {
  const base = give(give(wardrobe(), "nose_stud").w, "earrings").w;
  const none = Marks.syncJewellery(Marks.create(), base, Rng.create(1), { starter: true, prune: true }).wardrobe;
  assert.ok(!Object.values(none.items).some((it) => CLOTHING_TYPE_BY_ID_OF(it).pierce));
  const s = marks({ spot: "navel" });
  const r = Marks.syncJewellery(s, none, Rng.create(1), { starter: true });
  const bar = Object.values(r.wardrobe.items).find((it) => it.type === "navel_bar");
  assert.ok(bar && bar.loc === "worn");
  assert.match(r.notes.join(" "), /belly bar/);
  const again = Marks.syncJewellery(s, r.wardrobe, Rng.create(1), { starter: true });
  assert.equal(Object.values(again.wardrobe.items).filter((it) => it.type === "navel_bar").length, 1);
});

test("sync: when the piercing is taken out the worn jewel comes off and goes to the drawers", () => {
  const s = marks({ spot: "nose" });
  const worn = Marks.syncJewellery(s, wardrobe(), Rng.create(1), { starter: true }).wardrobe;
  assert.equal(Object.values(worn.items).find((it) => it.type === "nose_stud").loc, "worn");
  const r = Marks.syncJewellery(Marks.create(), worn, Rng.create(1), {});
  assert.equal(Object.values(r.wardrobe.items).find((it) => it.type === "nose_stud").loc, "c_drawers");
  assert.deepEqual([...r.wardrobe.pierced], []);
  assert.equal(plain(Clothing.check(r.wardrobe)).length, 0);
});

function CLOTHING_TYPE_BY_ID_OF(it) { return app.CLOTHING_TYPE_BY_ID[it.type]; }
