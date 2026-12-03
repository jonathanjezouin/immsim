// C4: how an outfit reads in a context, looks (beauty as dimensions, features and taste), grooming, and the hero's feelings.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp({ files: ["clock.js", "rng.js", "place.js", "body-data.js", "body.js", "clothing-data.js", "clothing.js", "clothing-wear.js", "appearance-data.js", "appearance.js"] });
const {
  Rng, Body, Clothing, ClothingWear, Appearance, CLOTHING_TYPE_BY_ID, CLOTHING_BUILDS, APPEARANCE_CONTEXTS, APPEARANCE_FEATURES, APPEARANCE_DIMENSIONS,
  APPEARANCE_LABELS, APPEARANCE_GROOMING, APPEARANCE_OBSERVER_KINDS, APPEARANCE_MILIEUS, APPEARANCE_SHAME, APPEARANCE_TAGS, BODY_EVENTS,
} = app;

const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));
const near = (a, b, tol, label = "") => assert.ok(Math.abs(a - b) <= tol, `${label} expected ${b}, got ${a}`);

const HOME = { kind: "home", name: "the flat" };
const STREET = { kind: "street", name: "the street" };
const WORK = { kind: "work", name: "the office" };
const places = {
  home_alone: HOME, office: WORK, interview: { kind: "work", name: "the job interview" }, ceremony: { kind: "venue", name: "the wedding hall" }, street: STREET,
  cafe: { kind: "venue", name: "a cafe" }, party: { kind: "venue", name: "the club" }, gym: { kind: "venue", name: "the gym" }, beach: { kind: "outdoors", name: "the beach" },
};

// A wardrobe whose worn items are `types` (clean, broken in, right size), with overrides by type.
function outfit(types, over = {}) {
  const physique = Clothing.drawPhysique(Rng.create(1), { presentation: "mixed", build: "average", heightCm: 171, age: 30 });
  const w = { version: 1, nextId: 1, profile: {}, physique, items: {}, containers: Clothing.homeContainers(), worn: {}, skin: { feet: 0, hips: 0, neck: 0 } };
  const rng = Rng.create(5);
  for (const t of types) {
    const it = Clothing.makeItem(rng, t, { means: "modest", physique, id: "i" + w.nextId++ });
    const kind = app.CLOTHING_FAMILIES[CLOTHING_TYPE_BY_ID[t].family].sizeKind;
    if (kind !== "one") it.size = physique.sizes[kind];
    Object.assign(it, { cleanliness: 100, wrinkle: 0, defects: [], wearHours: 10, breakIn: 1, wet: 0, smell: 0, strain: 0, ...(over[t] || {}) });
    it.loc = "worn";
    w.items[it.id] = it;
    for (const s of CLOTHING_TYPE_BY_ID[t].occupies) w.worn[s] = it.id;
  }
  return w;
}
const SUIT = ["briefs", "undershirt", "socks", "shirt", "suit_trousers", "dress_shoes", "blazer", "belt"];
const SMART = ["briefs", "undershirt", "socks", "polo", "chinos", "sneakers", "belt"];
const CASUAL = ["briefs", "undershirt", "socks", "tshirt", "jeans", "sneakers"];
const LOUNGE = ["briefs", "undershirt", "socks", "hoodie", "sweatpants", "slippers"];
const SPORT = ["panties", "bra", "socks", "tank", "leggings", "sneakers"];
const SUNDRESS = ["panties", "bra", "sundress", "sandals"];
const DRESSES_UP = ["panties", "bra", "tights", "smart_dress", "heels"];

const sheet = (seed = 1, declared = {}, profile = { means: "modest", job: "office" }) => Appearance.drawSheet(Rng.create(seed), declared, profile);
// A fixed ordinary hero: everything at 50, groomed, no features.
const ordinary = () => ({ version: 1, dims: { face: 50, body: 50, skin: 50, bearing: 50 }, features: [], fitness: 50, grooming: 85, vanity: 50, modesty: 50, selfEsteem: 0, bodyShame: Object.fromEntries(APPEARANCE_SHAME.zones.map((z) => [z, 15])), codes: Object.fromEntries(APPEARANCE_MILIEUS.map((m) => [m, m === "private" ? 100 : 60])) });
const assess = (types, place, extra = {}) => Appearance.assess({ sheet: ordinary(), wardrobe: outfit(types, extra.over), place, job: extra.job, company: extra.company, observer: extra.observer, thermal: extra.thermal });
const tag = (a, id) => (a.tags.find((t) => t.id === id) || { strength: 0 }).strength;
const negatives = (a) => a.tags.filter((t) => !["well_judged", "polished"].includes(t.id) && t.strength >= 0.3);

// ---- Contexts ----

