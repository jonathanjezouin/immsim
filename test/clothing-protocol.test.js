// C5: the protocol with the AI for clothes: prompt block, footer actions, tolerant reading, application, refusals as facts.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const { loadApp, plain } = require("./helpers/load");

const FILES = ["clock.js", "rng.js", "place.js", "weather.js", "body-data.js", "body.js", "clothing-data.js", "clothing.js", "clothing-wear.js", "clothing-comfort.js", "appearance-data.js", "appearance.js", "clothing-protocol.js", "bible.js", "prompts.js"];
const app = loadApp({ files: FILES });
const { Rng, Clothing, ClothingWear, ClothingComfort, ClothingProtocol, Appearance, CLOTHING_ACTIONS, CLOTHING_MAX_ACTIONS, CLOTHING_MAX_LISTED, CLOTHING_TYPE_BY_ID, CLOTHING_BUILDS } = app;

const HOME = { kind: "home", name: "the flat" };
const WORK = { kind: "work", name: "the office" };
const STREET = { kind: "street", name: "the street" };
const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);
const stripIds = (text) => text.replace(/\[i\d+\]/g, "").replace(/\bc_[\w:]+/g, "");

// A small controlled wardrobe (as in clothing-wear.test.js): everything clean, right size.
function world(spec) {
  const physique = Clothing.drawPhysique(Rng.create(1), { presentation: "mixed", build: "average", heightCm: 171, age: 30 });
  const state = { version: 1, nextId: 1, profile: {}, physique, items: {}, containers: Clothing.homeContainers(), worn: {}, skin: { feet: 0, hips: 0, neck: 0 } };
  const rng = Rng.create(5);
  const ids = {};
  for (const [loc, types] of Object.entries(spec)) {
    for (const t of types) {
      const it = Clothing.makeItem(rng, t, { means: "modest", physique, id: "i" + state.nextId++ });
      const kind = app.CLOTHING_FAMILIES[CLOTHING_TYPE_BY_ID[t].family].sizeKind;
      if (kind !== "one") it.size = physique.sizes[kind];
      Object.assign(it, { cleanliness: 100, wrinkle: 0, defects: [], wearHours: 10, breakIn: 1, wet: 0, smell: 0, strain: 0 });
      state.items[it.id] = it;
      (ids[t] = ids[t] || []).push(it.id);
      if (loc === "worn") { it.loc = "worn"; for (const s of CLOTHING_TYPE_BY_ID[t].occupies) state.worn[s] = it.id; } else { it.loc = loc; state.containers[loc].items.push(it.id); }
    }
  }
  return { state, id: (t, n = 0) => ids[t][n] };
}
const SPEC = { worn: ["briefs", "undershirt", "socks", "shirt", "chinos", "dress_shoes"], c_wardrobe: ["blazer", "coat"], c_drawers: ["tshirt", "jeans", "jumper"], c_basket: ["socks"], c_shoes: ["sneakers"] };
const problems = (w) => plain(Clothing.check(w));
const apply = (w, raw, place = HOME) => ClothingProtocol.applyActions(w, ClothingProtocol.parseActions(raw).actions, { place });

// ---- Reading references ----

test("item references: ids in any form, or a label", () => {
  const r = (x) => plain(ClothingProtocol.itemRef(x));
  for (const form of [12, "12", "i12", "I12", "[i12]", " [ i12 ] ", "[12]"]) assert.deepEqual(r(form), { id: "i12" }, String(form));
  assert.deepEqual(r("the white shirt"), { label: "the white shirt" });
  for (const bad of [null, undefined, "", "   ", -3, 1.5, {}, [], true]) assert.equal(ClothingProtocol.itemRef(bad), null, String(bad));
  assert.equal(r("x".repeat(500)).label.length, 80);
});

test("resolving an item by id or by label: unique, ambiguous, unknown", () => {
  const w = world(SPEC);
  const shirt = w.id("shirt");
  assert.deepEqual(plain(ClothingProtocol.resolveItem(w.state, { id: shirt })), { id: shirt });
  assert.equal(ClothingProtocol.resolveItem(w.state, { id: "i999" }).reason, "unknown_item");
  const label = Clothing.label(w.state.items[shirt]);
  assert.deepEqual(plain(ClothingProtocol.resolveItem(w.state, { label: label.toUpperCase() })), { id: shirt });
  assert.deepEqual(plain(ClothingProtocol.resolveItem(w.state, { label: "shirt" })), { id: shirt }); // the only one of that type
  assert.deepEqual(plain(ClothingProtocol.resolveItem(w.state, { label: "blazer" })), { id: w.id("blazer") });
  const amb = ClothingProtocol.resolveItem(w.state, { label: "socks" }); // two pairs
  assert.equal(amb.reason, "ambiguous");
  assert.equal(amb.candidates.length, 2);
  assert.equal(ClothingProtocol.resolveItem(w.state, { label: "a purple unicorn onesie" }).reason, "unknown_item");
  assert.equal(ClothingProtocol.resolveItem(w.state, null).reason, "unknown_item");
  assert.equal(ClothingProtocol.resolveItem(w.state, { label: "" }).reason, "unknown_item");
});

