// C3: comfort of the worn clothes, temperature, wet and dirt, skin trouble, and the relief when a garment comes off.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp({ files: ["clock.js", "rng.js", "place.js", "weather.js", "body-data.js", "body.js", "clothing-data.js", "clothing.js", "clothing-wear.js", "clothing-comfort.js"] });
const { Rng, Body, Clothing, ClothingWear, ClothingComfort, Weather, CLOTHING_TYPE_BY_ID, CLOTHING_COMFORT, CLOTHING_ACTIVITY, BODY_TRACKERS } = app;

const HOME = { kind: "home", name: "the flat" };
const STREET = { kind: "street", name: "the street" };
const WORK = { kind: "work", name: "the office" };
const near = (a, b, tol, label = "") => assert.ok(Math.abs(a - b) <= tol, `${label} expected ${b}, got ${a}`);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// A wardrobe whose worn items are exactly `types` (right size, clean, broken in), with optional per-type overrides.
function outfit(types, over = {}, extra = {}) {
  const physique = Clothing.drawPhysique(Rng.create(1), { presentation: "mixed", build: "average", heightCm: 171, age: 30 });
  const w = { version: 1, nextId: 1, profile: { year: 2024, means: "modest", job: "none" }, physique, items: {}, containers: Clothing.homeContainers(), worn: {}, skin: { feet: 0, hips: 0, neck: 0 } };
  const rng = Rng.create(5);
  const ids = {};
  const put = (t, loc) => {
    const it = Clothing.makeItem(rng, t, { means: "modest", physique, id: "i" + w.nextId++ });
    const kind = app.CLOTHING_FAMILIES[CLOTHING_TYPE_BY_ID[t].family].sizeKind;
    if (kind !== "one") it.size = physique.sizes[kind];
    Object.assign(it, { cleanliness: 100, wrinkle: 0, defects: [], wearHours: 100, breakIn: 1, wet: 0, strain: 0, ...(over[t] || {}) });
    w.items[it.id] = it;
    ids[t] = it.id;
    if (loc === "worn") { it.loc = "worn"; for (const s of CLOTHING_TYPE_BY_ID[t].occupies) w.worn[s] = it.id; } else { it.loc = loc; w.containers[loc].items.push(it.id); }
  };
  for (const t of types) put(t, "worn");
  for (const [loc, ts] of Object.entries(extra)) for (const t of ts) put(t, loc);
  assert.deepEqual(plain(Clothing.check(w)), []);
  return { w, ids };
}
const LIGHT = ["briefs", "undershirt", "socks", "tshirt", "jeans", "sneakers"];
const OFFICE = ["briefs", "undershirt", "socks", "shirt", "chinos", "dress_shoes", "blazer", "belt"];
const WINTER = ["briefs", "undershirt", "socks", "shirt", "jumper", "jeans", "boots", "coat"];
const WINTER_FULL = [...WINTER, "scarf", "gloves", "hat"];
const HEELS = ["panties", "bra", "socks", "blouse", "skirt", "heels"];
const FLATS = ["panties", "bra", "socks", "blouse", "skirt", "sneakers"];
const IN = { tempC: 21, indoor: true, exposure: 0, wetFactor: 0, raining: false };
const outside = (tempC, extra = {}) => ({ tempC, outdoorC: tempC, indoor: false, exposure: 1, wetFactor: 0, raining: false, ...extra });
const prof = (w, activity, ambient = IN, sensitivity = 1) => ClothingComfort.profile(w, { ambient, activity, hero: { sensitivity } });
const clothesRate = (p) => sum(p.items);

// ---- Discomfort of the clothes ----

test("a comfortable outfit costs little; heels cost a lot walking and little sitting", () => {
  const light = prof(outfit(LIGHT).w, "desk_work");
  assert.ok(clothesRate(light) < 2.5, "light outfit " + clothesRate(light));
  assert.equal(light.thermal.state, "comfortable");
  assert.equal(light.thermal.heat + light.thermal.cold, 0);
  const heelsWalking = prof(outfit(HEELS).w, "walk");
  const flatsWalking = prof(outfit(FLATS).w, "walk");
  const heelsSitting = prof(outfit(HEELS).w, "desk_work");
  const heel = (p, w) => p.items[w.worn.shoes];
  const hw = outfit(HEELS);
  const fw = outfit(FLATS);
  assert.ok(heel(heelsWalking, hw.w) > 3 * heel(flatsWalking, fw.w), `${heel(heelsWalking, hw.w)} vs ${heel(flatsWalking, fw.w)}`);
  assert.ok(heel(heelsWalking, hw.w) > 3.5 * heel(heelsSitting, hw.w));
  assert.ok(clothesRate(heelsWalking) > clothesRate(flatsWalking) + 1.2);
});