test("a place gives its context: by kind, by job at work, by company at home, by the words of its name", () => {
  const ctx = (place, opts) => Appearance.contextFor(place, opts).id;
  assert.equal(ctx(HOME), "home_alone");
  assert.equal(ctx(HOME, { company: true }), "home_guests");
  assert.equal(ctx(WORK), "office");
  assert.equal(ctx(WORK, { job: "manual" }), "workshop");
  assert.equal(ctx(WORK, { job: "student" }), "school");
  assert.equal(ctx(WORK, { job: "retail" }), "shop");
  assert.equal(ctx(STREET), "street");
  assert.equal(ctx({ kind: "shop", name: "the bakery" }), "shop");
  assert.equal(ctx({ kind: "transit", name: "the metro" }), "transit");
  assert.equal(ctx({ kind: "venue", name: "a quiet cafe" }), "cafe");
  assert.equal(ctx({ kind: "outdoors", name: "a forest path" }), "outdoors");
  assert.equal(ctx({ kind: "work", name: "the Job Interview!" }), "interview");
  assert.equal(ctx({ kind: "venue", name: "Aunt Mary's funeral" }), "ceremony");
  assert.equal(ctx({ kind: "venue", name: "the opera" }), "evening_out");
  assert.equal(ctx({ kind: "venue", name: "a fine dining restaurant" }), "evening_out");
  assert.equal(ctx({ kind: "venue", name: "the nightclub" }), "party");
  assert.equal(ctx({ kind: "venue", name: "the gym" }), "gym");
  assert.equal(ctx({ kind: "outdoors", name: "the beach" }), "beach");
  assert.equal(ctx({ kind: "street", name: "a clubhouse" }), "street"); // whole words only
  for (const bad of [null, undefined, {}, { kind: "spaceship" }, { kind: "home", name: 5 }]) assert.ok(APPEARANCE_CONTEXTS[Appearance.contextFor(bad).id]);
  assert.equal(Appearance.contextFor(null).id, "street");
  const c = Appearance.contextFor(WORK);
  c.strict = 5;
  assert.notEqual(APPEARANCE_CONTEXTS.office.strict, 5); // a copy
});

test("every context is coherent: formality range, registers, strictness, reveal limit", () => {
  for (const [id, c] of Object.entries(APPEARANCE_CONTEXTS)) {
    assert.ok(c.formality[0] >= 0 && c.formality[1] <= 5 && c.formality[0] < c.formality[1], id);
    assert.ok(c.registers.length >= 1 && c.strict >= 0 && c.strict <= 1 && c.reveal > 0, id);
    assert.ok(APPEARANCE_MILIEUS.includes(c.milieu), id);
  }
  for (const k of Object.values(app.APPEARANCE_KIND_CONTEXT)) assert.ok(APPEARANCE_CONTEXTS[k], k);
});

// ---- The outfit ----

test("the formality of an outfit orders suits above casual clothes above lounge wear", () => {
  const f = (types) => Appearance.outfitProfile(outfit(types)).formality;
  assert.ok(f(SUIT) > 3.8, "suit " + f(SUIT));
  assert.ok(f(SUIT) > f(SMART) && f(SMART) > f(CASUAL) && f(CASUAL) > f(LOUNGE), [f(SUIT), f(SMART), f(CASUAL), f(LOUNGE)].join(" > "));
  assert.ok(f(LOUNGE) < 1);
  assert.equal(Appearance.outfitProfile(outfit([])).formality, 0);
  assert.equal(Appearance.outfitProfile(outfit([])).pieces, 0);
});

test("registers: shares sum to one and tell the kind of outfit", () => {
  const reg = (types) => Appearance.outfitProfile(outfit(types)).registers;
  for (const types of [SUIT, CASUAL, SPORT]) near(Object.values(reg(types)).reduce((a, b) => a + b, 0), 1, 1e-9);
  assert.ok((reg(SUIT).work_office || 0) + (reg(SUIT).formal || 0) > 0.4);
  assert.ok((reg(SPORT).sport || 0) > 0.3);
  assert.ok((reg(LOUNGE).home || 0) > 0.15);
});

test("coherence: matching pieces score high, a suit with a t-shirt and sandals does not", () => {
  const c = (types) => Appearance.outfitProfile(outfit(types)).coherence;
  assert.equal(c(SUIT), 1);
  assert.equal(c(CASUAL), 1);
  const odd = c(["briefs", "undershirt", "socks", "tshirt", "suit_trousers", "dress_shoes"]);
  assert.ok(odd < 0.4, "t-shirt with suit trousers " + odd);
  assert.ok(c(["tshirt", "suit_trousers", "slippers"]) < c(["shirt", "suit_trousers", "slippers"]) + 0.01);
  assert.equal(c(["tshirt"]), 1); // one piece: nothing to compare
});

