// C7: upkeep (wash, tumble, iron, repair, clean, dry clean, discard) and wear and tear.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Rng, Clothing, ClothingCare, ClothingWear, ClothingProtocol, CLOTHING_TYPE_BY_ID } = app;

const HOME = { kind: "home", name: "the flat" };
const STREET = { kind: "street", name: "the street" };
const SHOP = { kind: "shop", name: "the dry cleaner" };
const T0 = Date.UTC(1995, 2, 14, 8, 0);
const MIN = 60000;

function wardrobe(seed = 3) {
  const w = Clothing.startingWardrobe(Rng.create(seed), { year: 1995, means: "comfortable", job: "office", physique: { age: 30, build: "average", presentation: "mixed" } });
  return ClothingCare.ensureContainers(w);
}
// An unworn item of a type (made if the wardrobe has none), put in a container.
function item(w, typeId, container = "c_wardrobe", over = {}) {
  const next = JSON.parse(JSON.stringify(w));
  const it = Clothing.makeItem(Rng.create(9), typeId, { means: "comfortable", physique: next.physique, id: "i" + next.nextId++ });
  Object.assign(it, { defects: [], cleanliness: 100, smell: 0, wet: 0, wrinkle: 0, wearHours: 10, strain: 0 }, over);
  it.loc = container;
  next.items[it.id] = it;
  next.containers[container].items.push(it.id);
  return { w: next, id: it.id };
}

test("a wardrobe has a washing machine and a drying rack, also an old one", () => {
  const w = wardrobe();
  assert.ok(w.containers.c_machine && w.containers.c_rack);
  const old = JSON.parse(JSON.stringify(w));
  delete old.containers.c_machine; delete old.containers.c_rack;
  assert.equal(Clothing.check(ClothingCare.ensureContainers(old)).length, 0);
  assert.ok(ClothingCare.ensureContainers(old).containers.c_machine);
});

test("wash: only at home, the garment goes into the machine, busy until done, then clean and soaked and creased", () => {
  let { w, id } = item(wardrobe(), "shirt", "c_basket", { cleanliness: 20, smell: 40, wrinkle: 5 });
  const away = ClothingCare.perform(w, "wash", [id], { place: STREET, clockMs: T0 });
  assert.equal(away.ok, false);
  assert.equal(away.reason, "wrong_place");
  const r = ClothingCare.perform(w, "wash", [id], { place: HOME, clockMs: T0 });
  assert.equal(r.ok, true);
  assert.ok(r.minutes > 0 && r.minutes < 15);
  assert.equal(r.state.items[id].loc, "c_machine");
  assert.ok(r.state.items[id].task.doneMs > T0);
  assert.equal(Clothing.check(r.state).length, 0);
  assert.equal(ClothingWear.wear(r.state, id, { place: HOME }).reason, "busy");
  assert.equal(ClothingWear.move(r.state, id, "c_rack", { place: HOME }).reason, "busy");
  assert.equal(ClothingCare.perform(r.state, "wash", [id], { place: HOME, clockMs: T0 }).reason, "busy");
  // not due yet: the very same state; then done
  assert.equal(ClothingCare.advanceTasks(r.state, T0 + 10 * MIN).state, r.state);
  const done = ClothingCare.advanceTasks(r.state, T0 + 200 * MIN);
  assert.deepEqual(plain(done.finished), [{ id, kind: "wash" }]);
  const it = done.state.items[id];
  assert.equal(it.cleanliness, 100); assert.equal(it.smell, 0); assert.equal(it.wet, 100); assert.ok(it.wrinkle >= 40); assert.equal(it.task, undefined);
  assert.equal(it.loc, "c_machine");
  assert.equal(ClothingWear.move(done.state, id, "c_rack", { place: HOME }).ok, true); // hung to dry with the existing move action
});