test("fit matters: a snug or too small garment hurts, a loose one hardly", () => {
  const rateOf = (delta) => {
    const { w, ids } = outfit(["sneakers"]);
    w.items[ids.sneakers].size = w.physique.sizes.shoe + delta;
    return prof(w, "walk").items[ids.sneakers];
  };
  assert.ok(rateOf(-1) > rateOf(0) * 1.8);
  assert.ok(rateOf(-2) > rateOf(-1) * 1.4);
  assert.ok(rateOf(1) < rateOf(0) * 1.4);
  assert.ok(rateOf(2) > rateOf(1) && rateOf(2) < rateOf(-1));
});

test("new stiff things are harsher until they are broken in; worn-out things hurt a little again", () => {
  const rateOf = (breakIn, type = "dress_shoes") => {
    const { w, ids } = outfit([type], { [type]: { breakIn } });
    return prof(w, "walk").items[ids[type]];
  };
  assert.ok(rateOf(0) > rateOf(1) * 1.5, `${rateOf(0)} vs ${rateOf(1)}`);
  assert.ok(rateOf(0.5) < rateOf(0) && rateOf(0.5) > rateOf(1));
  assert.ok(rateOf(0, "jeans") > rateOf(1, "jeans"));
  const { w, ids } = outfit(["sneakers"]);
  const base = prof(w, "walk").items[ids.sneakers];
  w.items[ids.sneakers].wearHours = w.items[ids.sneakers].durability * 1.1;
  assert.ok(prof(w, "walk").items[ids.sneakers] > base);
});

test("the hero's sensitivity scales it, the activity changes the load", () => {
  const { w } = outfit(HEELS);
  const a = clothesRate(prof(w, "walk", IN, 1));
  near(clothesRate(prof(w, "walk", IN, 1.2)), a * 1.2, 1e-9);
  near(clothesRate(prof(w, "walk", IN, 0.8)), a * 0.8, 1e-9);
  assert.ok(clothesRate(prof(w, "exercise_hard", IN)) > clothesRate(prof(w, "walk", IN)));
  assert.ok(clothesRate(prof(w, "sleep", IN)) < clothesRate(prof(w, "desk_work", IN)));
  assert.ok(clothesRate(prof(w, "desk_work", IN)) < clothesRate(prof(w, "walk", IN)));
  for (const act of Object.keys(CLOTHING_ACTIVITY)) assert.ok(Number.isFinite(clothesRate(prof(w, act))), act);
  assert.ok(Number.isFinite(clothesRate(prof(w, "something unknown"))));
});

test("an empty wardrobe or a missing hero does not break anything", () => {
  const empty = outfit([]).w;
  const p = ClothingComfort.profile(empty, { ambient: IN, activity: "idle" });
  assert.equal(p.discomfortPerHour >= 0, true);
  assert.deepEqual(plain(p.items), {});
  assert.ok(Number.isFinite(ClothingComfort.profile(outfit(LIGHT).w, {}).discomfortPerHour));
});

// ---- Temperature ----

test("thermal comfort: the right clothes for the right weather", () => {
  const state = (types, activity, temp, ambientExtra) => prof(outfit(types).w, activity, outside(temp, ambientExtra)).thermal;
  assert.equal(state(LIGHT, "idle", 21).state, "comfortable");
  assert.ok(["hot", "sweltering", "warm"].includes(state(LIGHT, "idle", 28).state));
  assert.ok(state(LIGHT, "idle", 28).heat > 1);
  assert.ok(state(LIGHT, "walk", 5).cold > 5); // a t-shirt in the cold
  assert.equal(state(WINTER_FULL, "walk", 5).state, "comfortable"); // a winter outfit walking
  assert.ok(state(WINTER_FULL, "walk", -8).cold > 0);
  assert.ok(state(WINTER_FULL, "walk", -8).cold < state(LIGHT, "walk", -8).cold);
  assert.ok(state(WINTER_FULL, "idle", 22).heat > 5); // the coat indoors
  assert.equal(state(["panties", "bra", "sundress", "sandals"], "idle", 26).state, "comfortable");
  assert.ok(state(["panties", "bra", "sundress", "sandals"], "walk", 33).heat > 4);
  assert.ok(state(OFFICE, "desk_work", 21).delta < 3 && state(OFFICE, "desk_work", 21).delta > -2);
});

test("more insulation, less cold; more activity, less cold and more heat; bedding keeps a sleeper warm at home", () => {
  const delta = (types, activity, temp, amb) => prof(outfit(types).w, activity, amb || outside(temp)).thermal.delta;
  assert.ok(delta(WINTER, "walk", 10) > delta(LIGHT, "walk", 10));
  assert.ok(delta(LIGHT, "walk", 10) > delta(LIGHT, "idle", 10)); // walking warms: the neutral temperature is lower
  assert.ok(prof(outfit(WINTER).w, "walk", outside(10)).thermal.insulation > prof(outfit(LIGHT).w, "walk", outside(10)).thermal.insulation + 0.8);
  const bedroom = { ...IN, tempC: 17 };
  const asleep = prof(outfit(["briefs"]).w, "sleep", bedroom).thermal;
  const awake = prof(outfit(["briefs"]).w, "idle", bedroom).thermal;
  assert.ok(asleep.cold < awake.cold && asleep.state !== "freezing");
});