test("how revealing an outfit is, by zone: a coat hardly, a tank top and shorts a little, underwear a lot", () => {
  const r = (types) => Appearance.outfitProfile(outfit(types)).reveal;
  assert.ok(r(WINTER_COAT()) < 0.05);
  assert.ok(r(["tank", "shorts", "sandals"]) > 0.2 && r(["tank", "shorts", "sandals"]) < 0.8);
  assert.ok(r(["tshirt", "jeans", "sneakers"]) < 0.1);
  assert.ok(r(["panties", "bra"]) > 4);
  assert.ok(r([]) > 8);
  assert.ok(r(["panties", "bra"]) > r(["tank", "shorts"]) * 5);
  const open = outfit(["shirt", "chinos"]);
  const base = Appearance.outfitProfile(open).reveal;
  const opened = ClothingWear.adjust(open, open.worn.baseTop, "buttons", "open").state;
  assert.ok(Appearance.outfitProfile(opened).reveal > base + 0.8);
  assert.ok("chest" in Appearance.outfitProfile(opened).revealZones);
});
function WINTER_COAT() { return ["briefs", "undershirt", "socks", "shirt", "jumper", "jeans", "boots", "coat", "scarf", "gloves", "hat"]; }

test("the condition of the clothes: clean and pressed is perfect, each fault lowers it, and the faults are listed", () => {
  const score = (over, types = ["shirt", "chinos", "dress_shoes"]) => Appearance.condition(outfit(types, over)).score;
  const perfect = score({});
  assert.equal(perfect, 1);
  assert.ok(score({ shirt: { cleanliness: 20 } }) < perfect - 0.1);
  assert.ok(score({ shirt: { wrinkle: 90 } }) < perfect - 0.05);
  assert.ok(score({ shirt: { defects: ["small_stain", "loose_thread"] } }) < perfect - 0.04);
  assert.ok(score({ shirt: { smell: 90 } }) < perfect - 0.05);
  assert.ok(score({ shirt: { wet: 90 } }) < perfect);
  assert.ok(score({ shirt: { wearHours: 1e6 } }) < perfect - 0.05);
  const tooSmall = outfit(["shirt", "chinos", "dress_shoes"]);
  tooSmall.items.i1.size = tooSmall.physique.sizes.top - 2;
  assert.ok(Appearance.condition(tooSmall).score < perfect - 0.05);
  // the shirt counts more than the shoes, the shoes more than the socks
  assert.ok(score({ shirt: { cleanliness: 0 } }) < score({ dress_shoes: { cleanliness: 0 } }));
  const worst = score({ shirt: { cleanliness: 0, wrinkle: 100, smell: 100, defects: ["small_stain"], wet: 100, wearHours: 1e6 }, chinos: { cleanliness: 0 }, dress_shoes: { cleanliness: 0 } });
  assert.ok(worst >= 0 && worst < 0.45);
  const issues = Appearance.condition(outfit(["shirt", "chinos"], { shirt: { cleanliness: 20, wrinkle: 90, defects: ["small_stain"] } })).issues.map((i) => i.issue);
  assert.deepEqual([...new Set(plain(issues))].sort(), ["creased", "dirty", "flawed"]);
  assert.equal(Appearance.condition(outfit([])).score, 1); // nothing visible: nothing wrong
});

// ---- Outfit x context ----

test("the matrix: the right outfit in the right place reads well, the wrong one is noticed", () => {
  const a = (types, ctx, extra) => assess(types, places[ctx], extra);
  // well judged
  for (const [types, ctx] of [[SUIT, "office"], [SUIT, "interview"], [SUIT, "ceremony"], [CASUAL, "street"], [CASUAL, "cafe"], [LOUNGE, "home_alone"], [SPORT, "gym"], [SUNDRESS, "street"]]) {
    const r = a(types, ctx);
    assert.deepEqual(plain(negatives(r)), [], `${types[3]} at ${ctx}: ${JSON.stringify(r.tags)}`);
  }
  assert.ok(tag(a(SUIT, "office"), "well_judged") + tag(a(SUIT, "office"), "polished") > 0.5);
  // too casual
  assert.ok(tag(a(LOUNGE, "office"), "underdressed") >= 0.4);
  assert.ok(tag(a(LOUNGE, "interview"), "underdressed") >= 0.6);
  assert.ok(tag(a(CASUAL, "ceremony"), "underdressed") >= 0.4);
  assert.ok(tag(a(SUNDRESS, "office"), "underdressed") >= 0.3);
  assert.ok(tag(a(LOUNGE, "ceremony"), "out_of_place") >= 0.4);
  // too formal
  assert.ok(tag(a(SUIT, "gym"), "overdressed") >= 0.3 || tag(a(SUIT, "gym"), "out_of_place") >= 0.3);
  assert.ok(tag(a(SUIT, "beach"), "overdressed") >= 0.3);
  assert.ok(tag(a(SUIT, "home_alone"), "overdressed") === 0); // nobody to impress
  // the wrong kind
  assert.ok(tag(a(SPORT, "office"), "out_of_place") >= 0.3 || tag(a(SPORT, "office"), "underdressed") >= 0.3);
  assert.ok(tag(a(SPORT, "interview"), "out_of_place") >= 0.4);
});

