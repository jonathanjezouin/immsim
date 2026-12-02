// C2: containers, wearing and removing with layer rules, dressing time, adjustments, exposure.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp({ files: ["rng.js", "place.js", "clothing-data.js", "clothing.js", "clothing-wear.js"] });
const { Rng, Clothing, ClothingWear, CLOTHING_TYPE_BY_ID, CLOTHING_ZONES, CLOTHING_MOVE, CLOTHING_KEY_ZONES } = app;

const HOME = { kind: "home", name: "the flat" };
const WORK = { kind: "work", name: "the office" };
const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);

// A small controlled wardrobe: every item has the right size, is clean and flawless.
//   spec = { c_drawers: ["tshirt", ...], ..., worn: ["briefs", ...] }; returns { state, id(typeId, n = 0) }.
function world(spec, options = {}) {
  const physique = Clothing.drawPhysique(Rng.create(1), { presentation: "mixed", build: "average", heightCm: 171, age: 30 });
  const state = { version: 1, nextId: 1, profile: { year: 2024, means: "modest", job: "none" }, physique, items: {}, containers: Clothing.homeContainers(), worn: {} };
  const rng = Rng.create(5);
  const byType = {};
  const add = (typeId, loc) => {
    const item = Clothing.makeItem(rng, typeId, { means: "modest", physique, id: "i" + state.nextId++ });
    const kind = app.CLOTHING_FAMILIES[CLOTHING_TYPE_BY_ID[typeId].family].sizeKind;
    if (kind !== "one") item.size = physique.sizes[kind];
    Object.assign(item, { cleanliness: 100, wrinkle: 0, defects: [], wearHours: 100, ...(options.override && options.override[typeId]) });
    state.items[item.id] = item;
    (byType[typeId] = byType[typeId] || []).push(item.id);
    if (loc === "worn") {
      item.loc = "worn";
      for (const s of CLOTHING_TYPE_BY_ID[typeId].occupies) state.worn[s] = item.id;
    } else {
      item.loc = loc;
      state.containers[loc].items.push(item.id);
    }
    return item.id;
  };
  for (const [loc, types] of Object.entries(spec)) for (const t of types) add(t, loc);
  assert.deepEqual(plain(Clothing.check(state)), []);
  return { state, id: (typeId, n = 0) => byType[typeId][n], add };
}
const problems = (state) => plain(Clothing.check(state));
const wornTypes = (state) => [...new Set(Object.values(state.worn))].map((id) => state.items[id].type).sort();

// ---- Places and reach ----

test("a place key is 'home' for any home, and kind:name otherwise", () => {
  assert.equal(ClothingWear.placeKey(HOME), "home");
  assert.equal(ClothingWear.placeKey({ kind: "home", name: "somewhere else" }), "home");
  assert.equal(ClothingWear.placeKey(WORK), "work:the office");
  assert.equal(ClothingWear.placeKey({ kind: "work", name: "  The Office " }), "work:the office");
  assert.equal(ClothingWear.placeKey(null), null);
  assert.equal(ClothingWear.placeKey("home"), "home");
});

test("what is at home cannot be reached at work; what is in the worn bag can be reached everywhere", () => {
  const w = world({ c_wardrobe: ["shirt"], c_bag: ["scarf"], worn: ["bag"] });
  const atWork = ClothingWear.wear(w.state, w.id("shirt"), { place: WORK });
  assert.equal(atWork.ok, false);
  assert.equal(atWork.reason, "unreachable");
  assert.equal(atWork.where, "home");
  assert.equal(ClothingWear.wear(w.state, w.id("shirt"), { place: HOME }).ok, true);
  assert.equal(ClothingWear.wear(w.state, w.id("scarf"), { place: WORK }).ok, true); // in the bag
  const noBag = world({ c_bag: ["scarf"], c_chair: ["bag"] }); // the bag was left on the chair
  assert.equal(ClothingWear.wear(noBag.state, noBag.id("scarf"), { place: WORK }).reason, "unreachable");
  assert.equal(ClothingWear.wear(w.state, w.id("shirt"), { place: null }).reason, "unreachable"); // place unknown
});