test("hat, scarf and gloves warm the hero in the cold, and only there", () => {
  const cold = (types) => prof(outfit(types).w, "walk", outside(-6)).thermal.cold;
  assert.ok(cold(WINTER_FULL) < cold(WINTER) - 2);
  const mild = (types) => prof(outfit(types).w, "walk", outside(14)).thermal.delta;
  assert.ok(Math.abs(mild(WINTER_FULL) - mild(WINTER)) < 1e-9); // no effect when it is not cold
});

test("heat and cold stress the hero, in proportion", () => {
  const p = prof(outfit(LIGHT).w, "walk", outside(2));
  near(p.stressPerHour, (p.thermal.cold + p.thermal.heat) * CLOTHING_COMFORT.stressShare, 1e-9);
  assert.ok(p.stressPerHour > 0.5);
  assert.equal(prof(outfit(LIGHT).w, "idle", IN).stressPerHour, 0);
  assert.ok(p.discomfortPerHour > clothesRate(p) + p.thermal.cold - 1e-9);
});

test("wet clothes insulate less and cost discomfort", () => {
  const dry = prof(outfit(LIGHT).w, "walk", outside(12));
  const wet = prof(outfit(LIGHT, { tshirt: { wet: 100 }, jeans: { wet: 100 } }).w, "walk", outside(12));
  assert.ok(wet.thermal.insulation < dry.thermal.insulation);
  assert.ok(wet.dampPerHour > 1 && dry.dampPerHour === 0);
  assert.ok(wet.discomfortPerHour > dry.discomfortPerHour + 2);
  assert.ok(wet.thermal.cold > dry.thermal.cold);
});

// ---- Skin trouble ----

test("skin trouble hurts even with the shoe off, less than with it on, and shows as a label", () => {
  const { w } = outfit(["socks", "heels"]);
  const clean = prof(w, "desk_work");
  w.skin.feet = 70;
  const sore = prof(w, "desk_work");
  assert.ok(sore.skinPain > 0 && sore.discomfortPerHour > clean.discomfortPerHour + 1);
  assert.equal(sore.skin.feet, "blistered");
  const off = outfit(["tshirt", "jeans"]).w;
  off.skin.feet = 70;
  const barefoot = prof(off, "desk_work");
  assert.ok(barefoot.skinPain > 0 && barefoot.skinPain < sore.skinPain);
  w.skin.feet = 20;
  assert.equal(prof(w, "idle").skin.feet, undefined);
  w.skin.feet = 90;
  assert.equal(prof(w, "idle").skin.feet, "a raw blister");
});

test("item notes name the garments that are uncomfortable, by level, without numbers", () => {
  const { w, ids } = outfit(HEELS, { heels: { breakIn: 0 } });
  const p = prof(w, "walk");
  const note = p.itemNotes.find((n) => n.id === ids.heels);
  assert.ok(note && note.level >= 2, JSON.stringify(p.itemNotes));
  assert.ok(p.itemNotes.every((n) => w.items[n.id] && [1, 2, 3].includes(n.level)));
  assert.deepEqual(plain(prof(outfit(["tshirt"]).w, "idle").itemNotes), []);
});

// ---- Time passing on the clothes ----

const advance = (w, minutes, ctx) => ClothingComfort.advance(w, minutes, { hero: { sensitivity: 1 }, ambient: IN, activity: "walk", ...ctx });

test("strain accumulates with the discomfort the garment causes, fades while lying down, and nothing is mutated", () => {
  const { w, ids } = outfit(HEELS);
  const before = plain(w);
  const rate = prof(w, "walk").items[ids.heels];
  const r = advance(w, 120, {});
  assert.deepEqual(plain(w), before);
  near(r.state.items[ids.heels].strain, rate * 2, 0.2);
  assert.ok(r.journal.discomfort > 0);
  near(r.journal.strain[ids.heels], rate * 2, 0.2);
  const lying = advance(r.state, 120, { activity: "sleep" });
  assert.ok(lying.state.items[ids.heels].strain < r.state.items[ids.heels].strain);
  assert.equal(Object.values(r.state.items).filter((i) => i.loc !== "worn" && i.strain > 0).length, 0);
});

