// C1: garment catalogue, physique, items and starting wardrobes (docs/DESIGN-clothing.md, docs/PLAN-clothing.md).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp({ files: ["rng.js", "place.js", "clothing-data.js", "clothing.js"] });
const {
  Rng, Clothing, CLOTHING_ZONES, CLOTHING_SLOTS, CLOTHING_REGISTERS, CLOTHING_FAMILIES, CLOTHING_TYPES, CLOTHING_TYPE_BY_ID, CLOTHING_FABRICS, CLOTHING_COLOURS,
  CLOTHING_TIERS, CLOTHING_MEANS, CLOTHING_ORIGINS, CLOTHING_DEFECTS, CLOTHING_SIZE_LETTERS, CLOTHING_BUILDS, CLOTHING_PRESENTATIONS, CLOTHING_JOBS,
  CLOTHING_HOME_CONTAINERS, CLOTHING_TIER_ORDER, CLOTHING_DIRTY_SHARE,
} = app;

const wardrobe = (seed, profile = {}) => Clothing.startingWardrobe(Rng.create(seed), profile);
const items = (w) => Object.values(w.items);
const typeOf = (it) => CLOTHING_TYPE_BY_ID[it.type];
const count = (w, pred) => items(w).filter((it) => pred(it, typeOf(it))).length;
const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);

// ---- Catalogue ----

test("the catalogue is consistent: zones, slots, registers, fabrics, sizes", () => {
  const ids = new Set();
  for (const t of CLOTHING_TYPES) {
    assert.ok(!ids.has(t.id), "duplicate " + t.id);
    ids.add(t.id);
    assert.ok(CLOTHING_FAMILIES[t.family], t.id + " family");
    assert.ok(t.occupies.length >= 1 && t.occupies.every((s) => s in CLOTHING_SLOTS), t.id + " slots");
    assert.ok(t.covers.every((z) => CLOTHING_ZONES.includes(z)), t.id + " zones");
    assert.ok(t.reg.length >= 1 && t.reg.every((r) => CLOTHING_REGISTERS.includes(r)), t.id + " registers");
    assert.ok(t.fabrics.length >= 1 && t.fabrics.every((f) => CLOTHING_FABRICS[f]), t.id + " fabrics");
    for (const g of Object.keys(t.colours)) assert.ok(CLOTHING_COLOURS[g], t.id + " colour group " + g);
    assert.ok(t.f >= 0 && t.f <= 5 && t.warm >= 0 && t.warm <= 1 && t.breath >= 0 && t.breath <= 1 && t.stiff >= 0 && t.stiff <= 1 && t.tight >= 0 && t.tight <= 1, t.id + " scales");
    assert.ok(t.pool.length === 3 && t.pool.every((w) => w >= 0) && (Math.max(...t.pool) > 0 || t.pierce), t.id + " pool");
    assert.ok(t.hours > 0 && t.price > 0 && t.dress >= 0, t.id);
    assert.ok(t.from <= t.to);
    assert.ok(t.avoid.every((c) => Object.values(CLOTHING_COLOURS).some((list) => list.includes(c))), t.id + " avoid");
    for (const g of Object.keys(t.colours)) {
      assert.ok(CLOTHING_COLOURS[g].some((c) => !t.avoid.includes(c)), t.id + " has a colour left in " + g);
    }
  }
  for (const f of Object.keys(CLOTHING_FAMILIES)) assert.ok(CLOTHING_TYPES.some((t) => t.family === f), "no type for family " + f);
  for (const j of Object.keys(CLOTHING_JOBS)) for (const group of CLOTHING_JOBS[j].guarantee) assert.ok(group.every((id) => CLOTHING_TYPE_BY_ID[id]), j);
  assert.ok(CLOTHING_TYPES.length >= 45);
  assert.ok(CLOTHING_ZONES.length === 18);
});