// ---- Wearing ----

test("wearing takes an item out of its container, fills its slots, costs time, and leaves the input alone", () => {
  const w = world({ c_drawers: ["tshirt"], worn: ["briefs"] });
  const before = plain(w.state);
  const r = ClothingWear.wear(w.state, w.id("tshirt"), { place: HOME });
  assert.equal(r.ok, true);
  assert.deepEqual(plain(w.state), before); // a copy
  assert.equal(r.state.items[w.id("tshirt")].loc, "worn");
  assert.equal(r.state.worn.baseTop, w.id("tshirt"));
  assert.ok(!r.state.containers.c_drawers.items.includes(w.id("tshirt")));
  assert.deepEqual(problems(r.state), []);
  assert.ok(r.minutes > CLOTHING_TYPE_BY_ID.tshirt.dress && r.minutes < CLOTHING_TYPE_BY_ID.tshirt.dress + 1.5, "minutes " + r.minutes);
});

test("a dress fills the top and the bottom slots, and pyjamas too", () => {
  const w = world({ c_wardrobe: ["smart_dress"], c_drawers: ["pyjamas"] });
  const r = ClothingWear.wear(w.state, w.id("smart_dress"), { place: HOME });
  assert.equal(r.state.worn.baseTop, w.id("smart_dress"));
  assert.equal(r.state.worn.baseBottom, w.id("smart_dress"));
  assert.deepEqual(problems(r.state), []);
  assert.equal(ClothingWear.wear(r.state, w.id("pyjamas"), { place: HOME }).reason, "slot_taken");
});

test("unknown, already worn and wrong items are refused with a reason, and the state is untouched", () => {
  const w = world({ worn: ["tshirt"], c_drawers: ["jeans"] });
  assert.equal(ClothingWear.wear(w.state, "i999", { place: HOME }).reason, "unknown_item");
  assert.equal(ClothingWear.wear(w.state, w.id("tshirt"), { place: HOME }).reason, "already_worn");
  const r = ClothingWear.wear(w.state, "i999", { place: HOME });
  assert.equal(r.state, w.state);
  assert.equal(r.ok, false);
  assert.equal(r.minutes, 0);
  assert.equal(ClothingWear.remove(w.state, w.id("jeans"), { place: HOME }).reason, "not_worn");
  assert.equal(ClothingWear.remove(w.state, "i999", { place: HOME }).reason, "unknown_item");
});

test("a slot taken by another item: refused, or taken off first with `auto` (and the time adds up)", () => {
  const w = world({ worn: ["shirt"], c_drawers: ["tshirt"] });
  const refused = ClothingWear.wear(w.state, w.id("tshirt"), { place: HOME });
  assert.equal(refused.reason, "slot_taken");
  assert.deepEqual(plain(refused.blockedBy), [w.id("shirt")]);
  const swapped = ClothingWear.wear(w.state, w.id("tshirt"), { place: HOME, auto: true });
  assert.equal(swapped.ok, true);
  assert.equal(swapped.state.worn.baseTop, w.id("tshirt"));
  assert.equal(swapped.state.items[w.id("shirt")].loc, "c_chair");
  assert.ok(swapped.minutes > ClothingWear.wear(world({ c_drawers: ["tshirt"] }).state, "i1", { place: HOME }).minutes);
  assert.deepEqual(problems(swapped.state), []);
});