test("wear hours and break-in progress, faster walking than sitting", () => {
  const walk = advance(outfit(["dress_shoes"], { dress_shoes: { breakIn: 0, wearHours: 0 } }).w, 600, { activity: "walk" });
  const sit = advance(outfit(["dress_shoes"], { dress_shoes: { breakIn: 0, wearHours: 0 } }).w, 600, { activity: "desk_work" });
  const id = Object.keys(walk.state.items)[0];
  near(walk.state.items[id].wearHours, 10, 1e-9);
  const t = CLOTHING_TYPE_BY_ID.dress_shoes;
  near(walk.state.items[id].breakIn, Math.min(1, 10 / t.breakIn), 1e-9);
  assert.ok(sit.state.items[id].breakIn < walk.state.items[id].breakIn / 2);
  const full = advance(outfit(["dress_shoes"], { dress_shoes: { breakIn: 0 } }).w, 6000, { activity: "walk" });
  assert.equal(full.state.items[id].breakIn, 1);
});

test("dirt: exercise, sweat and chores dirty more than sitting; underwear faster; the outer layer less", () => {
  const dirt = (activity, amb = IN, types = LIGHT) => {
    const { w, ids } = outfit(types);
    const r = advance(w, 240, { activity, ambient: amb });
    return Object.fromEntries(Object.entries(ids).map(([t, id]) => [t, 100 - r.state.items[id].cleanliness]));
  };
  assert.ok(dirt("exercise_hard").tshirt > dirt("desk_work").tshirt * 3);
  assert.ok(dirt("chores").tshirt > dirt("desk_work").tshirt * 2);
  assert.ok(dirt("desk_work").briefs > dirt("desk_work").tshirt);
  assert.ok(dirt("walk", outside(32)).tshirt > dirt("walk", outside(15)).tshirt * 1.5); // sweat in the heat
  const coated = dirt("chores", IN, [...LIGHT, "coat"]);
  assert.ok(coated.coat < coated.tshirt * 0.6);
  for (const v of Object.values(dirt("exercise_hard", outside(35)))) assert.ok(v >= 0 && v <= 100);
});

test("smell grows with sweat and with dirt, creases with sitting and lying, more for linen than polyester", () => {
  const { w, ids } = outfit(["shirt"], { shirt: { fabric: "linen" } });
  const hot = advance(w, 240, { activity: "walk", ambient: outside(33) });
  const cool = advance(w, 240, { activity: "walk", ambient: outside(15) });
  assert.ok(hot.state.items[ids.shirt].smell > cool.state.items[ids.shirt].smell);
  const crease = (fabric, activity) => advance(outfit(["shirt"], { shirt: { fabric } }).w, 240, { activity }).state.items.i1.wrinkle;
  assert.ok(crease("linen", "desk_work") > crease("polyester", "desk_work") * 2);
  assert.ok(crease("linen", "sleep") > crease("linen", "desk_work"));
  assert.ok(crease("linen", "desk_work") <= 100);
});

test("rain wets what is exposed, a raincoat protects what is under it, indoors things dry, fabrics differ", () => {
  const rain = outside(10, { wetFactor: 1, raining: true });
  const COTTONS = { tshirt: { fabric: "cotton" }, jeans: { fabric: "denim" }, sneakers: { fabric: "cotton" }, raincoat: { fabric: "nylon" } };
  const exposed = advance(outfit(["tshirt", "jeans", "sneakers"], COTTONS).w, 60, { activity: "walk", ambient: rain });
  const sheltered = advance(outfit(["tshirt", "jeans", "sneakers", "raincoat"], COTTONS).w, 60, { activity: "walk", ambient: rain });
  const wet = (r, t) => Object.values(r.state.items).find((i) => i.type === t).wet;
  assert.ok(wet(exposed, "tshirt") > 25);
  assert.ok(wet(sheltered, "tshirt") < wet(exposed, "tshirt") * 0.25);
  assert.ok(wet(sheltered, "raincoat") < wet(exposed, "tshirt")); // the coat sheds most of it
  assert.ok(wet(exposed, "sneakers") > 0);
  const half = advance(outfit(["tshirt"], COTTONS).w, 60, { activity: "walk", ambient: outside(10, { wetFactor: 0.5, raining: true, exposure: 0.5 }) });
  assert.ok(wet(half, "tshirt") < wet(exposed, "tshirt") && wet(half, "tshirt") > 0);
  const dryNow = advance(outfit(["tshirt"], { tshirt: { wet: 80, fabric: "cotton" } }).w, 120, { activity: "desk_work", ambient: IN });
  assert.ok(Object.values(dryNow.state.items)[0].wet < 50); // about 20 points an hour for cotton indoors
  const denim = advance(outfit(["jeans"], { jeans: { wet: 80 } }).w, 60, { activity: "desk_work", ambient: IN });
  const poly = advance(outfit(["tshirt"], { tshirt: { wet: 80, fabric: "polyester" } }).w, 60, { activity: "desk_work", ambient: IN });
  assert.ok(Object.values(denim.state.items)[0].wet > Object.values(poly.state.items)[0].wet + 10);
  const stillRaining = advance(outfit(["tshirt"], { tshirt: { wet: 50, fabric: "cotton" } }).w, 60, { activity: "walk", ambient: rain });
  assert.ok(Object.values(stillRaining.state.items)[0].wet >= 50);
});

