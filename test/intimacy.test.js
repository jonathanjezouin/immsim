// C10: intimate scenes (facts for the AI, adult gate, tone option).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Rng, Clothing, ClothingCare, ClothingWear, Marks, Appearance, Intimacy, INTIMACY_TONES } = app;
const T0 = Date.UTC(1995, 2, 14, 22, 0);
const wardrobe = (seed = 3) => ClothingCare.ensureContainers(Clothing.startingWardrobe(Rng.create(seed), { year: 1995, means: "comfortable", job: "office", physique: { age: 30, build: "average", presentation: "mixed" } }));
const begin = { scene: "begin", partner_adult: true, partner: "Sam" };

test("a scene begins only for an adult hero with a partner stated as an adult", () => {
  assert.equal(Intimacy.parse(begin, { adult: true, active: false }).action, "begin");
  assert.equal(Intimacy.parse(begin, { adult: false, active: false }).action, null, "gate: not an adult");
  assert.equal(Intimacy.parse({ scene: "begin", partner: "Sam" }, { adult: true, active: false }).refused, "partner_not_adult");
  assert.equal(Intimacy.parse({ scene: "begin", partner_adult: "yes" }, { adult: true, active: false }).refused, "partner_not_adult", "only a real true counts");
  assert.equal(Intimacy.parse(begin, { adult: true, active: true }).action, null, "already in a scene");
  assert.equal(Intimacy.parse({ scene: "end" }, { adult: true, active: true }).action, "end");
  assert.equal(Intimacy.parse({ scene: "end" }, { adult: true, active: false }).action, null);
  assert.equal(Intimacy.parse("begin", { adult: true }).action, null);
  assert.equal(Intimacy.parse({ scene: "fly" }, { adult: true }).action, null);
  const p = Intimacy.parse({ scene: "begin", partner_adult: true, partner: "[Sam]{x}" + "y".repeat(80) }, { adult: true });
  assert.ok(p.partner.length <= 40 && !/[\[\]{}]/.test(p.partner));
});

test("apply: begin, end, refusal note, and the gate clears a scene of a non-adult", () => {
  let s = Intimacy.create();
  s = Intimacy.apply(s, Intimacy.parse(begin, { adult: true }), T0, true).state;
  assert.equal(s.scene.partner, "Sam");
  const refused = Intimacy.apply(Intimacy.create(), { action: null, refused: "partner_not_adult" }, T0, true);
  assert.equal(refused.state.scene, null);
  assert.match(refused.notes[0], /adult/);
  assert.equal(Intimacy.apply(s, { action: null, refused: null }, T0, false).state.scene, null);
  assert.equal(Intimacy.apply(s, { action: "end" }, T0, true).state.scene, null);
  assert.ok(s.scene, "the input is not mutated");
});

test("the block exists only with a scene, an adult hero and a wardrobe", () => {
  const w = wardrobe();
  const sheet = null;
  const on = Object.assign(Intimacy.create(), { scene: { sinceMs: T0, partner: "Sam" } });
  assert.equal(Intimacy.block({ state: Intimacy.create(), adult: true, wardrobe: w }), "");
  assert.equal(Intimacy.block({ state: on, adult: false, wardrobe: w }), "", "gate");
  assert.equal(Intimacy.block({ state: on, adult: true, wardrobe: null }), "");
  const text = Intimacy.block({ state: on, adult: true, wardrobe: w, sheet, marks: Marks.create() });
  assert.match(text, /With: Sam \(stated as an adult\)/);
  assert.match(text, /Never write anyone under 18/);
  assert.match(text, /Worn now, outermost first/);
});

test("undressing order goes by layers, outermost first, without jewellery", () => {
  const w = wardrobe();
  const order = Intimacy.undressOrder(w);
  assert.ok(order.length >= 2);
  const layers = order.map((o) => Math.max(...app.CLOTHING_TYPE_BY_ID[w.items[o.id].type].occupies.map((s) => app.CLOTHING_SLOTS[s])));
  for (let i = 1; i < layers.length; i++) assert.ok(layers[i - 1] >= layers[i]);
  assert.ok(order.every((o) => app.CLOTHING_TYPE_BY_ID[w.items[o.id].type].family !== "jewellery"));
});

test("what is bare, hidden marks and the feelings about the body are in the facts", () => {
  let w = wardrobe();
  w = plain(ClothingWear.undress(w, { toLevel: "nude" }).state || w);
  const marks = Marks.create();
  marks.list.push({ id: "m1", kind: "tattoo", spot: "back", side: "centre", size: "large", motif: "dragon", why: null, cause: null, atMs: 0, state: "healed", healUntil: null, inflamedUntil: null, tendedDay: null, feeling: 0, faded: 0, lasered: [] });
  marks.nextId = 2;
  const sheet = { modesty: 80, bodyShame: { belly: 70, thighs: 5, chest: 20, back: 20, upperArms: 20, hips: 20, buttocks: 20, shoulders: 20, forearms: 20 } };
  const on = Object.assign(Intimacy.create("sensual"), { scene: { sinceMs: T0, partner: "Sam" } });
  const text = Intimacy.block({ state: on, adult: true, wardrobe: w, sheet, marks });
  assert.match(text, /Bare now:/);
  assert.match(text, /Marks in view: a large dragon tattoo/);
  assert.match(text, /self-conscious about their belly/);
  assert.match(text, /at ease with their thigh/);
  assert.match(text, /modest by nature/);
  assert.ok(text.includes(INTIMACY_TONES.sensual));
});

test("the tone option falls back to the default and every tone has a rule", () => {
  assert.equal(Intimacy.cleanTone("nonsense"), "explicit");
  assert.equal(Intimacy.cleanTone("veiled"), "veiled");
  assert.deepEqual(Object.keys(INTIMACY_TONES).sort(), ["explicit", "sensual", "veiled"]);
});

test("sanitize keeps a valid state and rejects a broken scene", () => {
  const ok = { tone: "veiled", scene: { sinceMs: T0, partner: "Sam" } };
  assert.deepEqual(plain(Intimacy.sanitize(ok)), ok);
  assert.equal(Intimacy.sanitize({ tone: "x", scene: null }).tone, "explicit");
  assert.equal(Intimacy.sanitize({ tone: "veiled", scene: { sinceMs: "now", partner: "Sam" } }), null);
  assert.equal(Intimacy.sanitize(null), null);
});