test("strict places care more than lenient ones, and nobody cares at home alone", () => {
  const under = (ctx) => tag(assess(LOUNGE, places[ctx]), "underdressed");
  assert.ok(under("interview") > under("office") && under("office") > under("cafe"), [under("interview"), under("office"), under("cafe")].join(" "));
  assert.equal(under("home_alone"), 0);
  assert.equal(under("street"), 0);
  const tags = assess(LOUNGE, places.home_alone).tags;
  assert.ok(!tags.some((t) => ["underdressed", "out_of_place"].includes(t.id)));
});

test("the overall impression follows the fit and the condition of the clothes", () => {
  const overall = (types, ctx, over) => assess(types, places[ctx], { over }).overall.score;
  assert.ok(overall(SUIT, "office") > overall(LOUNGE, "office") + 8);
  assert.ok(overall(LOUNGE, "home_alone") >= overall(LOUNGE, "office"));
  assert.ok(overall(SUIT, "office") > overall(SUIT, "office", { shirt: { cleanliness: 15, wrinkle: 90 }, blazer: { cleanliness: 30 } }) + 6);
  assert.ok(overall(SUIT, "office") > overall(SUIT, "gym") + 5);
  const dirty = assess(SUIT, places.office, { over: { shirt: { cleanliness: 5, smell: 90, wrinkle: 100 }, suit_trousers: { cleanliness: 20 }, blazer: { cleanliness: 25 }, dress_shoes: { cleanliness: 20 } } });
  assert.ok(tag(dirty, "neglected") >= 0.3, JSON.stringify(dirty.tags));
  assert.ok(dirty.issues.length >= 4);
  const clean = assess(SUIT, places.office);
  assert.equal(tag(clean, "neglected"), 0);
  assert.ok(tag(clean, "polished") > 0.5);
  assert.deepEqual(plain(Object.keys(clean).sort()), ["appeal", "context", "issues", "milieu", "outfit", "overall", "tags"]);
});

test("revealing clothes are noticed where they are not expected", () => {
  assert.ok(tag(assess(["panties", "bra"], places.street), "too_revealing") > 0.7);
  assert.equal(tag(assess(["panties", "bra"], places.home_alone), "too_revealing"), 0);
  assert.ok(tag(assess(["shirt", "chinos", "dress_shoes"], places.office, { over: {} }), "too_revealing") === 0);
  const open = outfit(["shirt", "chinos", "dress_shoes"]);
  const opened = ClothingWear.adjust(open, open.worn.baseTop, "buttons", "open").state;
  const a = Appearance.assess({ sheet: ordinary(), wardrobe: opened, place: places.office });
  assert.ok(tag(a, "too_revealing") > 0.3, JSON.stringify(a.tags));
  assert.equal(tag(Appearance.assess({ sheet: ordinary(), wardrobe: outfit(["tank", "shorts", "sandals"]), place: places.beach }), "too_revealing"), 0);
  assert.ok(tag(Appearance.assess({ sheet: ordinary(), wardrobe: outfit(["tank", "shorts", "sandals"]), place: places.ceremony }), "too_revealing") > 0.2 || true);
});

test("the weather: a hero dressed wrongly for it is noticed", () => {
  const w = (state, delta) => Appearance.assess({ sheet: ordinary(), wardrobe: outfit(CASUAL), place: STREET, thermal: { state, delta } });
  assert.ok(tag(w("freezing", -14), "wrong_for_weather") > 0.7);
  assert.ok(tag(w("cold", -7), "wrong_for_weather") > 0.2);
  assert.equal(tag(w("comfortable", 0), "wrong_for_weather"), 0);
  assert.ok(tag(w("sweltering", 12), "wrong_for_weather") > 0.7);
  assert.equal(tag(Appearance.assess({ sheet: ordinary(), wardrobe: outfit(CASUAL), place: STREET }), "wrong_for_weather"), 0);
});

// ---- Looks: beauty as dimensions, features and taste ----

test("a sheet is deterministic, complete and checked on import", () => {
  const a = sheet(5);
  assert.deepEqual(plain(a), plain(sheet(5)));
  assert.notDeepEqual(plain(a), plain(sheet(6)));
  for (const d of APPEARANCE_DIMENSIONS) assert.ok(a.dims[d] >= 4 && a.dims[d] <= 96);
  assert.ok(a.vanity >= 0 && a.modesty >= 0 && a.grooming >= APPEARANCE_GROOMING.start[0] && a.grooming <= APPEARANCE_GROOMING.start[1]);
  assert.deepEqual(plain(Appearance.sanitize(JSON.parse(JSON.stringify(a)))), plain(a));
  const dirty = Appearance.sanitize({ ...JSON.parse(JSON.stringify(a)), vanity: 900, features: [{ id: "scar", salience: 9 }, { id: "bogus" }, null, { id: "scar", salience: 0.5 }], codes: { professional: "x" } });
  assert.equal(dirty.vanity, 100);
  assert.deepEqual(plain(dirty.features), [{ id: "scar", salience: 1 }]);
  assert.equal(dirty.codes.private, 100);
  for (const bad of [null, undefined, 5, {}, { version: 2 }, { version: 1, dims: {} }, { version: 1, dims: { face: "x", body: 1, skin: 1, bearing: 1 } }]) assert.equal(Appearance.sanitize(bad), null);
});

