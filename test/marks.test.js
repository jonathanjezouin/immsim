// C9: body marks (tattoos, piercings, scars, birthmarks).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Rng, Clothing, ClothingCare, Marks, Shop } = app;

const DAY = 86400000;
const TUE = Date.UTC(1995, 2, 14, 13, 0); // Tuesday 13:00
const SUN = Date.UTC(1995, 2, 12, 13, 0);
const open = (ms) => Shop.hours("tattoo", ms, 1995).open;
const ctx = (over = {}) => Object.assign({ shop: "tattoo", isOpen: open, clockMs: TUE, era: 1, walletCents: 100000, age: 30, adult: true, rng: Rng.create(1) }, over);
const act = (raw) => Marks.parseActions(raw).actions;
const wardrobe = (seed = 3) => ClothingCare.ensureContainers(Clothing.startingWardrobe(Rng.create(seed), { year: 1995, means: "comfortable", job: "office", physique: { age: 30, build: "average", presentation: "mixed" } }));
const withMark = (spec) => { const s = Marks.create(); s.list.push(Object.assign({ id: "m1", kind: "tattoo", spot: "forearms", side: "left", size: "small", motif: "anchor", why: null, cause: null, atMs: 0, state: "healed", healUntil: null, inflamed: null, inflamedUntil: null, tendedDay: null, feeling: 0, faded: 0, lasered: [] }, spec)); s.nextId = 2; return s; };

test("labels read like a person would describe the mark", () => {
  assert.equal(Marks.label(withMark({}).list[0]), "a small anchor tattoo on the left forearm");
  const p = withMark({ kind: "piercing", spot: "ears", side: "both", size: "small", motif: null }).list[0];
  assert.equal(Marks.label(p), "both ears pierced");
  assert.match(Marks.label(withMark({ state: "healing" }).list[0]), /still healing/);
});

test("initial marks are deterministic per seed and respect age", () => {
  const draw = (seed, age) => plain(Marks.drawInitial(Rng.create(seed), { age, presentation: "feminine", means: "modest", job: "manual", clockMs: TUE }));
  assert.deepEqual(draw(7, 30), draw(7, 30));
  for (let seed = 1; seed < 60; seed++) {
    const s = draw(seed, 15);
    assert.ok(s.list.every((m) => m.kind !== "tattoo"), "a 15 year old has no tattoo");
  }
  let any = 0;
  for (let seed = 1; seed < 80; seed++) if (draw(seed, 28).list.some((m) => m.kind === "tattoo")) any++;
  assert.ok(any > 5 && any < 60, "some adults are tattooed, most are not: " + any);
});

test("declared marks replace the draw", () => {
  const declared = Marks.parseInit([{ kind: "tattoo", spot: "back", size: "large", motif: "dragon" }, { kind: "bogus", spot: "x" }], 30);
  assert.equal(declared.length, 1);
  const s = Marks.drawInitial(Rng.create(2), { age: 30, clockMs: TUE, declared });
  assert.equal(s.list.length, 1);
  assert.equal(s.list[0].kind, "tattoo");
  assert.equal(s.list[0].spot, "back");
  assert.equal(Marks.parseInit("nothing", 30), null);
  assert.deepEqual(plain(Marks.parseInit([{ kind: "tattoo", spot: "back", size: "small", motif: "star" }], 16)), []);
});

test("parseActions cleans the AI's list and caps it", () => {
  const r = Marks.parseActions([
    { action: "Tattoo", spot: "forearms", side: "left", size: "small", motif: "anchor" },
    { action: "tend", mark: "[m2]" }, { action: "tend" }, { action: "fly" }, 5,
    { action: "scar", spot: "knees", size: "small" }, { action: "tend", mark: "m3" },
  ]);
  assert.equal(r.actions.length, 3);
  assert.equal(r.actions[1].mark, "m2");
  assert.ok(r.ignored.length >= 4);
});

test("a tattoo needs a studio, opening hours, age, money and a free spot", () => {
  const a = act([{ action: "tattoo", spot: "forearms", side: "left", size: "small", motif: "anchor" }]);
  const s0 = Marks.create();
  const reason = (c) => Marks.applyActions(s0, a, c).results[0].reason;
  assert.equal(reason(ctx({ shop: null })), "no_studio");
  assert.equal(reason(ctx({ clockMs: SUN })), "closed");
  assert.equal(reason(ctx({ age: 17 })), "too_young");
  assert.equal(reason(ctx({ walletCents: 100 })), "cannot_afford");
  const ok = Marks.applyActions(s0, a, ctx());
  assert.equal(ok.results[0].ok, true);
  assert.equal(ok.state.list.length, 1);
  assert.equal(ok.state.list[0].state, "healing");
  assert.equal(ok.charges.length, 1);
  assert.equal(ok.charges[0].cents, Marks.priceOf(a[0], 1));
  assert.ok(ok.events.some((e) => e.type === "pain_sharp"));
  assert.equal(s0.list.length, 0, "the input state is not mutated");
  const big = act([{ action: "tattoo", spot: "back", side: "centre", size: "large", motif: "dragon" }]);
  const s1 = Marks.applyActions(s0, big, ctx()).state;
  assert.equal(Marks.applyActions(s1, big, ctx()).results[0].reason, "occupied");
});