test("containers by id or by name", () => {
  const w = world(SPEC);
  assert.deepEqual(plain(ClothingProtocol.resolveContainer(w.state, { id: "c_chair" })), { id: "c_chair" });
  assert.deepEqual(plain(ClothingProtocol.resolveContainer(w.state, { label: "the laundry basket" })), { id: "c_basket" });
  assert.deepEqual(plain(ClothingProtocol.resolveContainer(w.state, { label: "chair" })), { id: "c_chair" });
  assert.equal(ClothingProtocol.resolveContainer(w.state, { label: "the moon" }).reason, "unknown_container");
  assert.equal(ClothingProtocol.resolveContainer(w.state, { id: "c_nowhere" }).reason, "unknown_container");
  assert.equal(ClothingProtocol.resolveContainer(w.state, null).reason, "unknown_container");
});

// ---- Reading the footer ----

test("a clean footer gives clean actions", () => {
  const r = ClothingProtocol.parseActions([
    { action: "remove", item: "i4", to: "c_chair" }, { action: "wear", item: 7 }, { action: "move", item: "[i9]", to: "c_basket" },
    { action: "adjust", item: "i4", key: "sleeves", value: "rolled" }, { action: "undress", which: "all" }, { action: "dress", items: ["i1", 2, "[i3]"] },
  ]);
  assert.deepEqual(plain(r.ignored), []);
  assert.deepEqual(plain(r.actions.map((a) => a.action)), ["remove", "wear", "move", "adjust", "undress", "dress"]);
  assert.deepEqual(plain(r.actions[0]), { action: "remove", when: "before", item: { id: "i4" }, to: { id: "c_chair" } });
  assert.deepEqual(plain(r.actions[3]), { action: "adjust", when: "before", item: { id: "i4" }, key: "sleeves", value: "rolled" });
  assert.equal(ClothingProtocol.parseActions([{ action: "remove", item: "i1", when: "After" }]).actions[0].when, "after");
  assert.equal(ClothingProtocol.parseActions([{ action: "remove", item: "i1", when: "yesterday" }]).actions[0].when, "before");
  assert.equal(r.actions[4].which, "all");
  assert.deepEqual(plain(r.actions[5].items), [{ id: "i1" }, { id: "i2" }, { id: "i3" }]);
});

test("the reading is tolerant: synonyms, one object instead of a list, true as text, labels", () => {
  const p = (raw) => ClothingProtocol.parseActions(raw);
  assert.deepEqual(plain(p([{ action: "put on", item: "i1" }, { action: "Take-Off", item: "i2" }, { action: "put_away", item: "i3", to: "the chair" }]).actions.map((a) => a.action)), ["wear", "remove", "move"]);
  assert.equal(p({ action: "wear", item: "i1" }).actions.length, 1);
  assert.equal(p([{ action: "adjust", item: "i1", key: "TUCKED", value: "true" }]).actions[0].value, true);
  assert.equal(p([{ action: "adjust", item: "i1", key: "buttons", value: " Open " }]).actions[0].value, "open");
  assert.deepEqual(plain(p([{ action: "wear", item: "the grey jumper" }]).actions[0].item), { label: "the grey jumper" });
  assert.deepEqual(plain(p([{ action: "move", item: "i1", to: "the laundry basket" }]).actions[0].to), { label: "the laundry basket" });
  assert.equal(p([{ action: "undress" }]).actions[0].which, "clothes");
  assert.equal(p([{ action: "undress", which: "naked" }]).actions[0].which, "all");
  assert.deepEqual(plain(p([{ action: "undress", items: ["i1", "i2"] }]).actions[0].items), [{ id: "i1" }, { id: "i2" }]);
  assert.deepEqual(plain(p([{ action: "dress", item: "i1" }]).actions[0].items), [{ id: "i1" }]);
});