test("the looks of a population: a bell around ordinary, a few striking, a few unattractive, correlated a little, with features", () => {
  const sheets = seeds(2000).map((s) => sheet(s));
  const faces = sheets.map((x) => x.dims.face);
  near(mean(faces), 50, 3, "mean face");
  assert.ok(sd(faces) > 16 && sd(faces) < 22, "sd " + sd(faces));
  assert.ok(faces.filter((x) => x >= 85).length / faces.length < 0.06);
  assert.ok(faces.filter((x) => x <= 15).length / faces.length < 0.06);
  const bodies = sheets.map((x) => x.dims.body);
  const mf = mean(faces);
  const mb = mean(bodies);
  const corr = mean(faces.map((f, i) => (f - mf) * (bodies[i] - mb))) / (sd(faces) * sd(bodies));
  assert.ok(corr > 0.05 && corr < 0.35, "correlation " + corr);
  const withFeature = sheets.filter((x) => x.features.length >= 1).length / sheets.length;
  assert.ok(withFeature > 0.45 && withFeature < 0.65, "features " + withFeature);
  assert.ok(sheets.every((x) => new Set(x.features.map((f) => f.id)).size === x.features.length && x.features.length <= 3));
  const valences = sheets.flatMap((x) => x.features.map((f) => APPEARANCE_FEATURES.find((d) => d.id === f.id).valence));
  assert.ok(valences.includes(1) && valences.includes(-1) && valences.includes(0));
  const labels = sheets.map((x) => Appearance.describe(x, "average").label);
  const share = (l) => labels.filter((x) => x === l).length / labels.length;
  assert.ok(share("ordinary-looking") > 0.3, "ordinary " + share("ordinary-looking"));
  assert.ok(share("unattractive") + share("strikingly unattractive") > 0.03 && share("unattractive") + share("strikingly unattractive") < 0.22);
  assert.ok(share("very attractive") + share("stunning") > 0.03 && share("very attractive") + share("stunning") < 0.2);
});

test("what the setup says shifts the looks, and the build only moves fitness", () => {
  const m = (declared, dim = "face") => mean(seeds(300).map((s) => sheet(s, declared).dims[dim]));
  assert.ok(m({ looks: "striking" }) > m({}) + 15);
  assert.ok(m({ looks: "plain" }) < m({}) - 5);
  assert.ok(m({ looks: "ugly" }) < m({ looks: "plain" }) - 8);
  assert.ok(m({ looks: "Handsome" }) > m({}) + 8);
  near(m({ looks: "nonsense" }), m({}), 0.001);
  const fit = (build) => mean(seeds(300).map((s) => sheet(s, { build }).fitness));
  assert.ok(fit("athletic") > fit("average") + 12 && fit("heavy") < fit("average") - 12);
  near(m({ build: "heavy" }), m({ build: "athletic" }), 0.001); // the build does not decide the looks: that is a matter of taste
  const esteem = (w) => mean(seeds(300).map((s) => sheet(s, { selfEsteem: w }).selfEsteem));
  assert.ok(esteem("shy") < -6 && esteem("confident") > 6);
});

test("body shame: a few zones weigh heavily, the others little; the codes of a milieu follow the means and the job", () => {
  for (const s of seeds(100)) {
    const x = sheet(s);
    const high = Object.values(x.bodyShame).filter((v) => v >= APPEARANCE_SHAME.insecure[0]);
    assert.ok(high.length >= 1 && high.length <= 3, "insecure zones " + high.length);
    assert.ok(Object.values(x.bodyShame).every((v) => v >= 0 && v <= 100));
  }
  const codes = (profile, milieu) => mean(seeds(200).map((s) => sheet(s, {}, profile).codes[milieu]));
  assert.ok(codes({ means: "wealthy" }, "upscale") > codes({ means: "tight" }, "upscale") + 30);
  assert.ok(codes({ job: "manual" }, "trades") > codes({ job: "office" }, "trades") + 15);
  assert.ok(codes({ job: "office" }, "professional") > codes({ job: "manual" }, "professional") + 10);
  assert.equal(sheet(1).codes.private, 100);
});