test("two actions in one turn cannot overspend the wallet", () => {
  const a = act([{ action: "tattoo", spot: "forearms", side: "left", size: "small", motif: "anchor" }, { action: "tattoo", spot: "calves", side: "left", size: "small", motif: "star" }]);
  const price = Marks.priceOf(a[0], 1);
  const r = Marks.applyActions(Marks.create(), a, ctx({ walletCents: price + 10 }));
  assert.deepEqual(plain(r.results.map((x) => x.ok)), [true, false]);
  assert.equal(r.results[1].reason, "cannot_afford");
});

test("piercings: adult-only spots, both ears cost more, taking one out", () => {
  const nose = act([{ action: "piercing", spot: "nose", side: "centre" }]);
  assert.equal(Marks.applyActions(Marks.create(), nose, ctx({ age: 16, adult: false })).results[0].ok, false);
  const one = Marks.priceOf(act([{ action: "piercing", spot: "ears", side: "left" }])[0], 1);
  const both = Marks.priceOf(act([{ action: "piercing", spot: "ears", side: "both" }])[0], 1);
  assert.ok(both > one);
  const s = Marks.applyActions(Marks.create(), nose, ctx()).state;
  const out = Marks.applyActions(s, act([{ action: "remove_piercing", mark: "m1" }]), ctx({ shop: null }));
  assert.equal(out.results[0].ok, true);
  assert.equal(out.state.list.length, 0);
  assert.equal(Marks.applyActions(withMark({}), act([{ action: "remove_piercing", mark: "m1" }]), ctx()).results[0].reason, "not_a_piercing");
});

test("scars are rate-limited and never come from a studio", () => {
  const a = act([{ action: "scar", spot: "knees", side: "left", size: "small" }]);
  const r = Marks.applyActions(Marks.create(), a, ctx({ shop: null }));
  assert.equal(r.results[0].ok, true);
  assert.equal(r.state.lastScarMs, TUE);
  assert.equal(Marks.applyActions(r.state, a, ctx({ shop: null, clockMs: TUE + DAY })).results[0].reason, "too_soon");
  assert.equal(Marks.applyActions(r.state, a, ctx({ shop: null, clockMs: TUE + 6 * DAY })).results[0].ok, true);
});

test("laser: only at a clinic, spaced sessions, fades then removes", () => {
  const t = withMark({ size: "small" });
  const a = act([{ action: "laser", mark: "m1" }]);
  assert.equal(Marks.applyActions(t, a, ctx()).results[0].reason, "no_clinic");
  const clinic = (over = {}) => ctx(Object.assign({ shop: "clinic", isOpen: (ms) => Shop.hours("clinic", ms, 1995).open }, over));
  const r = Marks.applyActions(t, a, clinic());
  assert.equal(r.results[0].ok, true);
  assert.ok(r.state.list[0].faded > 0);
  assert.equal(Marks.applyActions(r.state, a, clinic({ clockMs: TUE + DAY })).results[0].reason, "too_soon");
  let s = r.state, ms = TUE;
  for (let i = 0; i < 12 && s.list.length; i++) { ms += 60 * DAY; s = Marks.applyActions(s, a, clinic({ clockMs: ms })).state; }
  assert.equal(s.list.length, 0, "the tattoo eventually fades out");
});

test("healing: marks heal with time; untended ones may get inflamed, tending helps", () => {
  const s0 = Marks.applyActions(Marks.create(), act([{ action: "tattoo", spot: "forearms", side: "left", size: "small", motif: "anchor" }]), ctx()).state;
  const heal = s0.list[0].healUntil;
  const r = Marks.advance(s0, TUE, heal + DAY, Rng.create(9));
  assert.equal(r.state.list[0].state, "healed");
  assert.ok(r.notes.some((n) => /healed/.test(n)));
  let inflamed = 0;
  for (let seed = 1; seed <= 40; seed++) if (Marks.advance(s0, TUE, TUE + 6 * DAY, Rng.create(seed)).notes.some((n) => /inflamed/.test(n))) inflamed++;
  assert.ok(inflamed > 0, "complications happen sometimes");
  const healed = withMark({});
  assert.equal(Marks.advance(healed, TUE, TUE + 30 * DAY, Rng.create(1)).state, healed, "nothing to heal: same state back");
  const tend = Marks.applyActions(s0, act([{ action: "tend", mark: "m1" }]), ctx({ shop: null }));
  assert.equal(tend.results[0].ok, true);
  assert.equal(Marks.applyActions(withMark({}), act([{ action: "tend", mark: "m1" }]), ctx()).results[0].reason, "no_need");
});