test("what is not worn dries where it lies: on a hanger faster than in a drawer", () => {
  const { w, ids } = outfit([], {}, { c_wardrobe: ["shirt"], c_drawers: ["shirt"], c_chair: ["shirt"] });
  for (const it of Object.values(w.items)) it.wet = 90;
  const r = advance(w, 120, { activity: "desk_work" });
  const by = (loc) => Object.values(r.state.items).find((i) => i.loc === loc).wet;
  assert.ok(by("c_wardrobe") < by("c_chair") && by("c_chair") < by("c_drawers"));
  assert.ok(by("c_drawers") > 80);
});

test("rubbing builds sore skin, tight new heels much more than comfortable shoes, and it heals slowly afterwards", () => {
  const day = (types, over = {}, hours = 8) => advance(outfit(types, over).w, hours * 60, { activity: "walk" }).state;
  const heels = day(HEELS, { heels: { breakIn: 0 } });
  const tightHeels = (() => { const o = outfit(HEELS, { heels: { breakIn: 0 } }); o.w.items[o.ids.heels].size = o.w.physique.sizes.shoe - 2; return advance(o.w, 480, { activity: "walk" }).state; })();
  const flats = day(FLATS);
  assert.ok(flats.skin.feet < 5, "flats " + flats.skin.feet);
  assert.ok(heels.skin.feet >= 25, "new heels " + heels.skin.feet);
  assert.ok(tightHeels.skin.feet >= 80, "too small heels " + tightHeels.skin.feet);
  assert.ok(tightHeels.skin.feet <= 100);
  // heals faster with the shoes off than in a comfortable pair, and fully in the end
  const shod = outfit(["tshirt", "jeans", "sneakers"]).w;
  shod.skin.feet = 80;
  const barefoot = outfit(["tshirt", "jeans"]).w;
  barefoot.skin.feet = 80;
  const inShoes = advance(shod, 600, { activity: "desk_work" }).state.skin.feet;
  const withoutShoes = advance(barefoot, 600, { activity: "desk_work" }).state.skin.feet;
  assert.ok(withoutShoes < inShoes - 10, `${withoutShoes} vs ${inShoes}`);
  assert.ok(withoutShoes > 40 && withoutShoes < 60, "slow healing " + withoutShoes);
  assert.equal(advance(barefoot, 3000, { activity: "desk_work" }).state.skin.feet, 0);
  // other zones
  const belt = advance(outfit(["jeans", "belt", "tshirt"], { jeans: { size: 0 } }).w, 600, { activity: "desk_work" }).state;
  assert.ok(belt.skin.hips >= 0 && belt.skin.hips <= 100);
});

test("advancing by 120 minutes or by 2 x 60 gives nearly the same wardrobe, and the ambient can be a function of the time", () => {
  const { w } = outfit(HEELS, { heels: { breakIn: 0.2 } });
  const once = advance(w, 120, { activity: "walk" }).state;
  const twice = advance(advance(w, 60, { activity: "walk" }).state, 60, { activity: "walk" }).state;
  assert.deepEqual(plain(once), plain(twice));
  const times = [];
  advance(w, 150, { activity: "walk", ambient: undefined, ambientAt: (ms) => { times.push(ms); return IN; }, startMs: 1000 });
  assert.equal(times.length, 3); // 60 + 60 + 30 minutes: three chunks
  assert.deepEqual(plain(times), [1000 + 30 * 60000, 1000 + 90 * 60000, 1000 + 135 * 60000]);
});

// ---- Relief when a garment comes off ----

test("taking a garment off releases exactly the strain it caused, once", () => {
  const { w, ids } = outfit(HEELS, { heels: { breakIn: 0 } });
  const worn = advance(w, 480, { activity: "walk" }).state;
  const strain = worn.items[ids.heels].strain;
  assert.ok(strain > 10);
  const r = ClothingWear.remove(worn, ids.heels, { place: HOME });
  near(r.released, strain, 0.06);
  assert.equal(r.state.items[ids.heels].strain, 0);
  assert.equal(ClothingWear.remove(worn, "i999", { place: HOME }).released, undefined);
  const again = ClothingWear.wear(r.state, ids.heels, { place: HOME });
  assert.equal(again.released, 0);
  const all = ClothingWear.undress(worn, "all", { place: HOME });
  near(all.released, Object.values(worn.items).reduce((a, i) => a + i.strain, 0), 0.5);
  const auto = ClothingWear.remove(worn, ids.blouse, { place: HOME, auto: true });
  assert.ok(auto.released >= worn.items[ids.blouse].strain - 0.06);
});