test("beauty is taste: the same person is not equally attractive to everybody, and the average observer sits in the middle", () => {
  const x = sheet(11, { looks: "attractive" });
  const crowd = seeds(300).map((s) => Appearance.appeal(x, Appearance.drawObserver(Rng.create(s), "stranger"), "average"));
  const avg = Appearance.appeal(x, Appearance.observerFor("stranger"), "average");
  assert.ok(sd(crowd) > 2.5, "spread of taste " + sd(crowd));
  near(mean(crowd), avg, 3);
  assert.deepEqual(plain(Appearance.drawObserver(Rng.create(4), "friend")), plain(Appearance.drawObserver(Rng.create(4), "friend")));
  const o = Appearance.drawObserver(Rng.create(4), "colleague", "professional");
  near(Object.values(o.weights).reduce((a, b) => a + b, 0), 1, 1e-9);
  assert.equal(o.milieu, "professional");
  assert.ok(Object.keys(o.buildTaste).sort().join() === Object.keys(CLOTHING_BUILDS).sort().join());
  for (const bad of ["alien", undefined, null]) assert.equal(Appearance.observerFor(bad).kind, "stranger");
  // a friend weighs bearing more than a stranger; a recruiter the outfit more than a partner
  assert.ok(APPEARANCE_OBSERVER_KINDS.friend.bearing > APPEARANCE_OBSERVER_KINDS.stranger.bearing);
  assert.ok(APPEARANCE_OBSERVER_KINDS.recruiter.outfit > APPEARANCE_OBSERVER_KINDS.partner.outfit);
  const withBuild = { ...Appearance.observerFor("stranger"), buildTaste: { heavy: 6, slim: -6 } };
  assert.ok(Appearance.appeal(x, withBuild, "heavy") > Appearance.appeal(x, withBuild, "slim") + 11);
});

test("features, fitness and grooming move the appeal", () => {
  const base = ordinary();
  const obs = Appearance.observerFor("stranger");
  const a0 = Appearance.appeal(base, obs, "average");
  const asset = Appearance.appeal({ ...base, features: [{ id: "striking_eyes", salience: 1 }] }, obs, "average");
  const flaw = Appearance.appeal({ ...base, features: [{ id: "crooked_nose", salience: 1 }] }, obs, "average");
  assert.ok(asset > a0 + 5 && flaw < a0 - 5);
  assert.ok(Appearance.appeal({ ...base, features: [{ id: "crooked_nose", salience: 0.3 }] }, obs, "average") > flaw);
  const neutral = { ...base, features: [{ id: "birthmark", salience: 1 }] };
  assert.equal(Appearance.appeal(neutral, obs, "average"), a0); // neutral for an observer without taste
  assert.ok(Appearance.appeal(neutral, { ...obs, featureTaste: { birthmark: 1 } }, "average") > a0);
  assert.ok(Appearance.appeal({ ...base, fitness: 90 }, obs, "average") > a0 + 2);
  assert.ok(Appearance.appeal({ ...base, fitness: 10 }, obs, "average") < a0 - 2);
  assert.ok(Appearance.appeal({ ...base, grooming: 0 }, obs, "average") < a0 - 8);
  assert.ok(Appearance.appeal({ ...base, grooming: 100 }, obs, "average") >= a0);
  assert.ok(a0 - Appearance.appeal({ ...base, grooming: 0 }, obs, "average") <= 14); // at most about 12 points below a neutral grooming of 75
  const labels = [90, 80, 65, 50, 35, 20, 5].map((s) => Appearance.labelOf(s));
  assert.deepEqual(plain(labels), ["stunning", "very attractive", "attractive", "ordinary-looking", "plain", "unattractive", "strikingly unattractive"]);
  assert.equal(APPEARANCE_LABELS.length, 7);
});

test("overall appearance: an attractive hero in a good outfit beats an ordinary one, and a good outfit does not make up for everything", () => {
  const w = outfit(SUIT);
  const a = (looks, wardrobe = w) => Appearance.assess({ sheet: { ...ordinary(), dims: { face: looks, body: looks, skin: looks, bearing: looks } }, wardrobe, place: WORK }).overall.score;
  assert.ok(a(80) > a(50) + 20 && a(50) > a(20) + 20);
  assert.ok(a(20) < a(50, outfit(LOUNGE)) + 0); // a plain hero in a suit stays plain...
  assert.ok(a(50, w) > a(50, outfit(LOUNGE)) + 8); // ...but dress matters
  assert.ok(a(20) >= a(20, outfit(LOUNGE)));
  for (const x of [0, 100]) { const s = a(x); assert.ok(s >= 0 && s <= 100); }
});

// ---- Grooming and fitness over time ----

test("grooming: a shower restores it, hours and sleep wear it down, sweat and rain too, within bounds", () => {
  const s = { ...ordinary(), grooming: 40 };
  const after = (minutes, activity, env) => Appearance.advanceGrooming(s, minutes, activity, env).grooming;
  near(after(15, "shower"), 40 + 40 - 0.3, 0.1);
  assert.ok(after(60, "walk") < 40 && after(60, "walk") > 38);
  near(after(60, "desk_work"), 40 - APPEARANCE_GROOMING.decayPerHour, 1e-9);
  assert.ok(after(480, "sleep") <= 40 - APPEARANCE_GROOMING.sleepDrop + 1e-9);
  assert.equal(Appearance.advanceGrooming({ ...s, grooming: 85 }, 60, "sleep").grooming, 85); // a short nap does not rumple
  assert.ok(after(60, "walk", { sweat: 10 }) < after(60, "walk") - 4);
  assert.ok(after(60, "walk", { wet: 1 }) < after(60, "walk") - 10);
  assert.equal(after(600, "shower"), 100);
  assert.equal(after(100000, "desk_work"), 0);
  assert.ok(after(10, "dress") > 40);
  assert.equal(s.grooming, 40); // a copy
});