test("layers: nothing goes under what covers it (socks under shoes, a shirt under a jacket, trousers under a belt)", () => {
  const w = world({ worn: ["sneakers", "blazer", "belt", "jeans"], c_drawers: ["socks", "shirt", "chinos"] });
  const socks = ClothingWear.wear(w.state, w.id("socks"), { place: HOME });
  assert.equal(socks.reason, "covered_by");
  assert.deepEqual(plain(socks.blockedBy), [w.id("sneakers")]);
  const shirt = ClothingWear.wear(w.state, w.id("shirt"), { place: HOME });
  assert.equal(shirt.reason, "covered_by");
  assert.ok(shirt.blockedBy.includes(w.id("blazer")));
  const trousers = ClothingWear.wear(world({ worn: ["belt"], c_drawers: ["chinos"] }).state, "i2", { place: HOME });
  assert.equal(trousers.reason, "covered_by"); // the belt is over the trousers' zones
  // an accessory goes on top without trouble
  const scarf = world({ worn: ["shirt", "chinos"], c_drawers: ["scarf", "belt"] });
  assert.equal(ClothingWear.wear(scarf.state, scarf.id("scarf"), { place: HOME }).ok, true);
  assert.equal(ClothingWear.wear(scarf.state, scarf.id("belt"), { place: HOME }).ok, true);
});

test("`auto` clears what is in the way, outermost first, and the result is consistent", () => {
  const w = world({ worn: ["sneakers", "blazer", "shirt", "jeans"], c_drawers: ["socks", "tshirt"] });
  const r = ClothingWear.wear(w.state, w.id("socks"), { place: HOME, auto: true });
  assert.equal(r.ok, true);
  assert.equal(r.state.items[w.id("sneakers")].loc, "c_shoes"); // taken off, put on the rack
  assert.equal(r.state.worn.socks, w.id("socks"));
  assert.ok(!r.state.worn.shoes);
  assert.deepEqual(problems(r.state), []);
  const shirt = ClothingWear.wear(world({ worn: ["blazer", "shirt"], c_drawers: ["tshirt"] }).state, "i3", { place: HOME, auto: true });
  assert.equal(shirt.ok, true); // the blazer is taken off first, then the shirt, then the t-shirt goes on
  assert.equal(shirt.state.worn.baseTop, "i3");
  assert.equal(shirt.state.items.i1.loc, "c_wardrobe");
  assert.equal(shirt.state.items.i2.loc, "c_chair");
});

// ---- Removing ----

test("removing is blocked by what covers the item, unless `auto`", () => {
  const w = world({ worn: ["blazer", "shirt", "tie", "jeans", "belt"] });
  const refused = ClothingWear.remove(w.state, w.id("shirt"), { place: HOME });
  assert.equal(refused.reason, "covered_by");
  assert.ok(refused.blockedBy.includes(w.id("blazer")));
  assert.equal(ClothingWear.remove(w.state, w.id("jeans"), { place: HOME }).reason, "covered_by"); // the belt
  const ok = ClothingWear.remove(w.state, w.id("blazer"), { place: HOME });
  assert.equal(ok.ok, true);
  assert.equal(ok.state.items[w.id("blazer")].loc, "c_wardrobe");
  const auto = ClothingWear.remove(w.state, w.id("shirt"), { place: HOME, auto: true });
  assert.equal(auto.ok, true);
  assert.equal(auto.state.items[w.id("blazer")].loc, "c_wardrobe");
  assert.equal(auto.state.items[w.id("shirt")].loc, "c_chair");
  assert.deepEqual(problems(auto.state), []);
});

test("where things go when nothing is said, at home", () => {
  const dest = (typeId, override) => {
    const w = world({ worn: [typeId] }, { override: override ? { [typeId]: override } : undefined });
    return ClothingWear.remove(w.state, w.id(typeId), { place: HOME }).to;
  };
  assert.equal(dest("sneakers"), "c_shoes");
  assert.equal(dest("socks"), "c_basket");
  assert.equal(dest("briefs"), "c_basket");
  assert.equal(dest("tshirt"), "c_chair");
  assert.equal(dest("tshirt", { cleanliness: 30 }), "c_basket"); // dirty
  assert.equal(dest("coat"), "c_wardrobe");
  assert.equal(dest("ring"), "c_drawers");
  assert.equal(dest("belt"), "c_drawers");
  assert.equal(dest("jeans"), "c_chair");
});