test("wash: a clean garment needs nothing, leather and shoes refuse, too many garments refuse, a worn one must come off", () => {
  let w = wardrobe();
  let a; ({ w, id: a } = item(w, "shirt", "c_basket"));
  assert.equal(ClothingCare.perform(w, "wash", [a], { place: HOME, clockMs: T0 }).reason, "no_need");
  let b; ({ w, id: b } = item(w, "dress_shoes", "c_shoes", { cleanliness: 30 }));
  assert.equal(ClothingCare.perform(w, "wash", [b], { place: HOME, clockMs: T0 }).reason, "care_label");
  const ids = [];
  for (let i = 0; i < 9; i++) { let id; ({ w, id } = item(w, "tshirt", "c_basket", { cleanliness: 10 })); ids.push(id); }
  assert.equal(ClothingCare.perform(w, "wash", ids, { place: HOME, clockMs: T0 }).reason, "too_many");
  const worn = Object.values(w.worn)[0];
  assert.equal(ClothingCare.perform(w, "wash", [worn], { place: HOME, clockMs: T0 }).reason, "worn_item");
  // a partial success keeps what could be done
  const mixed = ClothingCare.perform(w, "wash", [ids[0], b], { place: HOME, clockMs: T0 });
  assert.equal(mixed.ok, false);
  assert.equal(mixed.state.items[ids[0]].loc, "c_machine");
  assert.deepEqual(plain(mixed.failed), [{ id: b, reason: "care_label" }]);
});

test("tumble drying: needs wet garments, dries after the delay", () => {
  let { w, id } = item(wardrobe(), "tshirt", "c_machine", { wet: 100 });
  assert.equal(ClothingCare.perform(w, "tumble", [id], { place: HOME, clockMs: T0 }).ok, true);
  let dry; ({ w: dry, id } = item(wardrobe(), "tshirt", "c_wardrobe"));
  assert.equal(ClothingCare.perform(dry, "tumble", [id], { place: HOME, clockMs: T0 }).reason, "not_wet");
  const r = ClothingCare.perform(w, "tumble", [id], { place: HOME, clockMs: T0 });
  const done = ClothingCare.advanceTasks(r.state, T0 + 100 * MIN);
  assert.equal(done.state.items[id].wet, 0);
});

test("iron: only creased ironable garments, not soaked ones; the creases go", () => {
  let w = wardrobe();
  let s, t, d;
  ({ w, id: s } = item(w, "shirt", "c_wardrobe", { wrinkle: 70 }));
  ({ w, id: t } = item(w, "tshirt", "c_wardrobe", { wrinkle: 70 }));
  ({ w, id: d } = item(w, "shirt", "c_wardrobe", { wrinkle: 70, wet: 80 }));
  const r = ClothingCare.perform(w, "iron", [s], { place: HOME, clockMs: T0 });
  assert.equal(r.ok, true);
  assert.equal(r.state.items[s].wrinkle, 0);
  assert.ok(r.minutes >= 3);
  assert.equal(ClothingCare.perform(r.state, "iron", [s], { place: HOME, clockMs: T0 }).reason, "no_need"); // smooth already
  assert.equal(ClothingCare.perform(w, "iron", [t], { place: HOME, clockMs: T0 }).reason, "no_need"); // a T-shirt is not ironed
  assert.equal(ClothingCare.perform(w, "iron", [d], { place: HOME, clockMs: T0 }).reason, "wet");
});

test("repair: what a needle does is mended with its time; a zip or a heel needs a specialist", () => {
  let { w, id } = item(wardrobe(), "jeans", "c_wardrobe", { defects: ["loose_thread", "missing_button", "broken_zip"] });
  const r = ClothingCare.perform(w, "repair", [id], { place: HOME, clockMs: T0 });
  assert.equal(r.ok, true);
  assert.deepEqual(plain(r.state.items[id].defects), ["broken_zip"]);
  assert.ok(r.minutes >= 12);
  assert.equal(ClothingCare.perform(r.state, "repair", [id], { place: HOME, clockMs: T0 }).reason, "needs_specialist");
  let n; ({ w, id: n } = item(wardrobe(), "jeans", "c_wardrobe"));
  assert.equal(ClothingCare.perform(w, "repair", [n], { place: HOME, clockMs: T0 }).reason, "no_need");
});