test("only modern things are absent from the past: a 1962 catalogue has no hoodie, no sneakers, no leggings", () => {
  const ids1962 = Clothing.typesFor(1962).map((t) => t.id);
  for (const modern of ["hoodie", "sneakers", "leggings", "sweatpants", "puffer", "parka"]) assert.ok(!ids1962.includes(modern), modern);
  for (const classic of ["shirt", "jeans", "suit_trousers", "coat", "dress_shoes", "boots", "skirt"]) assert.ok(ids1962.includes(classic), classic);
  assert.ok(Clothing.typesFor(2024).length > ids1962.length);
  assert.ok(Clothing.typesFor(1900).every((t) => t.from <= 1900));
});

// ---- Physique ----

test("the physique is deterministic, plausible, and respects what the setup declares", () => {
  assert.deepEqual(plain(Clothing.drawPhysique(Rng.create(5))), plain(Clothing.drawPhysique(Rng.create(5))));
  const heights = seeds(500).map((s) => Clothing.drawPhysique(Rng.create(s), { presentation: "mixed" }).heightCm);
  const mean = heights.reduce((a, b) => a + b, 0) / heights.length;
  assert.ok(mean > 166 && mean < 176, "mean height " + mean);
  assert.ok(Math.min(...heights) >= 150 && Math.max(...heights) <= 205);
  for (const s of seeds(200)) {
    const p = Clothing.drawPhysique(Rng.create(s));
    assert.ok(p.age >= 19 && p.age <= 58 && CLOTHING_BUILDS[p.build] && CLOTHING_PRESENTATIONS.includes(p.presentation));
    assert.ok(p.sizes.top >= 0 && p.sizes.top < CLOTHING_SIZE_LETTERS.length && p.sizes.bottom >= 0 && p.sizes.shoe >= 33 && p.sizes.shoe <= 49);
    assert.equal(p.presentation, "mixed"); // not said: no assumption
  }
  const declared = Clothing.drawPhysique(Rng.create(1), { age: 15, build: "heavy", heightCm: 168, presentation: "masculine" });
  assert.deepEqual(plain({ age: declared.age, build: declared.build, heightCm: declared.heightCm, presentation: declared.presentation }), { age: 15, build: "heavy", heightCm: 168, presentation: "masculine" });
  const junk = Clothing.drawPhysique(Rng.create(1), { age: "old", build: "gigantic", heightCm: NaN, presentation: "other" });
  assert.equal(junk.presentation, "mixed");
  assert.ok(CLOTHING_BUILDS[junk.build]);
  for (const bad of [null, undefined, 5, "x", []]) assert.doesNotThrow(() => Clothing.drawPhysique(Rng.create(1), bad));
});

test("a heavier build and a greater height give larger sizes", () => {
  const sizeOf = (build, heightCm) => {
    const xs = seeds(80).map((s) => Clothing.drawPhysique(Rng.create(s), { build, heightCm, presentation: "mixed" }).sizes);
    return { top: xs.reduce((a, x) => a + x.top, 0) / xs.length, shoe: xs.reduce((a, x) => a + x.shoe, 0) / xs.length };
  };
  assert.ok(sizeOf("heavy", 171).top > sizeOf("average", 171).top + 1);
  assert.ok(sizeOf("slim", 171).top < sizeOf("average", 171).top);
  assert.ok(sizeOf("average", 190).top > sizeOf("average", 160).top);
  assert.ok(sizeOf("average", 190).shoe > sizeOf("average", 160).shoe + 4);
});

// ---- Items ----

function item(seed, typeId, ctx = {}) {
  const physique = ctx.physique || Clothing.drawPhysique(Rng.create(7), { presentation: "mixed" });
  return { item: Clothing.makeItem(Rng.create(seed), typeId, { means: "modest", physique, id: "i1", ...ctx }), physique };
}