test("what cannot be read is ignored with a reason: unknown action, no item, no destination, junk, too many", () => {
  const r = ClothingProtocol.parseActions([
    { action: "teleport", item: "i1" }, { action: "wear" }, { action: "move", item: "i1" }, { action: "adjust", item: "i1" }, { action: "adjust", item: "i1", key: "x", value: {} },
    null, "wear", 5, [], { action: "dress", items: [] }, { item: "i1" },
  ]);
  assert.deepEqual(plain(r.actions), []);
  assert.equal(r.ignored.length, 11);
  const many = ClothingProtocol.parseActions(Array.from({ length: 12 }, (_, i) => ({ action: "wear", item: "i" + i })));
  assert.equal(many.actions.length, CLOTHING_MAX_ACTIONS);
  assert.equal(many.ignored.length, 12 - CLOTHING_MAX_ACTIONS);
  for (const bad of [null, undefined, "wear", 5, true]) assert.deepEqual(plain(ClothingProtocol.parseActions(bad).actions), []);
});

test("fuzz: reading never throws and always returns clean, bounded actions", () => {
  const rng = Rng.create(31);
  const atoms = () => [null, undefined, true, false, 0, 7, -1, 1.5, "", "i1", "[i2]", "wear", "remove", "move", "adjust", "undress", "dress", "buttons", "open", "c_chair", "all", [], {}, NaN];
  const junk = (depth = 0) => {
    const roll = rng.int(0, 6);
    if (depth > 2 || roll < 3) return rng.pick(atoms());
    if (roll === 3) return Array.from({ length: rng.int(0, 5) }, () => junk(depth + 1));
    const o = {};
    for (const k of ["action", "item", "items", "to", "key", "value", "which"]) if (rng.chance(0.6)) o[k] = junk(depth + 1);
    return o;
  };
  const w = world(SPEC);
  for (let i = 0; i < 1500; i++) {
    const raw = rng.chance(0.7) ? Array.from({ length: rng.int(0, 10) }, () => junk()) : junk();
    let r;
    assert.doesNotThrow(() => { r = ClothingProtocol.parseActions(raw); }, JSON.stringify(raw));
    assert.ok(r.actions.length <= CLOTHING_MAX_ACTIONS);
    for (const a of r.actions) assert.ok(CLOTHING_ACTIONS.includes(a.action));
    let applied;
    assert.doesNotThrow(() => { applied = ClothingProtocol.applyActions(w.state, r.actions, { place: HOME }); }, JSON.stringify(raw));
    assert.deepEqual(problems(applied.state), []);
    assert.ok(applied.minutes >= 0 && applied.released >= 0);
  }
});

// ---- Applying the actions ----

test("actions are applied in order, with times and relief, and the wardrobe stays consistent", () => {
  const w = world(SPEC);
  const r = apply(w.state, [
    { action: "remove", item: w.id("dress_shoes") },
    { action: "wear", item: w.id("sneakers") },
    { action: "remove", item: w.id("chinos") },
    { action: "wear", item: w.id("jeans") },
  ]);
  assert.equal(r.refusals.length, 0);
  assert.equal(r.results.length, 4);
  assert.equal(r.state.worn.shoes, w.id("sneakers"));
  assert.equal(r.state.worn.baseBottom, w.id("jeans"));
  assert.equal(r.state.items[w.id("dress_shoes")].loc, "c_shoes");
  assert.equal(r.state.items[w.id("chinos")].loc, "c_chair");
  assert.ok(r.minutes > 4 && r.minutes < 12, "time " + r.minutes);
  assert.deepEqual(problems(r.state), []);
  assert.deepEqual(plain(w.state.worn), plain(world(SPEC).state.worn)); // the input is untouched
});

test("the order inside a footer matters: taking the blazer off first lets the shirt come off", () => {
  const w = world({ worn: ["undershirt", "shirt", "chinos", "blazer"], c_drawers: ["tshirt"] });
  const wrong = apply(w.state, [{ action: "remove", item: w.id("shirt") }]); // the wrong order still works: what is over it comes off first, and the AI is told
  assert.equal(wrong.results[0].ok, true);
  assert.equal(wrong.state.items[w.id("blazer")].loc !== "worn", true);
  assert.match(wrong.notes.join(" "), /blazer.*had to come off first/);
  const right = apply(w.state, [{ action: "remove", item: w.id("blazer") }, { action: "remove", item: w.id("shirt") }, { action: "wear", item: w.id("tshirt") }]);
  assert.equal(right.refusals.length, 0);
  assert.equal(right.state.worn.baseTop, w.id("tshirt"));
});