test("clean: wipes the dirt and the smell, polishes scuffed shoes, anywhere the garment is within reach", () => {
  let w = wardrobe();
  let a, b;
  ({ w, id: a } = item(w, "dress_shoes", "c_shoes", { cleanliness: 40, defects: ["scuffed"] }));
  ({ w, id: b } = item(w, "shirt", "c_wardrobe", { cleanliness: 60, smell: 50, defects: ["small_stain"] }));
  const r = ClothingCare.perform(w, "clean", [a, b], { place: HOME, clockMs: T0 }); // no rng: always works
  assert.equal(r.ok, true);
  assert.deepEqual(plain(r.state.items[a].defects), []);
  assert.equal(r.state.items[a].cleanliness, 100);
  assert.deepEqual(plain(r.state.items[b].defects), []);
  assert.equal(r.state.items[b].cleanliness, 95);
  assert.equal(r.state.items[b].smell, 20);
  assert.equal(ClothingCare.perform(r.state, "clean", [a], { place: HOME, clockMs: T0 }).reason, "no_need");
  // the stain is not always removed
  const stubborn = ClothingCare.perform(w, "clean", [b], { place: HOME, clockMs: T0, rng: { chance: () => false } });
  assert.deepEqual(plain(stubborn.state.items[b].defects), ["small_stain"]);
});

test("dry clean: not at home, costs, takes two days, comes back clean and pressed in the wardrobe", () => {
  // the garment lies on the counter of the dry cleaner (a place container), within reach of the hero there
  const at = ClothingCare.perform(wardrobe(), "dry_clean", ["i1"], { place: HOME, clockMs: T0 });
  assert.equal(at.reason, "wrong_place");
  let { w: h, id: j } = item(wardrobe(), "suit_trousers", "c_wardrobe", { cleanliness: 30, wrinkle: 80, smell: 40 });
  h = JSON.parse(JSON.stringify(h));
  h.containers["c_here:shop:the dry cleaner"] = { id: "c_here:shop:the dry cleaner", name: "counter", type: "floor", capacity: 9, access: 1, place: "shop:the dry cleaner", items: [] };
  h.containers.c_wardrobe.items = h.containers.c_wardrobe.items.filter((x) => x !== j);
  h.containers["c_here:shop:the dry cleaner"].items.push(j); h.items[j].loc = "c_here:shop:the dry cleaner";
  const r = ClothingCare.perform(h, "dry_clean", [j], { place: SHOP, clockMs: T0 });
  assert.equal(r.ok, true);
  assert.ok(r.cost > 4);
  assert.equal(ClothingWear.wear(r.state, j, { place: SHOP }).reason, "busy");
  assert.equal(ClothingCare.advanceTasks(r.state, T0 + 24 * 60 * MIN).finished.length, 0);
  const back = ClothingCare.advanceTasks(r.state, T0 + 50 * 60 * MIN);
  const it = back.state.items[j];
  assert.equal(it.loc, "c_wardrobe");
  assert.equal(it.cleanliness, 100); assert.equal(it.wrinkle, 0); assert.equal(it.smell, 0);
  assert.equal(Clothing.check(back.state).length, 0);
});

test("discard: the garment is gone for good; not while worn or busy", () => {
  let { w, id } = item(wardrobe(), "tshirt", "c_basket", { cleanliness: 10 });
  const r = ClothingCare.discard(w, id, { place: HOME });
  assert.equal(r.ok, true);
  assert.equal(r.state.items[id], undefined);
  assert.equal(Clothing.check(r.state).length, 0);
  assert.equal(ClothingCare.discard(w, Object.values(w.worn)[0], { place: HOME }).reason, "worn_item");
  assert.equal(ClothingCare.discard(w, "i9999", { place: HOME }).reason, "unknown_item");
  assert.equal(ClothingCare.discard(w, id, { place: STREET }).reason, "unreachable");
});

test("wear and tear: nothing without time; deterministic; old garments suffer more than new; a garment can fall apart", () => {
  const w = wardrobe();
  assert.equal(ClothingCare.damage(w, Rng.create(1), { minutes: 0 }).state, w);
  const count = (wear, hours, trials = 400) => {
    let events = 0;
    for (let s = 0; s < trials; s++) {
      const x = JSON.parse(JSON.stringify(w));
      for (const id of Object.values(x.worn)) { x.items[id].wearHours = wear * x.items[id].durability; x.items[id].defects = []; }
      events += ClothingCare.damage(x, Rng.create(s), { minutes: hours * 60, posture: "walking" }).events.length;
    }
    return events;
  };
  const fresh = count(0.05, 8);
  const old = count(0.9, 8);
  assert.ok(old > fresh * 2, `old ${old} vs fresh ${fresh}`);
  const a = ClothingCare.damage(w, Rng.create(5), { minutes: 600, posture: "active" });
  const b = ClothingCare.damage(w, Rng.create(5), { minutes: 600, posture: "active" });
  assert.deepEqual(plain(a.events), plain(b.events));
  // a worn-out garment falls apart in the end; the wardrobe stays consistent
  const x = JSON.parse(JSON.stringify(w));
  const victim = Object.values(x.worn)[0];
  x.items[victim].wearHours = x.items[victim].durability * 1.6;
  let cur = x; let gone = null;
  for (let s = 0; s < 400 && !gone; s++) { const r = ClothingCare.damage(cur, Rng.create(s), { minutes: 600, posture: "active" }); cur = r.state; gone = r.destroyed.find((d) => d.id === victim); }
  assert.ok(gone, "the worn-out garment is destroyed in the end");
  assert.equal(cur.items[victim], undefined);
  assert.equal(Object.values(cur.worn).includes(victim), false);
  assert.equal(Clothing.check(cur).length, 0);
});