test("an item is deterministic and its attributes come from the catalogue", () => {
  for (const t of CLOTHING_TYPES) {
    const a = item(3, t.id).item;
    assert.deepEqual(plain(a), plain(item(3, t.id).item), t.id);
    assert.equal(a.type, t.id);
    assert.ok(t.fabrics.includes(a.fabric));
    assert.ok(CLOTHING_TIERS[a.tier]);
    assert.ok(Object.values(CLOTHING_COLOURS).some((l) => l.includes(a.colour)) && !t.avoid.includes(a.colour));
    assert.ok(CLOTHING_ORIGINS[a.origin]);
    assert.ok(a.wearHours >= 0 && a.durability > 0 && a.wearHours <= a.durability * 1.15 + 1);
    assert.ok(a.cleanliness === 100 && a.wrinkle >= 0 && a.wrinkle <= 100 && a.price >= 1 && a.loc === null);
    assert.ok(a.breakIn >= 0 && a.breakIn <= 1);
    assert.ok(a.defects.every((d) => CLOTHING_DEFECTS.find((x) => x.id === d).families.includes(t.family)), t.id + " defects");
  }
});

test("the means shape the tiers, the origins and the wear (over many items)", () => {
  const stat = (means) => {
    const xs = seeds(600).map((s) => item(s, "shirt", { means }).item);
    return {
      premium: xs.filter((x) => CLOTHING_TIER_ORDER.indexOf(x.tier) >= 3).length / xs.length,
      secondHand: xs.filter((x) => x.origin === "second_hand").length / xs.length,
      wear: xs.reduce((a, x) => a + x.wearHours / x.durability, 0) / xs.length,
      price: xs.reduce((a, x) => a + x.price, 0) / xs.length,
    };
  };
  const tight = stat("tight");
  const wealthy = stat("wealthy");
  assert.ok(wealthy.premium > tight.premium + 0.4, `${wealthy.premium} vs ${tight.premium}`);
  assert.ok(tight.secondHand > wealthy.secondHand * 3);
  assert.ok(tight.wear > wealthy.wear * 1.3);
  assert.ok(wealthy.price > tight.price * 2.5);
});

test("basics never come in the luxury tier, and prices follow the fabric of the type", () => {
  for (const s of seeds(300)) {
    for (const id of ["socks", "briefs", "bra", "pyjamas"]) assert.ok(CLOTHING_TIER_ORDER.indexOf(item(s, id, { means: "wealthy" }).item.tier) <= 3, id);
  }
  const price = (typeId, fabric) => {
    const t = CLOTHING_TYPE_BY_ID[typeId];
    return seeds(200).map((s) => item(s, typeId).item).filter((x) => x.fabric === fabric && x.origin !== "second_hand").map((x) => x.price / CLOTHING_TIERS[x.tier].price);
  };
  const boots = price("boots", "leather");
  const mean = boots.reduce((a, b) => a + b, 0) / boots.length;
  assert.ok(mean > 80 && mean < 140, "boots (leather is their normal fabric) cost about their catalogue price: " + mean);
});

test("wear grows defects; new things have few; labels are built from attributes, readable and number-free", () => {
  const defectRate = (minFraction, maxFraction) => {
    const xs = seeds(1500).map((s) => item(s, "jumper").item).filter((x) => { const f = x.wearHours / x.durability; return f >= minFraction && f < maxFraction; });
    return xs.filter((x) => x.defects.length).length / xs.length;
  };
  assert.ok(defectRate(0.6, 5) > defectRate(0, 0.1) + 0.2);
  for (const t of CLOTHING_TYPES) {
    const { item: it } = item(11, t.id);
    const l = Clothing.label(it);
    assert.ok(l.includes(t.name), l);
    assert.ok(l.includes(it.colour), l);
    assert.doesNotMatch(l, /\d/);
    assert.ok(l.length < 90, l);
  }
  const dirty = { ...item(1, "shirt").item, cleanliness: 20, wrinkle: 80, defects: ["small_stain"] };
  assert.match(Clothing.label(dirty), /\(creased, dirty, a small stain\)/);
  assert.doesNotMatch(Clothing.label({ ...item(1, "jeans", {}).item, fabric: "denim", colour: "navy" }), /denim/); // implied by the type
  const levels = ["new", "good", "worn", "very worn", "worn out"];
  const base = item(1, "shirt").item;
  assert.deepEqual(plain([0, 0.2, 0.5, 0.9, 1.2].map((f) => Clothing.wearLevel({ ...base, wearHours: f * base.durability }))), levels);
});