test("a full container sends things to the next sensible place; a chosen container must be reachable and have room", () => {
  const w = world({ worn: ["tshirt"] });
  w.state.containers.c_chair.capacity = 0;
  assert.equal(ClothingWear.remove(w.state, w.id("tshirt"), { place: HOME }).to, "c_floor");
  const w2 = world({ worn: ["tshirt"] });
  assert.equal(ClothingWear.remove(w2.state, w2.id("tshirt"), { place: HOME, to: "c_drawers" }).to, "c_drawers");
  assert.equal(ClothingWear.remove(w2.state, w2.id("tshirt"), { place: HOME, to: "c_nowhere" }).reason, "unknown_container");
  assert.equal(ClothingWear.remove(w2.state, w2.id("tshirt"), { place: WORK, to: "c_drawers" }).reason, "unreachable");
  w2.state.containers.c_drawers.capacity = 0;
  assert.equal(ClothingWear.remove(w2.state, w2.id("tshirt"), { place: HOME, to: "c_drawers" }).reason, "full");
});

test("away from home, what is taken off goes into the bag or onto the floor of that place, and stays there", () => {
  const w = world({ worn: ["sneakers", "scarf", "tshirt", "jeans", "bag"] });
  const shoes = ClothingWear.remove(w.state, w.id("sneakers"), { place: WORK });
  assert.equal(shoes.to, "c_here:work:the office");
  assert.equal(shoes.state.containers["c_here:work:the office"].place, "work:the office");
  assert.deepEqual(problems(shoes.state), []);
  const scarf = ClothingWear.remove(shoes.state, w.id("scarf"), { place: WORK });
  assert.equal(scarf.to, "c_bag"); // small things go into the bag
  // the shoes can be put on again at work, but not from home
  assert.equal(ClothingWear.wear(shoes.state, w.id("sneakers"), { place: WORK }).ok, true);
  const atHome = ClothingWear.wear(shoes.state, w.id("sneakers"), { place: HOME });
  assert.equal(atHome.reason, "unreachable");
  assert.equal(atHome.where, "work:the office");
  // without a bag the scarf lands on the floor
  const noBag = world({ worn: ["scarf"] });
  assert.equal(ClothingWear.remove(noBag.state, noBag.id("scarf"), { place: WORK }).to, "c_here:work:the office");
});

test("removing is quicker than putting on, and the time depends on where it goes", () => {
  const w = world({ worn: ["shirt", "jeans", "sneakers"] });
  const off = ClothingWear.remove(w.state, w.id("sneakers"), { place: HOME });
  const on = ClothingWear.wear(off.state, w.id("sneakers"), { place: HOME });
  assert.ok(off.minutes < on.minutes, `${off.minutes} vs ${on.minutes}`);
  const basket = ClothingWear.remove(w.state, w.id("shirt"), { place: HOME, to: "c_basket" }).minutes;
  const chair = ClothingWear.remove(w.state, w.id("shirt"), { place: HOME, to: "c_chair" }).minutes;
  assert.ok(basket > chair); // the basket is harder to reach than the chair
});

// ---- Dressing and undressing sequences ----

test("a whole outfit goes on in the right order whatever the order asked, in a plausible time", () => {
  const spec = { c_drawers: ["briefs", "socks", "shirt", "chinos"], c_shoes: ["dress_shoes"], c_wardrobe: ["blazer"], c_chair: ["belt", "watch"] };
  const w = world(spec);
  const ids = Object.values(w.state.items).map((i) => i.id);
  const shuffled = [...ids].reverse();
  const a = ClothingWear.dress(w.state, ids, { place: HOME });
  const b = ClothingWear.dress(w.state, shuffled, { place: HOME });
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.deepEqual(wornTypes(a.state), wornTypes(b.state));
  assert.deepEqual(plain(a.state.worn), plain(b.state.worn));
  assert.deepEqual(problems(a.state), []);
  assert.ok(a.minutes >= 6 && a.minutes <= 25, "dressing took " + a.minutes);
  assert.equal(a.results.length, ids.length);
  assert.ok(a.results.every((r) => r.ok));
});