test("a refusal changes nothing and the other actions go on; references by label work", () => {
  const w = world(SPEC);
  const r = apply(w.state, [
    { action: "wear", item: w.id("shirt") }, // already worn
    { action: "wear", item: "the unicorn onesie" },
    { action: "remove", item: "socks" }, // two pairs: ambiguous
    { action: "remove", item: "shirt" }, // by label, covered by nothing: fine
    { action: "move", item: w.id("jeans"), to: "the moon" },
    { action: "adjust", item: w.id("chinos"), key: "buttons", value: "open" }, // not adjustable
  ]);
  assert.deepEqual(plain(r.results.map((x) => x.reason)), ["already_worn", "unknown_item", "ambiguous", null, "unknown_container", "not_adjustable"]);
  assert.equal(r.refusals.length, 5);
  assert.equal(r.state.items[w.id("shirt")].loc, "c_chair");
  assert.equal(r.state.items[w.id("tshirt")].loc, "c_drawers");
  assert.deepEqual(problems(r.state), []);
});

test("away from home the wardrobe at home is out of reach; things left behind stay behind", () => {
  const w = world(SPEC);
  const r = apply(w.state, [{ action: "wear", item: w.id("coat") }, { action: "remove", item: w.id("dress_shoes") }], WORK);
  assert.equal(r.results[0].reason, "unreachable");
  assert.equal(r.results[1].ok, true);
  assert.ok(r.state.items[w.id("dress_shoes")].loc.startsWith("c_here:work:"));
  const back = apply(r.state, [{ action: "wear", item: w.id("dress_shoes") }], HOME);
  assert.equal(back.results[0].reason, "unreachable");
});

test("dress and undress as one action, with a list or a scope; failures are reported", () => {
  const w = world({ c_drawers: ["tshirt", "jeans", "socks"], c_shoes: ["sneakers"], worn: ["briefs"] });
  const dressed = apply(w.state, [{ action: "dress", items: [w.id("sneakers"), w.id("jeans"), w.id("tshirt"), w.id("socks")] }]);
  assert.equal(dressed.results[0].ok, true);
  assert.equal(Object.keys(dressed.state.worn).length, 5); // underwear, socks, top, bottom, shoes
  assert.deepEqual(problems(dressed.state), []);
  const partly = apply(w.state, [{ action: "dress", items: [w.id("jeans"), "i999"] }]);
  assert.equal(partly.results[0].ok, false);
  assert.equal(partly.state.worn.baseBottom, w.id("jeans")); // what could be done was done
  const all = apply(dressed.state, [{ action: "undress", which: "all" }]);
  assert.deepEqual(plain(all.state.worn), {});
  const some = apply(dressed.state, [{ action: "undress", items: [w.id("tshirt")] }]);
  assert.equal(some.state.worn.baseTop, undefined);
  assert.equal(apply(w.state, [{ action: "dress", items: ["i999"] }]).results[0].reason, "unknown_item");
});

test("taking a garment off reports what it relieved, for the body", () => {
  const w = world({ worn: ["panties", "bra", "socks", "blouse", "skirt", "heels"] });
  const worn = ClothingComfort.advance(w.state, 480, { activity: "walk", ambient: { tempC: 21, indoor: true, exposure: 0, wetFactor: 0 }, hero: { sensitivity: 1 } }).state;
  const r = apply(worn, [{ action: "remove", item: w.id("heels") }]);
  assert.ok(r.released > 3, "released " + r.released);
});

// ---- Facts for the prompt ----