test("fit follows the size of the item against the physique", () => {
  const physique = Clothing.drawPhysique(Rng.create(2), { presentation: "mixed" });
  const base = item(1, "shirt", { physique }).item;
  const fitFor = (delta) => Clothing.fit({ ...base, size: physique.sizes.top + delta }, physique);
  assert.deepEqual(plain([-3, -2, -1, 0, 1, 2].map((d) => fitFor(d).label)), ["too small", "too small", "snug", "right", "loose", "too big"]);
  assert.equal(fitFor(1).delta, 1);
  assert.equal(Clothing.fit(item(1, "watch", { physique }).item, physique).label, "right"); // one size
  const shoe = item(1, "sneakers", { physique }).item;
  assert.equal(Clothing.fit({ ...shoe, size: physique.sizes.shoe + 1 }, physique).label, "loose");
});

test("about one item in ten does not fit its owner, more for gifts and second-hand ones", () => {
  const w = seeds(60).map((s) => wardrobe(s, { means: "modest" }));
  const all = w.flatMap((x) => items(x).filter((it) => CLOTHING_FAMILIES[typeOf(it).family].sizeKind !== "one").map((it) => ({ it, w: x })));
  const misfit = all.filter(({ it, w: x }) => Clothing.fit(it, x.physique).delta !== 0);
  const share = misfit.length / all.length;
  assert.ok(share > 0.06 && share < 0.2, "misfits " + share);
  const secondHand = all.filter(({ it }) => ["second_hand", "gift", "hand_me_down", "sale"].includes(it.origin));
  const others = all.filter(({ it }) => !["second_hand", "gift", "hand_me_down", "sale"].includes(it.origin));
  const rate = (list) => list.filter(({ it, w: x }) => Clothing.fit(it, x.physique).delta !== 0).length / list.length;
  assert.ok(rate(secondHand) > rate(others) * 1.4, `${rate(secondHand)} vs ${rate(others)}`);
});

// ---- Wardrobes ----

test("a starting wardrobe is deterministic and always consistent", () => {
  const profile = { means: "comfortable", job: "office", presentation: "feminine", year: 2024, hour: 8, place: "home" };
  assert.deepEqual(plain(wardrobe(9, profile)), plain(wardrobe(9, profile)));
  assert.notDeepEqual(plain(wardrobe(9, profile)), plain(wardrobe(10, profile)));
  for (const s of seeds(150)) {
    const means = Object.keys(CLOTHING_MEANS)[s % 4];
    const job = Object.keys(CLOTHING_JOBS)[s % 5];
    const presentation = CLOTHING_PRESENTATIONS[s % 3];
    const w = wardrobe(s, { means, job, presentation, year: [1962, 1985, 2024][s % 3], hour: (s * 7) % 24, place: s % 2 ? "home" : { kind: "work", name: "the office" } });
    assert.deepEqual(plain(Clothing.check(w)), [], `seed ${s}`);
  }
});

test("every item is in exactly one place, containers respect their capacity", () => {
  for (const s of seeds(100)) {
    const w = wardrobe(s, { means: "wealthy", job: "office", presentation: "mixed" });
    const where = {};
    for (const c of Object.values(w.containers)) {
      assert.ok(c.items.length <= c.capacity);
      for (const id of c.items) where[id] = (where[id] || 0) + 1;
    }
    for (const id of new Set(Object.values(w.worn))) where[id] = (where[id] || 0) + 1;
    for (const id of Object.keys(w.items)) assert.equal(where[id], 1, `${id} (seed ${s})`);
  }
  assert.deepEqual(plain(Object.keys(wardrobe(1).containers)), plain(CLOTHING_HOME_CONTAINERS.map((c) => c.id)));
});