test("the relief is proportional to the day: a long day in heels releases much more than a short one, or than flat shoes", () => {
  const released = (types, hours, over = {}) => {
    const o = outfit(types, over);
    const worn = advance(o.w, hours * 60, { activity: "walk" }).state;
    return ClothingWear.remove(worn, o.ids[types.find((t) => CLOTHING_TYPE_BY_ID[t].family === "shoes")], { place: HOME }).released;
  };
  const heels8 = released(HEELS, 8, { heels: { breakIn: 0 } });
  const heels4 = released(HEELS, 4, { heels: { breakIn: 0 } });
  const flats8 = released(FLATS, 8);
  assert.ok(heels8 > heels4 * 1.8 && heels8 < heels4 * 2.2, `${heels8} vs ${heels4}`);
  assert.ok(heels8 > flats8 * 3, `${heels8} vs ${flats8}`);
});

test("the relief is given to the body, never more than the discomfort it has left, and becomes a pleasant sensation", () => {
  const body = () => Body.sanitize({ values: { hunger: 0, thirst: 0, bladder: 0, sleepiness: 0, discomfort: 30, boredom: 0, stress: 0, craving: 0, desire: 0, contactNeed: 0, solitudeNeed: 0, viceUrge: 0, willpower: 100, mood: 0 }, hero: { adult: true } });
  const b = body();
  const r = ClothingComfort.applyRelief(b, 20);
  near(r.relieved, 20 * CLOTHING_COMFORT.releaseShare, 0.05);
  near(b.values.discomfort, 30 - 20 * CLOTHING_COMFORT.releaseShare, 0.05);
  assert.deepEqual(plain(r.event), { type: "pleasant_sensation", intensity: 3 });
  const low = body();
  low.values.discomfort = 5;
  const capped = ClothingComfort.applyRelief(low, 40);
  assert.equal(capped.relieved, 5);
  assert.equal(low.values.discomfort, 0);
  assert.deepEqual(plain(ClothingComfort.reliefEvent(10)), { type: "pleasant_sensation", intensity: 2 });
  assert.deepEqual(plain(ClothingComfort.reliefEvent(4)), { type: "pleasant_sensation", intensity: 1 });
  assert.equal(ClothingComfort.reliefEvent(1), null);
  assert.equal(ClothingComfort.reliefEvent(0), null);
  const nothing = ClothingComfort.applyRelief(body(), 0);
  assert.deepEqual(plain(nothing), { relieved: 0, event: null });
  assert.deepEqual(plain(ClothingComfort.applyRelief(body(), NaN)), { relieved: 0, event: null });
});

// ---- Body integration ----

const NEUTRAL_VALUES = { hunger: 0, thirst: 0, bladder: 0, sleepiness: 0, discomfort: 0, boredom: 0, stress: 0, craving: 0, desire: 0, contactNeed: 0, solitudeNeed: 0, viceUrge: 0, willpower: 100, mood: 0 };
const freshBody = (values = {}) => Body.updateBands(Body.sanitize({ values: { ...NEUTRAL_VALUES, ...values }, hero: { metabolism: 1, bladder: 1, sensitivity: 1, reactivity: 1, selfControl: 1, chronotypeShiftHours: 0, adult: true, appetites: { craving: "normal" } } }), Date.UTC(2024, 2, 14, 10));

test("Body.integrate adds the environment rates as they are, per sub-step, without variance", () => {
  const calls = [];
  const start = () => freshBody({ discomfort: 40, stress: 40 }); // above zero, so that the idle relief does not hide the extra rates
  const noEnv = Body.integrate(start(), [{ activity: "idle", minutes: 60 }], Date.UTC(2024, 2, 14, 10), Rng.create(1), { variance: false, interrupt: false });
  const withEnv = Body.integrate(start(), [{ activity: "idle", minutes: 60 }], Date.UTC(2024, 2, 14, 10), Rng.create(1), {
    variance: false, interrupt: false, environment: (info) => { calls.push(info); return { discomfort: 3, stress: 1, hunger: NaN, mood: 50, bogus: 9 }; },
  });
  near(withEnv.state.values.discomfort - noEnv.state.values.discomfort, 3, 1e-9);
  near(withEnv.state.values.stress - noEnv.state.values.stress, 1, 1e-9);
  assert.equal(withEnv.state.values.hunger, noEnv.state.values.hunger); // NaN ignored
  assert.equal(calls.length, 4); // four sub-steps of 15 minutes
  assert.deepEqual(plain(calls.map((c) => c.minutes)), [15, 15, 15, 15]);
  assert.equal(calls[0].activity, "idle");
  assert.equal(calls[1].startMs, Date.UTC(2024, 2, 14, 10, 15));
  const varied = Body.integrate(start(), [{ activity: "idle", minutes: 60 }], Date.UTC(2024, 2, 14, 10), Rng.create(9), { interrupt: false, environment: () => ({ discomfort: 3 }) });
  const variedNo = Body.integrate(start(), [{ activity: "idle", minutes: 60 }], Date.UTC(2024, 2, 14, 10), Rng.create(9), { interrupt: false });
  near(varied.state.values.discomfort - variedNo.state.values.discomfort, 3, 1e-9); // not scaled by the variance
  const none = Body.integrate(start(), [{ activity: "idle", minutes: 60 }], Date.UTC(2024, 2, 14, 10), Rng.create(1), { variance: false, interrupt: false, environment: () => null });
  assert.deepEqual(plain(none.state.values), plain(noEnv.state.values));
});