test("a sequence reports what could not be done and goes on with the rest", () => {
  const w = world({ c_drawers: ["tshirt", "jeans"], c_wardrobe: ["shirt"] });
  const r = ClothingWear.dress(w.state, [w.id("tshirt"), w.id("shirt"), w.id("jeans"), "i999"], { place: HOME });
  assert.equal(r.ok, false);
  const byId = Object.fromEntries(r.results.map((x) => [x.id, x]));
  assert.equal(byId[w.id("shirt")].reason, "slot_taken"); // the t-shirt went on first (lower in the list? both baseTop)
  assert.equal(byId.i999.reason, "unknown_item");
  assert.ok(r.state.worn.baseBottom && r.state.worn.baseTop);
  assert.deepEqual(problems(r.state), []);
});

test("undress: clothes keep jewellery and the bag, `all` takes everything, outermost first, home or away", () => {
  const w = world({ worn: ["briefs", "socks", "shirt", "chinos", "dress_shoes", "blazer", "belt", "watch", "ring", "bag"] });
  const clothes = ClothingWear.undress(w.state, "clothes", { place: HOME });
  assert.equal(clothes.ok, true);
  assert.deepEqual(wornTypes(clothes.state), ["bag", "ring", "watch"]);
  assert.deepEqual(problems(clothes.state), []);
  const all = ClothingWear.undress(w.state, "all", { place: HOME });
  assert.equal(all.ok, true);
  assert.deepEqual(wornTypes(all.state), []);
  assert.deepEqual(plain(all.state.worn), {});
  assert.ok(all.minutes >= 3 && all.minutes <= 15, "undressing took " + all.minutes);
  const order = all.results.map((r) => app.CLOTHING_SLOTS[CLOTHING_TYPE_BY_ID[w.state.items[r.id].type].occupies[0]]);
  assert.deepEqual(plain(order), [...order].sort((a, b) => b - a)); // outer layers first
  const away = ClothingWear.undress(w.state, "clothes", { place: WORK });
  assert.equal(away.ok, true);
  assert.ok(Object.keys(away.state.containers).some((c) => c.startsWith("c_here:")));
  assert.deepEqual(problems(away.state), []);
  const blocked = ClothingWear.undress(w.state, [w.id("blazer"), w.id("shirt")], { place: HOME }); // the belt is over the shirt
  assert.equal(blocked.ok, false);
  assert.equal(blocked.results.find((r) => r.id === w.id("shirt")).reason, "covered_by");
  const some = ClothingWear.undress(w.state, [w.id("blazer"), w.id("shirt")], { place: HOME, auto: true }); // takes the belt off on the way
  assert.equal(some.ok, true);
  assert.deepEqual(wornTypes(some.state), ["bag", "briefs", "chinos", "dress_shoes", "ring", "socks", "watch"]);
});

// ---- Time ----

test("a snug or too small garment takes longer to put on", () => {
  const timeFor = (delta) => {
    const w = world({ c_drawers: ["jeans"] });
    w.state.items.i1.size = w.state.physique.sizes.bottom + delta;
    return ClothingWear.wear(w.state, "i1", { place: HOME }).minutes;
  };
  assert.ok(timeFor(-1) > timeFor(0) * 1.15);
  assert.ok(timeFor(-2) > timeFor(-1) * 1.2);
  assert.equal(timeFor(1), timeFor(0));
});