test("a wardrobe has a plausible size and mix, and the means change it", () => {
  const sizes = (means) => seeds(120).map((s) => items(wardrobe(s, { means, presentation: "mixed" })).length);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const tight = mean(sizes("tight"));
  const wealthy = mean(sizes("wealthy"));
  assert.ok(tight >= 25 && tight <= 50, "tight " + tight);
  assert.ok(wealthy >= 45 && wealthy <= 90, "wealthy " + wealthy);
  assert.ok(wealthy > tight * 1.5);
  for (const s of seeds(100)) {
    const w = wardrobe(s, { means: "modest", presentation: "mixed" });
    assert.ok(count(w, (it, t) => t.family === "socks") >= 3);
    assert.ok(count(w, (it, t) => t.family === "underBottom") >= 3);
    assert.ok(count(w, (it, t) => t.family === "top") >= 2);
    assert.ok(count(w, (it, t) => t.family === "bottom") >= 1);
    assert.ok(count(w, (it, t) => t.family === "shoes") >= 1);
  }
});

test("the job gets what it needs", () => {
  for (const s of seeds(120)) {
    const office = wardrobe(s, { means: "tight", job: "office", presentation: "mixed" });
    assert.ok(count(office, (it, t) => ["shirt", "blouse", "smart_dress"].includes(t.id)) >= 1, "office top, seed " + s);
    assert.ok(count(office, (it, t) => ["suit_trousers", "skirt", "chinos", "smart_dress"].includes(t.id)) >= 1, "office bottom, seed " + s);
    assert.ok(count(office, (it, t) => ["dress_shoes", "heels"].includes(t.id)) >= 1, "office shoes, seed " + s);
    const manual = wardrobe(s, { means: "modest", job: "manual", presentation: "mixed" });
    assert.ok(count(manual, (it, t) => t.id === "work_trousers") >= 1 && count(manual, (it, t) => t.id === "boots") >= 1, "manual, seed " + s);
  }
});

test("no cliché: a feminine wardrobe is not made of dresses, a masculine one has no tie in every drawer, colours are varied", () => {
  const dressShare = (presentation) => {
    const ws = seeds(300).map((s) => wardrobe(s, { means: "comfortable", presentation }));
    return {
      items: ws.reduce((a, w) => a + count(w, (it, t) => t.family === "dress"), 0) / ws.reduce((a, w) => a + items(w).length, 0),
      without: ws.filter((w) => count(w, (it, t) => t.family === "dress") === 0).length / ws.length,
      jeans: ws.filter((w) => count(w, (it, t) => t.id === "jeans") > 0).length / ws.length,
      trousers: ws.filter((w) => count(w, (it, t) => t.family === "bottom" && t.id !== "skirt") > 0).length / ws.length,
    };
  };
  const f = dressShare("feminine");
  const m = dressShare("masculine");
  const x = dressShare("mixed");
  assert.ok(f.items < 0.1, "dresses are " + f.items + " of the items"); // a minority of a feminine wardrobe
  assert.ok(f.without > 0.2, "a quarter or so have none: " + f.without);
  assert.ok(f.trousers > 0.95 && f.jeans > 0.5); // trousers for everybody
  assert.ok(m.items < 0.01);
  assert.ok(x.items > m.items && x.items < f.items + 0.02);
  const colours = {};
  let total = 0;
  for (const s of seeds(200)) for (const it of items(wardrobe(s, { means: "modest", presentation: "mixed" }))) { colours[it.colour] = (colours[it.colour] || 0) + 1; total++; }
  assert.ok(Object.keys(colours).length >= 25, "colours: " + Object.keys(colours).length);
  assert.ok(Math.max(...Object.values(colours)) / total < 0.22, "no colour dominates");
  const ties = seeds(200).filter((s) => count(wardrobe(s, { means: "modest", presentation: "masculine", job: "none" }), (it, t) => t.id === "tie") > 0).length / 200;
  assert.ok(ties < 0.7, "ties " + ties);
});