test("a refusal comes back as a sentence with the name of the garment, never an id or a number", () => {
  const w = world(SPEC);
  const refusals = apply(w.state, [
    { action: "wear", item: w.id("shirt") }, { action: "wear", item: "the unicorn onesie" }, { action: "remove", item: "socks" }, { action: "move", item: w.id("jeans"), to: "the moon" },
    { action: "adjust", item: w.id("chinos"), key: "buttons", value: "open" }, { action: "wear", item: w.id("shirt") },
  ], HOME).refusals;
  const lines = ClothingProtocol.refusalsToPrompt(w.state, refusals);
  assert.ok(lines.length >= 4, "lines: " + lines.length);
  assert.match(lines[0], /shirt.* is already worn/);
  assert.match(lines[1], /no garment called "the unicorn onesie"/);
  assert.match(lines[2], /could mean several garments: .*socks/);
  for (const l of lines) { assert.doesNotMatch(l, /\[i\d+\]|\bi\d+\b/); }
  const away = apply(w.state, [{ action: "wear", item: w.id("coat") }], WORK).refusals;
  assert.match(ClothingProtocol.refusalsToPrompt(w.state, away)[0], /The .*coat is at home, out of reach here\./);
  const cw = world({ worn: ["undershirt", "shirt", "blazer"] });
  assert.match(ClothingProtocol.refusalsToPrompt(cw.state, [{ action: "wear", reason: "covered_by", blockedBy: [cw.id("blazer")], item: cw.id("shirt") }])[0], /blazer is over it/);
  assert.deepEqual(plain(ClothingProtocol.refusalsToPrompt(w.state, [])), []);
  assert.deepEqual(plain(ClothingProtocol.refusalsToPrompt(w.state, undefined)), []);
  assert.equal(ClothingProtocol.refusalsToPrompt(w.state, [{ reason: "something odd" }])[0], "That could not be done.");
});

test("comfort facts: garments that hurt, the cold, wet clothes, sore feet; plurals agree", () => {
  const w = world({ worn: ["panties", "bra", "socks", "blouse", "skirt", "heels"] });
  w.state.items[w.id("heels")].breakIn = 0;
  const p = ClothingComfort.profile(w.state, { ambient: { tempC: -3, indoor: false, exposure: 1, wetFactor: 0 }, activity: "walk", hero: { sensitivity: 1 } });
  w.state.skin.feet = 70;
  const p2 = ClothingComfort.profile(w.state, { ambient: { tempC: -3, indoor: false, exposure: 1, wetFactor: 0 }, activity: "walk", hero: { sensitivity: 1 } });
  const facts = ClothingProtocol.comfortFacts(w.state, p2);
  assert.ok(facts.some((f) => /heels are (uncomfortable|painful|slightly uncomfortable)/.test(f)), facts.join("|"));
  assert.ok(facts.some((f) => /the hero is (freezing|cold)/.test(f)));
  assert.ok(facts.some((f) => /the feet are blistered/.test(f)));
  assert.ok(p.itemNotes.length >= 1);
  const wet = world({ worn: ["tshirt", "jeans"] });
  for (const it of Object.values(wet.state.items)) it.wet = 100;
  assert.ok(ClothingProtocol.comfortFacts(wet.state, ClothingComfort.profile(wet.state, { ambient: { tempC: 12, indoor: false, exposure: 1 }, activity: "walk", hero: {} })).some((f) => /wet/.test(f)));
  const calm = world({ worn: ["tshirt", "jeans", "sneakers"] });
  assert.deepEqual(plain(ClothingProtocol.comfortFacts(calm.state, ClothingComfort.profile(calm.state, { ambient: { tempC: 21, indoor: true }, activity: "idle", hero: {} }))), []);
});

test("exposure facts name the level and the visible zones", () => {
  assert.deepEqual(plain(ClothingProtocol.exposureFacts(world({ worn: ["briefs", "undershirt", "socks", "shirt", "chinos", "dress_shoes"] }).state)), []);
  assert.deepEqual(plain(ClothingProtocol.exposureFacts(world({ worn: [] }).state)), ["The hero is not wearing anything."]);
  assert.deepEqual(plain(ClothingProtocol.exposureFacts(world({ worn: ["briefs"] }).state)), ["The hero is in underwear."]);
  const f = ClothingProtocol.exposureFacts(world({ worn: ["tank", "shorts"] }).state);
  assert.match(f.join(" "), /Visible: .*upper arms \(bare\)/);
  const tights = ClothingProtocol.exposureFacts(world({ worn: ["tights", "smart_dress"] }).state).join(" ");
  assert.match(tights, /calves \(seen through\)/);
});

// ---- The prompt block ----

const ctxFor = (w, extra = {}) => ({ wardrobe: w, place: HOME, climate: "oceanic", seed: 4, clockMs: Date.UTC(2024, 0, 10, 9), job: "office", ...extra });