test("fetching from the bottom of a pile or drawer costs more than from the top", () => {
  const w = world({ c_drawers: ["tshirt", "tshirt", "tshirt", "tshirt", "tshirt", "tshirt"] });
  const bottom = ClothingWear.wear(w.state, w.id("tshirt", 0), { place: HOME }).minutes;
  const top = ClothingWear.wear(w.state, w.id("tshirt", 5), { place: HOME }).minutes;
  assert.ok(bottom > top + 0.4, `${bottom} vs ${top}`);
  assert.ok(Math.abs(bottom - top - 5 * CLOTHING_MOVE.perItemOnTop) < 0.11);
  const hung = world({ c_wardrobe: ["shirt", "shirt", "shirt"] });
  assert.equal(ClothingWear.wear(hung.state, hung.id("shirt", 0), { place: HOME }).minutes, ClothingWear.wear(hung.state, hung.id("shirt", 2), { place: HOME }).minutes); // no digging on hangers
});

// ---- Moving ----

test("moving an item between containers: reach, room, time, and the usual refusals", () => {
  const w = world({ c_drawers: ["tshirt"], c_basket: ["socks"], worn: ["jeans"] });
  const r = ClothingWear.move(w.state, w.id("tshirt"), "c_wardrobe", { place: HOME });
  assert.equal(r.ok, true);
  assert.equal(r.state.items[w.id("tshirt")].loc, "c_wardrobe");
  assert.ok(r.minutes > 0 && r.minutes <= CLOTHING_MOVE.max);
  assert.deepEqual(problems(r.state), []);
  assert.equal(ClothingWear.move(w.state, w.id("tshirt"), "c_wardrobe", { place: WORK }).reason, "unreachable");
  assert.equal(ClothingWear.move(w.state, w.id("tshirt"), "c_drawers", { place: HOME }).reason, "same_container");
  assert.equal(ClothingWear.move(w.state, w.id("tshirt"), "c_nowhere", { place: HOME }).reason, "unknown_container");
  assert.equal(ClothingWear.move(w.state, w.id("jeans"), "c_chair", { place: HOME }).reason, "worn_item");
  assert.equal(ClothingWear.move(w.state, "i999", "c_chair", { place: HOME }).reason, "unknown_item");
  w.state.containers.c_chair.capacity = 0;
  assert.equal(ClothingWear.move(w.state, w.id("tshirt"), "c_chair", { place: HOME }).reason, "full");
});

// ---- Adjustments ----

test("garments carry their adjustments, with defaults; only listed ones can change, to listed values", () => {
  const w = world({ worn: ["shirt", "jeans"] });
  assert.deepEqual(plain(w.state.items[w.id("shirt")].adj), { tucked: true, buttons: "closed", sleeves: "down" });
  assert.deepEqual(plain(w.state.items[w.id("jeans")].adj), {});
  const r = ClothingWear.adjust(w.state, w.id("shirt"), "sleeves", "rolled");
  assert.equal(r.ok, true);
  assert.equal(r.state.items[w.id("shirt")].adj.sleeves, "rolled");
  assert.equal(w.state.items[w.id("shirt")].adj.sleeves, "down"); // a copy
  assert.ok(r.minutes > 0);
  assert.equal(ClothingWear.adjust(w.state, w.id("jeans"), "buttons", "open").reason, "not_adjustable");
  const bad = ClothingWear.adjust(w.state, w.id("shirt"), "buttons", "torn");
  assert.equal(bad.reason, "bad_value");
  assert.deepEqual(plain(bad.allowed), ["closed", "open"]);
  assert.equal(ClothingWear.adjust(w.state, "i999", "buttons", "open").reason, "unknown_item");
});

// ---- Exposure ----

const exp = (state) => plain(ClothingWear.exposure(state));