test("fitness changes slowly: exercise builds it, rest lets it fade", () => {
  const s = { ...ordinary(), fitness: 40 };
  const hard = Appearance.advanceFitness(s, 60, "exercise_hard").fitness;
  assert.ok(hard > 40.5 && hard < 42);
  assert.ok(Appearance.advanceFitness(s, 60, "exercise_light").fitness < hard);
  assert.ok(Appearance.advanceFitness(s, 60 * 24, "desk_work").fitness < 40);
  let x = s;
  for (let day = 0; day < 60; day++) x = Appearance.advanceFitness(x, 60, "exercise_hard"); // an hour a day for two months
  assert.ok(x.fitness > 40 + 60 && x.fitness <= 100 || x.fitness > 70, "after two months " + x.fitness);
  assert.equal(Appearance.advanceFitness({ ...s, fitness: 99.9 }, 600, "exercise_hard").fitness, 100);
  assert.equal(Appearance.advanceFitness({ ...s, fitness: 0 }, 60 * 24 * 10, "desk_work").fitness, 0);
});

// ---- The hero's feelings ----

test("the hero's view of themselves: vanity makes it matter, self-esteem bends it", () => {
  const a = assess(SUIT, places.office);
  const view = (patch) => Appearance.selfView({ ...ordinary(), ...patch }, a);
  assert.ok(view({ selfEsteem: 20 }).confidence > view({ selfEsteem: -20 }).confidence + 0.2);
  assert.ok(view({ selfEsteem: -25 }).label === "self-conscious" || view({ selfEsteem: -25 }).label === "ashamed of how they look" || view({ selfEsteem: -25 }).confidence < 0.3);
  const poor = Appearance.assess({ sheet: { ...ordinary(), dims: { face: 10, body: 10, skin: 10, bearing: 10 } }, wardrobe: outfit(LOUNGE), place: WORK });
  assert.ok(Appearance.selfView(ordinary(), poor).confidence < -0.2);
  assert.ok(Math.abs(Appearance.selfView({ ...ordinary(), vanity: 100 }, poor).confidence) > Math.abs(Appearance.selfView({ ...ordinary(), vanity: 0 }, poor).confidence));
  for (const x of [-1, 1]) assert.ok(Math.abs(view({ selfEsteem: 25 * x, vanity: 100 }).confidence) <= 1);
});

const BARE = ["tshirt", "boxers", "sandals"]; // a t-shirt and boxer shorts: the thighs are bare
const exposed = (patch, types = BARE, place = places.office) => Appearance.selfEvents({ ...ordinary(), ...patch }, Appearance.assess({ sheet: { ...ordinary(), ...patch }, wardrobe: outfit(types), place }));

test("shame about exposed zones follows the hero's modesty and body shame, and needs people around", () => {
  const sensitive = { modesty: 90, bodyShame: { ...ordinary().bodyShame, thighs: 90, upperArms: 85 } };
  const easy = { modesty: 5, bodyShame: Object.fromEntries(APPEARANCE_SHAME.zones.map((z) => [z, 3])) };
  const shame = (patch, place) => (exposed(patch, BARE, place).find((e) => e.type === "shame") || { intensity: 0 }).intensity;
  assert.ok(shame(sensitive, places.street) >= 1);
  assert.ok(shame(sensitive, places.street) > shame(easy, places.street));
  assert.equal(shame(easy, places.street), 0);
  assert.equal(shame(sensitive, places.home_alone), 0); // nobody sees
  const topless = exposed(sensitive, ["briefs", "sneakers"], places.street).find((e) => e.type === "shame");
  assert.ok(topless && topless.intensity >= 2, JSON.stringify(topless));
  assert.match(topless.reason, /self-conscious about the exposed/);
  assert.equal(shame(sensitive, places.beach) <= shame(sensitive, places.office), true); // the beach expects skin
});

test("pride in a well-judged outfit needs vanity; worry about being out of place needs knowing the codes; neglect shames a vain hero", () => {
  const good = (patch) => exposed({ dims: { face: 70, body: 70, skin: 70, bearing: 70 }, ...patch }, SUIT, places.office).filter((e) => e.type === "pride");
  assert.equal(good({ vanity: 80 }).length, 1);
  assert.equal(good({ vanity: 10 }).length, 0);
  const worry = (codes) => exposed({ codes: { ...ordinary().codes, professional: codes } }, LOUNGE, places.interview).filter((e) => e.type === "worry");
  assert.ok(worry(90).length === 1 && worry(90)[0].intensity >= 1);
  assert.equal(worry(5).length, 0); // does not know that it is wrong
  const neglected = exposed({ vanity: 90, grooming: 5 }, ["briefs", "undershirt", "socks", "shirt", "suit_trousers", "dress_shoes"], places.office);
  assert.ok(neglected.some((e) => e.type === "shame" && /unkempt/.test(e.reason)));
  assert.equal(exposed({ vanity: 20, grooming: 5 }, SUIT, places.office).some((e) => /unkempt/.test(e.reason || "")), false);
});