function turn(wardrobe, { segments, clockMs = Date.UTC(2024, 1, 14, 9), place = STREET, climate = "temperate", seed = 3, body = freshBody({ stress: 30, discomfort: 30 }) }) {
  return ClothingComfort.playTurn({ body, wardrobe, segments, clockMs, rng: Rng.create(2), climate, seed, place, options: { variance: false, interrupt: false } });
}

test("playTurn: the clothes and the weather change what the body feels, and the wardrobe moves on by the time really spent", () => {
  const day = [{ activity: "walk", minutes: 120 }];
  const comfy = turn(outfit(FLATS).w, { segments: day });
  const painful = turn(outfit(HEELS, { heels: { breakIn: 0 } }).w, { segments: day });
  assert.ok(painful.result.state.values.discomfort > comfy.result.state.values.discomfort + 2);
  assert.equal(Object.values(painful.wardrobe.items).find((i) => i.type === "heels").wearHours, 100 + 2);
  assert.ok(Object.values(painful.wardrobe.items).find((i) => i.type === "heels").strain > 3);
  // in winter, in a light outfit and in a winter one
  const winter = Date.UTC(2024, 0, 20, 9);
  const light = turn(outfit(LIGHT).w, { segments: day, clockMs: winter, climate: "continental" });
  const coat = turn(outfit(WINTER_FULL).w, { segments: day, clockMs: winter, climate: "continental" });
  assert.ok(light.result.state.values.stress > coat.result.state.values.stress + 1, `${light.result.state.values.stress} vs ${coat.result.state.values.stress}`);
  assert.ok(light.result.state.values.discomfort > coat.result.state.values.discomfort);
  // indoors the same outfit is fine
  const inside = turn(outfit(LIGHT).w, { segments: day, clockMs: winter, climate: "continental", place: WORK });
  assert.ok(inside.result.state.values.stress < light.result.state.values.stress);
  assert.equal(painful.ambient.indoor, false);
});

test("playTurn: a sleep cut short advances the clothes by the minutes really slept", () => {
  const w = outfit(["briefs", "tshirt", "jeans"]).w;
  const b = freshBody({ bladder: 79, sleepiness: 95 });
  const r = ClothingComfort.playTurn({ body: b, wardrobe: w, segments: [{ activity: "sleep", minutes: 480 }], clockMs: Date.UTC(2024, 1, 14, 23), rng: Rng.create(1), climate: "temperate", seed: 1, place: HOME, options: { variance: false } });
  assert.ok(r.result.interrupted);
  const jeans = Object.values(r.wardrobe.items).find((i) => i.type === "jeans");
  near(jeans.wearHours, 100 + r.result.elapsedMinutes / 60, 1e-6);
  assert.ok(r.result.elapsedMinutes < 480);
});

test("playTurn: rain wets a hero in the street, not at home, and what the hero wore dries when back inside", () => {
  let rainy = null;
  for (let d = 0; d < 200 && !rainy; d++) { const ms = Date.UTC(2024, 0, 1 + d, 12); if (Weather.outdoors("oceanic", 4, ms).raining) rainy = ms; }
  assert.ok(rainy);
  const COTTONS = { tshirt: { fabric: "cotton" }, jeans: { fabric: "denim" }, sneakers: { fabric: "cotton" } };
  const out = turn(outfit(["tshirt", "jeans", "sneakers"], COTTONS).w, { segments: [{ activity: "walk", minutes: 30 }], clockMs: rainy, climate: "oceanic", seed: 4, place: STREET });
  const wetOut = Object.values(out.wardrobe.items).find((i) => i.type === "tshirt").wet;
  assert.ok(wetOut > 10);
  const home = turn(outfit(["tshirt", "jeans", "sneakers"], COTTONS).w, { segments: [{ activity: "walk", minutes: 30 }], clockMs: rainy, climate: "oceanic", seed: 4, place: HOME });
  assert.equal(Object.values(home.wardrobe.items).find((i) => i.type === "tshirt").wet, 0);
  const back = turn(out.wardrobe, { segments: [{ activity: "desk_work", minutes: 180 }], clockMs: rainy + 30 * 60000, climate: "oceanic", seed: 4, place: HOME });
  assert.ok(Object.values(back.wardrobe.items).find((i) => i.type === "tshirt").wet < wetOut * 0.3);
});