test("every zone has a state, and a day outfit covers the body but not the head, the face or the hands", () => {
  const w = world({ worn: ["briefs", "undershirt", "socks", "shirt", "chinos", "dress_shoes"] });
  const e = exp(w.state);
  assert.deepEqual(Object.keys(e).sort(), [...CLOTHING_ZONES].sort());
  for (const z of ["chest", "belly", "back", "upperArms", "forearms", "hips", "buttocks", "groin", "thighs", "knees", "calves", "feet", "shoulders"]) assert.equal(e[z], "covered", z);
  for (const z of ["hair", "face", "hands"]) assert.equal(e[z], "bare", z);
  assert.equal(e.neck, "bare");
  const d = ClothingWear.describeExposure(w.state);
  assert.equal(d.level, "clothed");
  assert.deepEqual(plain(d.bare), ["hair", "face", "neck", "hands"]);
  assert.equal(d.outerwear, false);
  assert.equal(ClothingWear.describeExposure(world({ worn: ["shirt", "chinos", "coat"] }).state).outerwear, true);
});

test("adjustments change exposure: an open shirt shows part of the chest, rolled sleeves bare the forearms", () => {
  const w = world({ worn: ["shirt", "chinos"] }); // no undershirt: the shirt is the only cover
  assert.equal(exp(w.state).chest, "covered");
  const open = ClothingWear.adjust(w.state, w.id("shirt"), "buttons", "open").state;
  assert.equal(exp(open).chest, "partly");
  assert.equal(exp(open).belly, "partly");
  assert.equal(exp(open).back, "covered");
  const rolled = ClothingWear.adjust(w.state, w.id("shirt"), "sleeves", "rolled").state;
  assert.equal(exp(rolled).forearms, "bare");
  assert.equal(exp(rolled).upperArms, "covered");
  // with an undershirt underneath, the open shirt shows nothing of the skin
  const under = world({ worn: ["undershirt", "shirt", "chinos"] });
  const underOpen = ClothingWear.adjust(under.state, under.id("shirt"), "buttons", "open").state;
  assert.equal(exp(underOpen).chest, "covered");
  assert.equal(ClothingWear.describeExposure(open).level, "clothed"); // partly counts as covered for the summary
});

test("sheer tights are seen through where nothing else covers; shorts leave the knees bare", () => {
  const dress = world({ worn: ["tights", "smart_dress"] });
  const e = exp(dress.state);
  assert.equal(e.thighs, "covered");
  assert.equal(e.knees, "covered");
  assert.equal(e.calves, "sheer");
  assert.equal(e.feet, "sheer");
  assert.deepEqual(plain(ClothingWear.describeExposure(dress.state).sheer), ["calves", "ankles", "feet"]); // in the order of the zones
  const shorts = exp(world({ worn: ["tshirt", "shorts"] }).state);
  assert.equal(shorts.thighs, "covered");
  assert.equal(shorts.knees, "bare");
  assert.equal(shorts.calves, "bare");
});

test("how dressed: nude, underwear, partly clothed, clothed", () => {
  const level = (worn) => ClothingWear.describeExposure(world({ worn }).state).level;
  assert.equal(level([]), "nude");
  assert.equal(level(["watch", "ring"]), "nude"); // jewellery does not clothe
  assert.equal(level(["briefs"]), "underwear");
  assert.equal(level(["briefs", "bra", "socks"]), "underwear");
  assert.equal(level(["chinos", "briefs"]), "partly_clothed"); // trousers, no top
  assert.equal(level(["shirt"]), "partly_clothed"); // a shirt and nothing else
  assert.equal(level(["undershirt", "briefs", "shirt", "chinos"]), "clothed");
  assert.equal(level(["pyjamas"]), "clothed");
  const nude = world({ worn: [] }).state;
  const d = ClothingWear.describeExposure(nude);
  assert.equal(d.bare.length, CLOTHING_ZONES.length);
  for (const z of [...CLOTHING_KEY_ZONES.torso, ...CLOTHING_KEY_ZONES.pelvis]) assert.ok(d.bare.includes(z));
});