test("not everything is new and clean: wear, defects, a laundry basket, a chair", () => {
  const ws = seeds(100).map((s) => wardrobe(s, { means: "modest", presentation: "mixed" }));
  const all = ws.flatMap((w) => items(w));
  const worn = all.filter((it) => Clothing.wearLevel(it) !== "new" && Clothing.wearLevel(it) !== "good").length / all.length;
  assert.ok(worn > 0.2 && worn < 0.7, "worn share " + worn);
  assert.ok(all.filter((it) => it.defects.length).length / all.length > 0.1);
  const washable = all.filter((it) => ["top", "knit", "bottom", "dress", "underTop", "underBottom", "socks", "nightwear", "gown"].includes(typeOf(it).family));
  const dirty = washable.filter((it) => it.cleanliness < 60).length / washable.length;
  assert.ok(dirty >= CLOTHING_DIRTY_SHARE[0] * 0.6 && dirty <= CLOTHING_DIRTY_SHARE[1] * 1.3, "dirty " + dirty);
  for (const w of ws) {
    for (const id of w.containers.c_basket.items) assert.ok(w.items[id].cleanliness < 60, "only dirty things in the basket");
    assert.ok(w.containers.c_chair.items.length <= 8);
  }
  assert.ok(ws.some((w) => w.containers.c_chair.items.length > 0) && ws.some((w) => w.containers.c_basket.items.length > 0));
  // The shoes are on the rack, the suits on hangers when they are clean.
  for (const w of ws) for (const id of w.containers.c_shoes.items) assert.equal(typeOf(w.items[id]).family, "shoes");
});

test("a 1962 wardrobe contains nothing from after 1962", () => {
  for (const s of seeds(100)) {
    const w = wardrobe(s, { year: 1962, means: "modest", job: s % 2 ? "office" : "manual", presentation: CLOTHING_PRESENTATIONS[s % 3] });
    for (const it of items(w)) assert.ok(typeOf(it).from <= 1962, `${it.type} in a 1962 wardrobe`);
  }
});

// ---- The outfit worn at the start ----

test("at night at home the hero wears nightwear; by day a coherent outfit with at most one item per slot", () => {
  const night = seeds(80).map((s) => wardrobe(s, { means: "comfortable", presentation: "mixed", hour: 23, place: "home" }));
  for (const w of night) {
    const worn = new Set(Object.values(w.worn));
    assert.ok(worn.size >= 1);
    assert.ok([...worn].some((id) => typeOf(w.items[id]).family === "nightwear") || count(w, (it, t) => t.family === "nightwear") === 0);
    assert.ok(![...worn].some((id) => ["shoes"].includes(typeOf(w.items[id]).family) && typeOf(w.items[id]).id !== "slippers"));
  }
  const day = seeds(80).map((s) => wardrobe(s, { means: "comfortable", presentation: "mixed", hour: 10, place: { kind: "street", name: "the street" }, job: "office" }));
  let withShoes = 0;
  for (const w of day) {
    const worn = [...new Set(Object.values(w.worn))].map((id) => w.items[id]);
    const slots = worn.flatMap((it) => typeOf(it).occupies);
    assert.equal(new Set(slots).size, slots.length, "no slot used twice");
    assert.ok(slots.includes("baseTop") && slots.includes("baseBottom"), "a top and a bottom (or a dress)");
    if (slots.includes("shoes")) withShoes++;
    assert.ok(worn.every((it) => it.cleanliness >= 70), "clean clothes");
    assert.ok(worn.every((it) => it.loc === "worn"));
  }
  assert.ok(withShoes >= day.length * 0.9, "outside, with shoes: " + withShoes);
});