test("the story the owner wanted: a day in new heels, then the heels come off", () => {
  const o = outfit(HEELS, { heels: { breakIn: 0 } });
  const clockMs = Date.UTC(2024, 4, 14, 8);
  let body = freshBody();
  let wardrobe = o.w;
  let t = clockMs;
  for (const seg of [{ activity: "walk", minutes: 60 }, { activity: "desk_work", minutes: 180 }, { activity: "walk", minutes: 60 }, { activity: "desk_work", minutes: 120 }, { activity: "walk", minutes: 70 }]) {
    const r = ClothingComfort.playTurn({ body, wardrobe, segments: [seg], clockMs: t, rng: Rng.create(2), climate: "temperate", seed: 5, place: seg.activity === "walk" ? STREET : WORK, options: { variance: false, interrupt: false } });
    body = r.result.state;
    wardrobe = r.wardrobe;
    t = r.result.clockMs;
  }
  const before = body.values.discomfort;
  assert.ok(before > 20, "discomfort at the end of the day " + before);
  const strain = wardrobe.items[o.ids.heels].strain;
  assert.ok(strain > 10, "strain " + strain);
  const off = ClothingWear.remove(wardrobe, o.ids.heels, { place: HOME });
  const relief = ClothingComfort.applyRelief(body, off.released);
  assert.ok(relief.relieved >= 8, "relieved " + relief.relieved);
  assert.ok(relief.event && relief.event.intensity >= 2);
  near(body.values.discomfort, before - relief.relieved, 0.06); // `relieved` is rounded to a tenth
  assert.ok(wardrobe.skin.feet > 5); // and the feet remember
  const evening = prof(off.state, "idle");
  assert.ok(evening.skinPain > 0);
  // the pleasure is a body event
  const ev = Body.applyEvents(body, [relief.event], t);
  assert.equal(ev.applied[0].type, "pleasant_sensation");
  assert.ok(ev.state.offsets.some((x) => x.type === "pleasant_sensation" && x.amount > 0));
});

// ---- Properties ----

test("random days on generated wardrobes: numbers stay finite and bounded, the wardrobe stays consistent", () => {
  const rng = Rng.create(88);
  for (let s = 1; s <= 60; s++) {
    let wardrobe = Clothing.startingWardrobe(Rng.create(s), { means: ["tight", "modest", "comfortable", "wealthy"][s % 4], job: ["office", "manual", "none"][s % 3], presentation: ["feminine", "masculine", "mixed"][s % 3], hour: (s * 5) % 24, place: s % 2 ? "home" : WORK });
    let body = freshBody();
    let t = Date.UTC(2024, rng.int(0, 11), rng.int(1, 28), rng.int(0, 23));
    const climate = rng.pick(["temperate", "oceanic", "mediterranean", "continental", "subarctic", "tropical", "arid"]);
    for (let step = 0; step < 8; step++) {
      const place = rng.pick([HOME, WORK, STREET, { kind: "transit", name: "bus" }]);
      const segments = Array.from({ length: rng.int(1, 3) }, () => ({ activity: rng.pick(Object.keys(CLOTHING_ACTIVITY)), minutes: rng.int(1, 300) }));
      const r = ClothingComfort.playTurn({ body, wardrobe, segments, clockMs: t, rng, climate, seed: s, place, options: {} });
      body = r.result.state;
      wardrobe = r.wardrobe;
      t = r.result.clockMs;
      for (const tr of BODY_TRACKERS) assert.ok(Number.isFinite(body.values[tr.id]) && body.values[tr.id] >= tr.min && body.values[tr.id] <= tr.max, `${tr.id} seed ${s}`);
      for (const it of Object.values(wardrobe.items)) {
        for (const k of ["strain", "wet", "smell", "cleanliness", "wrinkle"]) assert.ok(Number.isFinite(it[k]) && it[k] >= 0 && it[k] <= 100, `${k} ${it[k]} seed ${s}`);
        assert.ok(it.breakIn >= 0 && it.breakIn <= 1 && it.wearHours >= 0);
      }
      for (const z of Object.keys(wardrobe.skin)) assert.ok(wardrobe.skin[z] >= 0 && wardrobe.skin[z] <= 100);
      assert.deepEqual(plain(Clothing.check(wardrobe)), []);
      if (rng.chance(0.3)) { const u = ClothingWear.undress(wardrobe, rng.pick(["clothes", "all"]), { place }); wardrobe = u.state; ClothingComfort.applyRelief(body, u.released); }
    }
  }
});