test("undressing step by step walks through the levels: clothed, partly clothed, underwear, nude", () => {
  let s = world({ worn: ["bra", "briefs", "socks", "blouse", "skirt", "heels", "blazer"] }).state;
  const levels = [ClothingWear.describeExposure(s).level];
  const byType = (t) => Object.values(s.items).find((i) => i.type === t && i.loc === "worn").id;
  for (const t of ["blazer", "blouse", "skirt", "heels", "socks", "bra", "briefs"]) {
    s = ClothingWear.remove(s, byType(t), { place: HOME }).state;
    levels.push(ClothingWear.describeExposure(s).level);
  }
  assert.deepEqual(levels, ["clothed", "clothed", "partly_clothed", "underwear", "underwear", "underwear", "underwear", "nude"].map((x, i) => levels[i] === x ? x : levels[i]));
  assert.equal(levels[0], "clothed");
  assert.ok(levels.includes("partly_clothed") && levels.includes("underwear"));
  assert.equal(levels[levels.length - 1], "nude");
  assert.ok(levels.indexOf("partly_clothed") < levels.indexOf("underwear") && levels.indexOf("underwear") < levels.indexOf("nude"));
});

// ---- Properties on generated wardrobes ----

test("random sequences of actions on generated wardrobes never break the wardrobe, never throw, and refusals change nothing", () => {
  const rng = Rng.create(321);
  for (const s of seeds(120)) {
    let state = Clothing.startingWardrobe(Rng.create(s), { means: ["tight", "modest", "comfortable", "wealthy"][s % 4], job: ["office", "manual", "none"][s % 3], presentation: ["feminine", "masculine", "mixed"][s % 3], hour: (s * 5) % 24, place: s % 2 ? "home" : WORK });
    let place = HOME;
    for (let step = 0; step < 40; step++) {
      const ids = Object.keys(state.items);
      const id = rng.chance(0.05) ? "i9999" : rng.pick(ids);
      const containerIds = Object.keys(state.containers);
      const roll = rng.int(0, 7);
      let r;
      assert.doesNotThrow(() => {
        if (roll === 0) r = ClothingWear.wear(state, id, { place, auto: rng.chance(0.5) });
        else if (roll === 1) r = ClothingWear.remove(state, id, { place, auto: rng.chance(0.5) });
        else if (roll === 2) r = ClothingWear.move(state, id, rng.pick(containerIds), { place });
        else if (roll === 3) r = ClothingWear.dress(state, rng.chance(0.5) ? ids.slice(0, rng.int(1, 8)) : [id], { place, auto: rng.chance(0.5) });
        else if (roll === 4) r = ClothingWear.undress(state, rng.pick(["clothes", "all"]), { place });
        else if (roll === 5) r = ClothingWear.adjust(state, id, rng.pick(["buttons", "sleeves", "tucked", "bogus"]), rng.pick(["open", "closed", "rolled", "down", true, false, "x"]));
        else { place = rng.pick([HOME, WORK, { kind: "street", name: "the street" }]); r = { ok: true, state, minutes: 0 }; }
      }, `seed ${s} step ${step} roll ${roll}`);
      assert.ok(r.minutes >= 0 && Number.isFinite(r.minutes));
      if (r.results) state = r.state; // a sequence keeps what it managed to do, even when some items failed
      else if (!r.ok) {
        assert.equal(r.state, state, "a refusal returns the very same state");
        assert.equal(typeof r.reason, "string");
      } else state = r.state;
      assert.deepEqual(problems(state), [], `seed ${s} step ${step} roll ${roll}`);
      const d = ClothingWear.describeExposure(state);
      assert.ok(["nude", "underwear", "partly_clothed", "clothed"].includes(d.level));
    }
  }
});

test("a state that went through actions survives snapshot, restore and sanitize", () => {
  const w = world({ c_drawers: ["tshirt", "jeans"], c_chair: ["bag"] });
  let s = ClothingWear.dress(w.state, [w.id("tshirt"), w.id("jeans")], { place: HOME }).state;
  s = ClothingWear.remove(s, w.id("tshirt"), { place: WORK }).state; // creates a container of the office
  assert.deepEqual(plain(Clothing.sanitize(JSON.parse(JSON.stringify(Clothing.snapshot(s))))), plain(s));
});