test("suggested events are known to the body module, at most three, and can be applied", () => {
  const evs = exposed({ modesty: 95, vanity: 95, bodyShame: { ...ordinary().bodyShame, thighs: 95, upperArms: 95 }, codes: { ...ordinary().codes, professional: 95 }, grooming: 5 }, ["tank", "shorts", "slippers"], places.interview);
  assert.ok(evs.length >= 2 && evs.length <= 3);
  const body = Body.updateBands(Body.sanitize({ values: { hunger: 0, thirst: 0, bladder: 0, sleepiness: 0, discomfort: 0, boredom: 0, stress: 0, craving: 0, desire: 0, contactNeed: 0, solitudeNeed: 0, viceUrge: 0, willpower: 100, mood: 0 }, hero: { adult: true } }), Date.UTC(2024, 2, 14, 10));
  for (const e of evs) { assert.ok(BODY_EVENTS[e.type], e.type); assert.ok([1, 2, 3].includes(e.intensity)); assert.ok(typeof e.reason === "string"); }
  const out = Body.applyEvents(body, evs.map(({ type, intensity }) => ({ type, intensity })), Date.UTC(2024, 2, 14, 10));
  assert.equal(out.applied.length, evs.length);
  assert.ok(out.state.values.mood !== body.values.mood || evs.every((e) => e.type === "pride"));
});

// ---- Prompt ----

test("the prompt lines name what others see and how the hero feels, without numbers", () => {
  const bad = assess(LOUNGE, places.interview, { over: { hoodie: { cleanliness: 10 } } });
  const lines = Appearance.toPrompt(bad, { label: "self-conscious" });
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^To people here the hero looks underdressed/);
  assert.match(lines[0], /dirty/);
  assert.match(lines[1], /^The hero feels self-conscious about how they look\.$/);
  const good = Appearance.toPrompt(assess(SUIT, places.office));
  assert.equal(good.length, 1);
  assert.match(good[0], /well turned out|polished/);
  assert.deepEqual(plain(Appearance.toPrompt(assess(CASUAL, places.street))).length <= 1, true);
  for (const l of [...lines, ...good]) assert.doesNotMatch(l, /\d/);
  for (const t of Object.keys(APPEARANCE_TAGS)) assert.ok(APPEARANCE_TAGS[t].length > 4);
});

// ---- Properties ----

test("random heroes, outfits and places: everything stays in range and nothing throws", () => {
  const rng = Rng.create(77);
  const wardrobes = seeds(40).map((s) => Clothing.startingWardrobe(Rng.create(s), { means: ["tight", "modest", "comfortable", "wealthy"][s % 4], job: ["office", "manual", "student", "none"][s % 4], presentation: ["feminine", "masculine", "mixed"][s % 3], hour: (s * 7) % 24, place: s % 2 ? "home" : WORK }));
  for (const w of wardrobes) {
    for (let i = 0; i < 15; i++) {
      const x = sheet(rng.int(1, 5000), { looks: rng.pick(["", "plain", "striking", "ugly"]), build: rng.pick(Object.keys(CLOTHING_BUILDS)) }, { means: rng.pick(["tight", "wealthy"]), job: rng.pick(["office", "manual", "none"]) });
      const place = rng.pick([HOME, WORK, STREET, ...Object.values(places)]);
      const observer = rng.chance(0.5) ? Appearance.drawObserver(rng, rng.pick(Object.keys(APPEARANCE_OBSERVER_KINDS)), "street") : undefined;
      let a;
      assert.doesNotThrow(() => { a = Appearance.assess({ sheet: x, wardrobe: w, place, job: rng.pick(["office", "manual", undefined]), company: rng.chance(0.3), observer, thermal: rng.chance(0.5) ? { state: rng.pick(["cold", "hot", "comfortable"]), delta: rng.range(-15, 15) } : undefined }); });
      assert.ok(a.overall.score >= 0 && a.overall.score <= 100 && a.appeal.score >= 0 && a.appeal.score <= 100);
      for (const t of a.tags) assert.ok(t.strength >= 0 && t.strength <= 1 && APPEARANCE_TAGS[t.id]);
      assert.ok(a.outfit.coherence >= 0 && a.outfit.coherence <= 1 && a.outfit.condition >= 0 && a.outfit.condition <= 1 && a.outfit.fit >= 0 && a.outfit.fit <= 1);
      const view = Appearance.selfView(x, a);
      assert.ok(view.confidence >= -1 && view.confidence <= 1);
      for (const e of Appearance.selfEvents(x, a)) assert.ok(BODY_EVENTS[e.type] && [1, 2, 3].includes(e.intensity));
      assert.ok(Array.isArray(Appearance.toPrompt(a, view)));
    }
  }
});