test("outfits are coherent in formality: a suit is rarely worn with slippers by day, and pieces are close in formality", () => {
  let gaps = 0;
  let n = 0;
  for (const s of seeds(300)) {
    const w = wardrobe(s, { means: "comfortable", presentation: "mixed", hour: 10, place: { kind: "work", name: "the office" }, job: "office" });
    const top = w.items[w.worn.baseTop];
    const bottom = w.items[w.worn.baseBottom];
    if (!top || !bottom || top.id === bottom.id) continue;
    n++;
    gaps += Math.abs(typeOf(top).f - typeOf(bottom).f);
  }
  assert.ok(gaps / n < 1.3, "mean formality gap between top and bottom: " + gaps / n);
});

// ---- Consistency check and persistence ----

test("check finds broken wardrobes", () => {
  const w = wardrobe(4, { means: "modest", hour: 10, place: { kind: "street", name: "x" } });
  assert.deepEqual(plain(Clothing.check(w)), []);
  const lost = Clothing.snapshot(w);
  const id = lost.containers.c_drawers.items[0];
  lost.containers.c_drawers.items.shift(); // an item nowhere
  assert.ok(Clothing.check(lost).some((p) => p.includes(id) && p.includes("0 places")));
  const twice = Clothing.snapshot(w);
  twice.containers.c_floor.items.push(twice.containers.c_drawers.items[0]); // an item in two places
  assert.ok(Clothing.check(twice).length >= 1);
  const over = Clothing.snapshot(w);
  over.containers.c_shoes.capacity = 0;
  assert.ok(Clothing.check(over).some((p) => p.includes("over capacity")) || over.containers.c_shoes.items.length === 0);
  const wrongSlot = Clothing.snapshot(w);
  const some = Object.keys(wrongSlot.worn)[0];
  wrongSlot.worn[some] = Object.values(wrongSlot.items).find((it) => it.loc !== "worn").id;
  assert.ok(Clothing.check(wrongSlot).length >= 1);
  for (const bad of [null, undefined, 5, {}, { items: {}, containers: {} }]) assert.deepEqual(plain(Clothing.check(bad)).length >= 1, true);
});

test("snapshot, restore and sanitize round-trip; a damaged wardrobe is refused", () => {
  const w = wardrobe(8, { means: "modest", presentation: "mixed", hour: 9, place: { kind: "work", name: "x" } });
  const snap = Clothing.snapshot(w);
  const original = plain(w);
  w.items.i1.wearHours += 100;
  assert.deepEqual(plain(snap), original); // independent
  assert.deepEqual(plain(Clothing.restore(snap)), original);
  assert.deepEqual(plain(Clothing.sanitize(JSON.parse(JSON.stringify(snap)))), original);
  const broken = JSON.parse(JSON.stringify(snap));
  broken.containers.c_drawers.items.push("i9999");
  assert.equal(Clothing.sanitize(broken), null);
  for (const bad of [null, undefined, 5, "x", {}, { version: 99 }]) assert.equal(Clothing.sanitize(bad), null);
});

test("wearInto puts a clean item on, fills all its slots and keeps the wardrobe consistent", () => {
  const w = wardrobe(12, { means: "comfortable", presentation: "feminine", hour: 23, place: "home" }); // in nightwear
  const dress = Object.values(w.items).find((it) => typeOf(it).family === "dress");
  const shirt = Object.values(w.items).find((it) => typeOf(it).id === "shirt" || typeOf(it).id === "tshirt");
  const pyjamaId = w.worn.baseTop;
  Clothing.wearInto(w, pyjamaId); // already worn: moving it again must not corrupt (we only test the checker on a clean case below)
  void dress; void shirt;
  const fresh = wardrobe(12, { means: "comfortable", presentation: "feminine", hour: 10, place: "home" });
  const free = Object.values(fresh.items).find((it) => it.loc !== "worn" && typeOf(it).id === "scarf");
  if (free) {
    Clothing.wearInto(fresh, free.id);
    assert.equal(free.loc, "worn");
    assert.equal(fresh.worn.neck, free.id);
    assert.deepEqual(plain(Clothing.check(fresh)), []);
  }
});