test("visibility follows what is worn; the impression follows the milieu", () => {
  const w = wardrobe();
  const tat = withMark({ spot: "forearms", side: "both", size: "large" });
  const vis = Marks.visibility(tat, w)[0].showing;
  assert.ok(["visible", "partly", "hidden"].includes(vis));
  const shown = [{ kind: "tattoo", size: "large", facial: false, faded: 0 }];
  assert.ok(Marks.impression(shown, "professional").delta < 0);
  assert.ok(Marks.impression(shown, "youth").delta > 0);
  assert.equal(Marks.impression(shown, "private").delta, 0);
  assert.ok(Marks.impression(shown, "professional").tags.some((t) => t.id === "tattooed"));
  assert.equal(Marks.impression([], "professional").delta, 0);
  const faded = Marks.impression([{ kind: "tattoo", size: "large", facial: false, faded: 100 }], "professional");
  assert.equal(faded.delta, 0);
});

test("nickel allergy: cheap jewellery worn for hours gives a rash, then it fades", () => {
  const w = wardrobe();
  const cheap = plain(Clothing.makeItem(Rng.create(4), "necklace", { means: "modest", physique: w.physique, id: "i900" }));
  cheap.tier = "budget";
  const ww = JSON.parse(JSON.stringify(w));
  ww.items[cheap.id] = cheap; ww.worn = Object.assign({}, ww.worn, { neckJewel: cheap.id });
  const s = Object.assign(Marks.create(), { allergy: "nickel" });
  const r = Marks.irritation(s, ww, 600);
  assert.ok(r.state.irritation > 0, "irritation builds up");
  assert.ok(r.notes.length > 0 && r.state.irritated, "a rash is noted");
  assert.equal(Marks.irritation(Marks.create(), ww, 600).notes.length, 0, "no allergy, no rash");
  const none = Marks.irritation(Marks.create(), w, 600);
  assert.equal(none.notes.length, 0);
});

test("sanitize accepts a valid state and rejects a corrupt one", () => {
  const s = Marks.applyActions(Marks.create(), act([{ action: "tattoo", spot: "forearms", side: "left", size: "small", motif: "anchor" }]), ctx()).state;
  assert.deepEqual(plain(Marks.sanitize(JSON.parse(JSON.stringify(s)))), plain(s));
  assert.equal(Marks.sanitize(null), null);
  assert.equal(Marks.sanitize({ version: 2, list: [] }), null);
  const bad = JSON.parse(JSON.stringify(s)); bad.list[0].motif = "nope";
  assert.equal(Marks.sanitize(bad), null);
  const dup = JSON.parse(JSON.stringify(s)); dup.list.push(Object.assign({}, dup.list[0]));
  assert.equal(Marks.sanitize(dup), null);
  const many = JSON.parse(JSON.stringify(s)); many.nextId = 0;
  assert.equal(Marks.sanitize(many), null);
});

test("block tells the AI what shows, the studio prices and the rules", () => {
  const w = wardrobe();
  const s = withMark({ spot: "forearms", side: "both" });
  const text = Marks.block({ marks: s, wardrobe: w, place: { kind: "shop", name: "the tattoo studio" }, shop: "tattoo", clockMs: TUE, year: 1995, currency: "£", age: 30, adult: true, isOpen: open });
  assert.match(text, /tattoo/i);
  assert.equal(Marks.block({ marks: null }), "");
});

test("tattoo studios and clinics are shops with their own hours", () => {
  assert.equal(Shop.kindFor({ kind: "shop", name: "the tattoo studio" }), "tattoo");
  assert.equal(Shop.kindFor({ kind: "shop", name: "the laser clinic" }), "clinic");
  assert.equal(Shop.hours("tattoo", TUE, 1995).open, true);
  assert.equal(Shop.hours("tattoo", SUN, 1995).open, false);
  assert.equal(Shop.hours("clinic", Date.UTC(1995, 2, 18, 11, 0), 1995).open, false);
});

test("a mark given by a description instead of an id is found only when exactly one mark fits", () => {
  const healing = withMark({ id: "m1", state: "healing", healUntil: TUE + 5 * DAY });
  const a = act([{ action: "tend", mark: "anchor_tattoo_left_forearm" }]);
  assert.equal(a[0].mark, null);
  const ok = Marks.applyActions(healing, a, ctx({ shop: null }));
  assert.equal(ok.results[0].ok, true);
  assert.equal(ok.results[0].mark, "m1");
  const two = Object.assign(healing, {}); two.list.push(Object.assign({}, healing.list[0], { id: "m2" }));
  assert.equal(Marks.applyActions(two, a, ctx({ shop: null })).results[0].reason, "unknown_mark");
  assert.equal(Marks.applyActions(withMark({}), a, ctx({ shop: null })).results[0].reason, "unknown_mark", "a healed mark needs no care");
  assert.equal(Marks.parseActions([{ action: "tend" }]).actions.length, 0, "nothing at all is still ignored");
});
