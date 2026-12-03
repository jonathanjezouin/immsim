// The NPC module: people, relationship, presence, willingness.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Npc, Rng } = app;
const T0 = Date.UTC(2024, 2, 14, 20, 0);
const DAY = 86400000;
const ctx = (over = {}) => Object.assign({ clockMs: T0, rng: Rng.create(5), heroAppeal: 50, heroPresentation: "feminine" }, over);
const act = (raw) => Npc.parseActions(raw).actions;
function meet(spec, c) { return Npc.applyActions(Npc.create(), act([Object.assign({ action: "meet" }, spec)]), ctx(c)).state; }

test("parseActions: names are cleaned, roles aliased, unknown things ignored, capped", () => {
  const r = Npc.parseActions([
    { action: "meet", name: "  Sam [x] ", role: "Coworker", age: 34.4, presentation: "masculine" }, { action: "event", name: "Sam", event: "Kindness", size: "large" },
    { action: "event", name: "Sam", event: "explode" }, { action: "fly", name: "Sam" }, { action: "meet" }, 5, { action: "leave", name: "Sam" }, { action: "arrive", name: "Sam" }, { action: "arrive", name: "Sam" },
  ]);
  assert.equal(r.actions[0].name, "Sam x");
  assert.equal(r.actions[0].role, "colleague");
  assert.equal(r.actions[0].age, 34);
  assert.equal(r.actions[1].size, "large");
  assert.equal(r.actions.length, 4);
  assert.ok(r.ignored.length >= 4);
});

test("a new person is drawn from the seed: the same name and seed give the same person; the role sets the age range", () => {
  const a = plain(meet({ name: "Sam", role: "colleague" }).list[0]);
  const b = plain(meet({ name: "Sam", role: "colleague" }).list[0]);
  assert.deepEqual(a, b);
  assert.ok(a.age >= 22 && a.age <= 62);
  assert.equal(a.present, true);
  for (let i = 0; i < 20; i++) assert.ok(meet({ name: "Kid" + i, role: "child" }, { rng: Rng.create(i) }).list[0].age <= 12);
  assert.equal(meet({ name: "Lee", role: "friend", age: 41 }).list[0].age, 41, "a declared age is kept");
  const partner = meet({ name: "Pat", role: "partner" }).list[0];
  assert.equal(partner.romantic, true);
  assert.ok(partner.bond >= 60);
});

test("presence: arrive, leave, an unknown person is refused, meeting a known person only brings them back", () => {
  let s = meet({ name: "Sam", role: "friend" });
  s = Npc.applyActions(s, act([{ action: "leave", name: "Sam" }]), ctx()).state;
  assert.equal(s.list[0].present, false);
  const r = Npc.applyActions(s, act([{ action: "arrive", name: "sam" }, { action: "arrive", name: "Zed" }, { action: "meet", name: "Sam", role: "colleague" }]), ctx());
  assert.deepEqual(plain(r.results.map((x) => x.ok)), [true, false, true]);
  assert.equal(r.state.list.length, 1);
  assert.equal(r.state.list[0].role, "friend", "meeting again does not rewrite the person");
  assert.equal(r.results[1].reason, "unknown_person");
});

test("events move the relationship by size; good things warm, bad things chill; closeness is capped", () => {
  const s0 = meet({ name: "Sam", role: "acquaintance" });
  const kind = Npc.applyActions(s0, act([{ action: "event", name: "Sam", event: "help", size: "large" }]), ctx()).state.list[0];
  assert.ok(kind.bond > s0.list[0].bond && kind.warmth > s0.list[0].warmth);
  const small = Npc.applyActions(s0, act([{ action: "event", name: "Sam", event: "help", size: "small" }]), ctx()).state.list[0];
  assert.ok(small.warmth < kind.warmth);
  const bad = Npc.applyActions(s0, act([{ action: "event", name: "Sam", event: "betrayal" }]), ctx()).state.list[0];
  assert.ok(bad.warmth < -20);
  let s = s0;
  for (let i = 0; i < 60; i++) s = Npc.applyActions(s, act([{ action: "event", name: "Sam", event: "intimacy_shared", size: "large" }]), ctx()).state;
  assert.equal(s.list[0].bond, 100);
  assert.equal(s.list[0].warmth, 100);
});

test("time away: closeness fades to the floor of the role, attitude and mood go back to neutral", () => {
  let s = meet({ name: "Sam", role: "friend" });
  s = Npc.applyActions(s, act([{ action: "event", name: "Sam", event: "argument", size: "large" }, { action: "leave", name: "Sam" }]), ctx()).state;
  s.list[0].bond = 60;
  const later = Npc.advance(s, T0, T0 + 120 * DAY);
  assert.ok(later.list[0].bond < 60 && later.list[0].bond >= 15);
  assert.ok(Math.abs(later.list[0].warmth) < Math.abs(s.list[0].warmth));
  assert.ok(Math.abs(later.list[0].mood) < 1);
  assert.equal(Npc.advance(s, T0, T0 + 1000), s, "no day passed: same state");
});