test("the block carries the weather, what is worn and within reach with ids, the exposure, the comfort and the appearance", () => {
  const w = world(SPEC);
  const sheet = Appearance.drawSheet(Rng.create(2), {}, { means: "modest", job: "office" });
  const text = ClothingProtocol.block(ctxFor(w.state, { sheet, place: WORK }));
  assert.match(text, /^# Clothes, weather and appearance/);
  assert.match(text, /\nWeather: (It is|Outside it is) /);
  assert.match(text, new RegExp(`Wearing: .*\\[${w.id("shirt")}\\] .*shirt`));
  assert.match(text, /Other clothes are at home, out of reach here\./); // at work
  assert.match(text, /Rules for the clothes/);
  assert.match(text, /Never invent a garment/);
  const home = ClothingProtocol.block(ctxFor(w.state));
  assert.match(home, new RegExp(`In the wardrobe \\(c_wardrobe\\): \\[${w.id("blazer")}\\] .*blazer`));
  assert.match(home, /In the chest of drawers \(c_drawers\): .*tshirt|t-shirt/);
  assert.match(home, /In the laundry basket \(c_basket\)/);
  assert.doesNotMatch(home, /out of reach/);
  assert.match(text, /To people here the hero looks|The hero feels/);
  const none = ClothingProtocol.block({ wardrobe: null });
  assert.equal(none, "");
});

test("the block never contains a number other than the ids", () => {
  for (const s of seeds(40)) {
    const w = Clothing.startingWardrobe(Rng.create(s), { means: ["tight", "modest", "comfortable", "wealthy"][s % 4], job: ["office", "manual", "none"][s % 3], presentation: ["feminine", "masculine", "mixed"][s % 3], hour: (s * 3) % 24, place: s % 2 ? "home" : WORK });
    const sheet = Appearance.drawSheet(Rng.create(s), {}, {});
    for (const place of [HOME, WORK, STREET]) {
      const text = ClothingProtocol.block(ctxFor(w, { place, sheet, climate: ["temperate", "arid", "subarctic", "tropical"][s % 4], seed: s, clockMs: Date.UTC(2024, s % 12, 10, (s * 5) % 24), refusals: [{ action: "wear", ok: false, reason: "unknown_item", ref: { label: "a hat" } }] }));
      assert.doesNotMatch(stripIds(text), /\d/, `seed ${s}: ${stripIds(text).match(/.{0,30}\d.{0,30}/)}`);
    }
  }
});

test("the list of garments is capped, what is worn is always listed, the rest is said to be not listed", () => {
  const w = world({ worn: ["tshirt", "jeans", "sneakers"], c_drawers: Array.from({ length: 30 }, () => "socks"), c_floor: Array.from({ length: 30 }, () => "tshirt") });
  const text = ClothingProtocol.block(ctxFor(w.state));
  const ids = text.match(/\[i\d+\]/g) || [];
  assert.ok(ids.length <= CLOTHING_MAX_LISTED + 3 + 1, "listed " + ids.length);
  assert.match(text, /more not listed|more clothes, not listed/);
  for (const id of Object.values(w.state.worn)) assert.ok(text.includes(`[${id}]`));
  // but the AI can still name any reachable item
  const unlisted = w.state.containers.c_floor.items[w.state.containers.c_floor.items.length - 1];
  assert.equal(ClothingProtocol.resolveItem(w.state, { id: unlisted }).id, unlisted);
});

test("the refusals of the previous turn are told, in the block", () => {
  const w = world(SPEC);
  const refusals = apply(w.state, [{ action: "wear", item: "the unicorn onesie" }]).refusals;
  const text = ClothingProtocol.block(ctxFor(w.state, { refusals }));
  assert.match(text, /Last turn the app could not do: There is no garment called "the unicorn onesie"/);
  assert.doesNotMatch(ClothingProtocol.block(ctxFor(w.state)), /Last turn/);
});

test("without a climate or a looks sheet the block still works", () => {
  const w = world(SPEC);
  const text = ClothingProtocol.block({ wardrobe: w.state, place: null });
  assert.doesNotMatch(text, /Weather:/);
  assert.match(text, /Wearing:/);
  assert.doesNotMatch(text, /To people here/);
});

// ---- The footer ----

test("the prompt additions describe the actions and the first-turn fields", () => {
  assert.match(ClothingProtocol.jsonFields, /"clothing": \[\{"action": <action>, "item": <id>\}\]/);
  assert.match(ClothingProtocol.formatLines.join(" "), /wear .*remove .*move .*adjust .*undress .*dress/);
  assert.match(ClothingProtocol.initJsonFields, /"climate".*"physique".*"means".*"job"/);
  assert.match(ClothingProtocol.initFormatLines.join(" "), /only what the setup description states/);
  const prompt = app.buildNarrationPrompt({ description: "x", bible: app.emptyBible(), clockMs: Date.UTC(2024, 0, 1), turns: [], action: "I wait.", isInit: false, body: { block: "# B", jsonFields: ClothingProtocol.jsonFields, formatLines: ClothingProtocol.formatLines } });
  assert.match(prompt, /"update": \[<section ids>\], "clothing": \[/);
  assert.match(prompt, /- clothing: EVERY change of clothes/);
});

test("the first-turn fields are read and checked: climate, physique, means, job", () => {
  const p = (raw) => plain(ClothingProtocol.parseInit(raw));
  const full = p({ climate: "mediterranean", hemisphere: "south", physique: { age: 15, build: "Heavy", heightCm: 168, presentation: "masculine", looks: "Plain", selfEsteem: "Shy" }, means: "Tight", job: "student" });
  assert.deepEqual(full, { climate: { type: "mediterranean", hemisphere: "south" }, declared: { age: 15, build: "heavy", heightCm: 168, presentation: "masculine", looks: "plain", selfEsteem: "shy" }, means: "tight", job: "student", jobTitle: null, workplace: null });
  assert.deepEqual(p({}), { climate: { type: "temperate", hemisphere: "north" }, declared: {}, means: null, job: null, jobTitle: null, workplace: null });
  assert.deepEqual([p({ jobTitle: " baker ", workplace: "Marlow's bakery" }).jobTitle, p({ jobTitle: " baker ", workplace: "Marlow's bakery" }).workplace], ["baker", "Marlow's bakery"]);
  assert.equal(p({ jobTitle: "a\nb", workplace: 5 }).jobTitle, null);
  assert.equal(p({ jobTitle: "a\nb", workplace: 5 }).workplace, null);
  const junk = p({ climate: 5, physique: { age: "old", build: "gigantic", heightCm: 5000, presentation: "other", looks: "gorgeous" }, means: "rich", job: "astronaut" });
  assert.deepEqual(junk.declared, { heightCm: 220 });
  assert.equal(junk.means, null);
  assert.equal(junk.job, null);
  assert.equal(junk.climate.type, "temperate");
  for (const bad of [null, undefined, "x", 5, [], { physique: "tall" }]) assert.doesNotThrow(() => ClothingProtocol.parseInit(bad));
  // what is declared feeds the generators
  const sheet = Appearance.drawSheet(Rng.create(1), full.declared, { means: full.means, job: full.job });
  const w = Clothing.startingWardrobe(Rng.create(1), { year: 2024, means: full.means, job: full.job, declared: full.declared });
  assert.equal(w.physique.age, 15);
  assert.equal(w.physique.build, "heavy");
  assert.equal(w.physique.presentation, "masculine");
  assert.ok(sheet.selfEsteem < 5);
  assert.ok(Object.keys(CLOTHING_BUILDS).includes(full.declared.build));
});

// ---- A whole exchange ----

test("a reply in the format of the prompt is understood, applied, and the refusals are told at the next turn", () => {
  const w = world(SPEC);
  const reply = {
    durationMinutes: 6, update: [],
    clothing: [{ action: "remove", item: `[${w.id("dress_shoes")}]`, to: "the shoe rack" }, { action: "wear", item: w.id("sneakers") }, { action: "wear", item: "the red dress" }],
  };
  const parsed = ClothingProtocol.parseActions(reply.clothing);
  const out = ClothingProtocol.applyActions(w.state, parsed.actions, { place: HOME });
  assert.equal(out.state.worn.shoes, w.id("sneakers"));
  assert.equal(out.refusals.length, 1);
  const next = ClothingProtocol.block(ctxFor(out.state, { refusals: out.refusals }));
  assert.match(next, /no garment called "the red dress"/);
  assert.match(next, new RegExp(`\\[${w.id("sneakers")}\\] [^;]*sneakers`));
  assert.doesNotMatch(next.split("Wearing:")[1].split("\n")[0], new RegExp(`\\[${w.id("dress_shoes")}\\]`)); // no longer worn
});

test("random wardrobes, places and random footers: the block and the application never throw and keep the wardrobe consistent", () => {
  const rng = Rng.create(99);
  for (const s of seeds(40)) {
    let w = Clothing.startingWardrobe(Rng.create(s), { means: "modest", job: "office", presentation: "mixed", hour: (s * 5) % 24, place: s % 2 ? "home" : WORK });
    for (let step = 0; step < 8; step++) {
      const ids = Object.keys(w.items);
      const place = rng.pick([HOME, WORK, STREET]);
      const raw = Array.from({ length: rng.int(0, 6) }, () => {
        const a = rng.pick(["wear", "remove", "move", "adjust", "undress", "dress", "nonsense"]);
        return { action: a, item: rng.chance(0.15) ? "something" : rng.pick(ids), items: [rng.pick(ids), rng.pick(ids)], to: rng.pick(["c_chair", "c_basket", "the floor", "c_nowhere"]), key: rng.pick(["buttons", "sleeves", "tucked"]), value: rng.pick(["open", "closed", "rolled", true]), which: rng.pick(["all", "clothes"]) };
      });
      const r = ClothingProtocol.applyActions(w, ClothingProtocol.parseActions(raw).actions, { place });
      w = r.state;
      assert.deepEqual(problems(w), []);
      assert.doesNotThrow(() => ClothingProtocol.block(ctxFor(w, { place, refusals: r.refusals, clockMs: Date.UTC(2024, s % 12, 5, step * 3) })));
    }
  }
});

// ---- The local mock AI speaks the same protocol ----

test("dev/mock-ai.js reads the ids in the prompt and answers with clothing actions the protocol accepts", async () => {
  const sandbox = { setTimeout, clearTimeout, window: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "dev", "mock-ai.js"), "utf8"), sandbox);
  const ask = (instruction) => new Promise((resolve) => {
    let text = "";
    sandbox.window.ai({ instruction, onChunk: (d) => { text += d.textChunk; }, onFinish: () => resolve(text) });
  });
  const w = world({ worn: ["briefs", "undershirt", "socks", "shirt", "chinos", "dress_shoes"], c_shoes: ["sneakers"], c_drawers: ["jumper"] });
  const body = { block: ClothingProtocol.block(ctxFor(w.state)), jsonFields: ClothingProtocol.jsonFields, formatLines: ClothingProtocol.formatLines };
  const prompt = (action) => app.buildNarrationPrompt({ description: "x", bible: app.emptyBible(), clockMs: Date.UTC(2024, 0, 10, 9), turns: [], action, isInit: false, body });
  const reply = app.parseNarrationReply(await ask(prompt("I take off my shoes and put on my sneakers.")));
  const actions = ClothingProtocol.parseActions(reply.footer.clothing);
  assert.deepEqual(plain(actions.actions.map((a) => a.action)), ["remove", "wear"]);
  const out = ClothingProtocol.applyActions(w.state, actions.actions, { place: HOME });
  assert.equal(out.refusals.length, 0);
  assert.equal(out.state.worn.shoes, w.id("sneakers"));
  const sleeves = app.parseNarrationReply(await ask(prompt("I roll up my sleeves.")));
  const rolled = ClothingProtocol.applyActions(w.state, ClothingProtocol.parseActions(sleeves.footer.clothing).actions, { place: HOME });
  assert.equal(rolled.state.items[w.id("shirt")].adj.sleeves, "rolled");
  const none = app.parseNarrationReply(await ask(prompt("I look around.")));
  assert.deepEqual(plain(none.footer.clothing), []);
  const initReply = app.parseNarrationReply(await ask(app.buildNarrationPrompt({ description: "x", bible: app.emptyBible(), clockMs: null, turns: [], action: "x", isInit: true, body: { block: "# B", jsonFields: "", formatLines: [] } })));
  const init = ClothingProtocol.parseInit(initReply.footer);
  assert.equal(init.climate.type, "oceanic");
  assert.equal(init.declared.age, 40);
  assert.equal(init.means, "modest");
  assert.equal(init.job, "none");
});

test("the Wearing list is outermost first, and the rules tell the AI to take garments off from the outside in", () => {
  const w = world({ worn: ["undershirt", "shirt", "chinos", "blazer"] });
  const text = ClothingProtocol.block(ctxFor(w.state));
  const line = text.split("\n").find((l) => l.startsWith("Wearing:"));
  assert.ok(line.indexOf(`[${w.id("blazer")}]`) < line.indexOf(`[${w.id("shirt")}]`));
  assert.ok(line.indexOf(`[${w.id("shirt")}]`) < line.indexOf(`[${w.id("undershirt")}]`));
  assert.match(text, /come off from the outside in/);
});

test("wear takes off what is in the slot first and says so (the pyjamas when the shirt goes on)", () => {
  const w = world(SPEC);
  const r = apply(w.state, [{ action: "wear", item: w.id("tshirt") }]);
  assert.equal(r.results[0].ok, true);
  assert.equal(r.state.worn.baseTop, w.id("tshirt"));
  assert.notEqual(r.state.items[w.id("shirt")].loc, "worn");
  assert.match(r.notes.join(" "), /to put on the .*tshirt|t-shirt.*had to come off first/i);
});