test("damage never repeats a defect and only gives defects of the family", () => {
  let w = wardrobe();
  for (let s = 0; s < 300; s++) {
    for (const id of Object.values(w.worn)) w.items[id].wearHours = w.items[id].durability * 0.7;
    const r = ClothingCare.damage(w, Rng.create(s), { minutes: 600, posture: "active" });
    for (const e of r.events) {
      const it = r.state.items[e.id];
      const t = CLOTHING_TYPE_BY_ID[it.type];
      const def = app.CLOTHING_DEFECTS.find((d) => d.id === e.defect);
      assert.ok(def.families.includes(t.family), `${e.defect} on ${t.id}`);
      assert.equal(it.defects.filter((d) => d === e.defect).length, 1);
    }
    w = r.state;
  }
});

test("protocol: care actions are read tolerantly, applied with the clock, refused with sentences", () => {
  const P = ClothingProtocol;
  const p = P.parseActions([{ action: "wash", items: ["i3", 5] }, { action: "care", task: "iron", item: "i7" }, { action: "care", task: "polish", which: "basket" }, { action: "care", task: "bake", item: "i1" }, { action: "wash" }, { action: "throw away", item: "i2" }]);
  assert.deepEqual(plain(p.actions.map((a) => [a.action, a.task || null])), [["care", "wash"], ["care", "iron"], ["care", "clean"], ["discard", null]]);
  assert.equal(p.actions[2].which, "basket");
  assert.equal(p.ignored.length, 2);
  let { w, id } = item(wardrobe(), "shirt", "c_basket", { cleanliness: 10 });
  const out = P.applyActions(w, p.actions.slice(0, 1).map((a) => ({ ...a, items: [{ id }] })), { place: HOME, clockMs: T0 });
  assert.equal(out.results[0].ok, true);
  assert.equal(out.state.items[id].loc, "c_machine");
  const bad = P.applyActions(out.state, [{ action: "care", task: "wash", items: [{ id }], when: "before" }], { place: HOME, clockMs: T0 });
  assert.equal(bad.refusals.length, 1);
  assert.match(P.refusalsToPrompt(out.state, bad.refusals).join(" "), /in the machine/);
  const basket = P.applyActions(w, [{ action: "care", task: "wash", which: "basket", when: "before" }], { place: HOME, clockMs: T0 });
  assert.equal(basket.results[0].ok, true);
  const street = P.applyActions(w, [{ action: "care", task: "wash", items: [{ id }], when: "before" }], { place: STREET, clockMs: T0 });
  assert.match(P.refusalsToPrompt(w, street.refusals).join(" "), /home/);
});

test("prompt: a garment in the wash says when it is ready; the notes of the app are told", () => {
  let { w, id } = item(wardrobe(), "shirt", "c_basket", { cleanliness: 10 });
  const r = ClothingCare.perform(w, "wash", [id], { place: HOME, clockMs: T0 });
  const text = ClothingProtocol.block({ wardrobe: r.state, place: HOME, climate: app.Weather.climateFor({ type: "oceanic" }), seed: 1, clockMs: T0 + 5 * MIN, notes: ["The grey trousers got a split seam."] });
  assert.match(text, /in the wash, ready in about an hour and a half/);
  assert.match(text, /Since the last paragraph, the app noted[^\n]*split seam/);
  assert.match(ClothingProtocol.formatLines.join(" "), /care \(/);
  assert.doesNotMatch(text.split("\n").find((l) => l.includes("in the wash")).replace(/\[i\d+\]/g, ""), /\d/);
});