test("willingness: minors, relatives, uninterested people and cold ones are never willing, whatever the bond", () => {
  const strong = { bond: 100, warmth: 100, mood: 0, taste: 1, romantic: true, desire: "marked", orientation: "bi", presentation: "feminine", age: 30, role: "partner" };
  const c = { heroAppeal: 90, heroPresentation: "feminine" };
  assert.equal(Npc.disposition(strong, c).level, "eager");
  assert.equal(Npc.disposition(Object.assign({}, strong, { age: 17 }), c).reason, "minor");
  assert.equal(Npc.disposition(Object.assign({}, strong, { role: "teen", age: 25 }), c).level, "unwilling");
  assert.equal(Npc.disposition(Object.assign({}, strong, { role: "child" }), c).level, "unwilling");
  assert.equal(Npc.disposition(Object.assign({}, strong, { role: "family" }), c).reason, "family");
  assert.equal(Npc.disposition(Object.assign({}, strong, { desire: "none" }), c).level, "unwilling");
  assert.equal(Npc.disposition(Object.assign({}, strong, { orientation: "ace" }), c).level, "unwilling");
  assert.equal(Npc.disposition(Object.assign({}, strong, { orientation: "straight", presentation: "feminine" }), c).level, "unwilling", "straight, same presentation");
  assert.equal(Npc.disposition(Object.assign({}, strong, { orientation: "gay", presentation: "feminine" }), c).level, "eager");
  assert.equal(Npc.disposition(Object.assign({}, strong, { warmth: -30 }), c).reason, "cold");
});

test("willingness grows with the bond: a stranger is hesitant at best, a close friend or partner is receptive", () => {
  const base = { bond: 0, warmth: 0, mood: 0, taste: 0.5, romantic: false, desire: "normal", orientation: "bi", presentation: "feminine", age: 30, role: "acquaintance" };
  const c = { heroAppeal: 60, heroPresentation: "masculine" };
  const rank = ["unwilling", "hesitant", "receptive", "eager"];
  const lv = (o) => rank.indexOf(Npc.disposition(Object.assign({}, base, o), c).level);
  assert.ok(lv({}) <= 1);
  assert.ok(lv({ bond: 60, warmth: 40 }) >= 2);
  assert.ok(lv({ bond: 30 }) >= lv({ bond: 0 }));
  assert.ok(lv({ romantic: true, bond: 60, warmth: 40 }) >= 2);
});

test("consent: unknown, minor, unwilling and ok; the age comes from the app, not from a claim", () => {
  const c = { heroAppeal: 60, heroPresentation: "feminine" };
  assert.equal(Npc.consent(Npc.create(), "Sam", c).reason, "partner_unknown");
  let s = meet({ name: "Kid", role: "teen" });
  assert.equal(Npc.consent(s, "Kid", c).reason, "partner_minor");
  s = meet({ name: "Pat", role: "partner", orientation: "bi", presentation: "masculine" });
  s.list[0].desire = "normal";
  assert.equal(Npc.consent(s, "Pat", c).ok, true);
  s.list[0].warmth = -40;
  assert.equal(Npc.consent(s, "Pat", c).reason, "partner_unwilling");
  s = meet({ name: "Stan", role: "stranger", age: 17, orientation: "bi", presentation: "masculine" });
  assert.equal(Npc.consent(s, "Stan", c).reason, "partner_minor", "a declared age under 18 is final");
});

test("decline ends nothing by itself but is reported as a withdrawal and a note", () => {
  const s = meet({ name: "Sam", role: "friend" });
  const r = Npc.applyActions(s, act([{ action: "event", name: "Sam", event: "decline" }]), ctx());
  assert.deepEqual([...r.withdrew], ["Sam"]);
  assert.match(r.notes[0], /declined/);
});

test("the prompt block lists who is here and who is not, with phrases and no numbers, and the rules", () => {
  let s = meet({ name: "Sam", role: "colleague", age: 34 });
  s = Npc.applyActions(s, act([{ action: "meet", name: "Maria", role: "family", age: 40 }, { action: "leave", name: "Maria" }]), ctx()).state;
  const text = Npc.block({ state: s });
  assert.match(text, /Present: Sam \(34 years old; a colleague of the hero/);
  assert.match(text, /Known, not here: Maria \(relative of the hero\)/);
  assert.match(text, /Never sexualise a child or a teenager/);
  assert.doesNotMatch(text.split("\n").slice(0, 3).join(" "), /bond|warmth|\b\d{3}\b/);
  assert.equal(Npc.block({ state: null }), "");
});

test("sanitize keeps a valid state and rejects broken ones; the registry is capped", () => {
  const s = meet({ name: "Sam", role: "friend" });
  assert.deepEqual(plain(Npc.sanitize(JSON.parse(JSON.stringify(s)))), plain(s));
  const bad = JSON.parse(JSON.stringify(s)); bad.list[0].role = "emperor";
  assert.equal(Npc.sanitize(bad), null);
  const dup = JSON.parse(JSON.stringify(s)); dup.list.push(dup.list[0]);
  assert.equal(Npc.sanitize(dup), null);
  const young = JSON.parse(JSON.stringify(s)); young.list[0].age = "old";
  assert.equal(Npc.sanitize(young), null);
  assert.equal(Npc.sanitize(null), null);
  let big = Npc.create();
  for (let i = 0; i < 15; i++) big = Npc.applyActions(big, act([{ action: "meet", name: "P" + i, role: "friend" }]), ctx({ rng: Rng.create(i) })).state;
  assert.ok(big.list.length <= 12);
});
