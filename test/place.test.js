"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const { Place, PLACE_KINDS } = loadApp({ files: ["place.js"] });
const norm = (raw) => plain(Place.normalize(raw));

test("strings are read by kind, by alias, or as a name inside a text", () => {
  assert.deepEqual(norm("home"), { kind: "home", name: "home" });
  assert.deepEqual(norm("Office"), { kind: "work", name: "Office" });
  assert.deepEqual(norm("the kitchen of the flat"), { kind: "home", name: "the kitchen of the flat" });
  assert.deepEqual(norm("a crowded metro car"), { kind: "transit", name: "a crowded metro car" });
  assert.deepEqual(norm("  the harbour   bar "), { kind: "venue", name: "the harbour bar" });
  assert.deepEqual(norm("a lighthouse"), { kind: "other", name: "a lighthouse" });
  assert.equal(norm(""), null);
  assert.equal(norm("   "), null);
});

test("objects: a kind with or without a name, an alias as kind, an unknown kind", () => {
  assert.deepEqual(norm({ kind: "work", name: "open-plan office" }), { kind: "work", name: "open-plan office" });
  assert.deepEqual(norm({ kind: "bar" }), { kind: "venue", name: "bar" });
  assert.deepEqual(norm({ kind: "home" }), { kind: "home", name: "home" });
  assert.deepEqual(norm({ name: "the pharmacy" }), { kind: "shop", name: "the pharmacy" });
  assert.deepEqual(norm({ kind: "spaceship", name: "the bridge" }), { kind: "other", name: "the bridge" });
  assert.deepEqual(norm({ name: "somewhere odd" }), { kind: "other", name: "somewhere odd" });
  assert.equal(norm({}), null);
  assert.equal(norm({ kind: "", name: "" }), null);
});

test("anything else is ignored without throwing, and the name is capped", () => {
  for (const bad of [null, undefined, 5, true, [], ["home"], () => 1]) assert.equal(norm(bad), null, String(bad));
  const long = norm({ kind: "home", name: "x".repeat(500) });
  assert.equal(long.name.length, 60);
  for (const kind of PLACE_KINDS) assert.equal(norm({ kind, name: "somewhere" }).kind, kind);
});

test("the prompt line and block", () => {
  assert.equal(Place.toPrompt(null), "");
  assert.equal(Place.toPrompt({ kind: "home", name: "home" }), "Hero is at: home.");
  assert.equal(Place.toPrompt({ kind: "work", name: "the office" }), "Hero is at: work (the office).");
  assert.match(Place.block(null), /Not known yet/);
  assert.match(Place.block({ kind: "shop", name: "the bakery" }), /Hero is at: shop \(the bakery\)\./);
  assert.match(Place.jsonFields, /"place"/);
  assert.match(Place.formatLines[0], /home, work, street, transit, shop, venue, outdoors, other/);
});

test("same compares kind and name", () => {
  assert.equal(Place.same({ kind: "home", name: "a" }, { kind: "home", name: "a" }), true);
  assert.equal(Place.same({ kind: "home", name: "a" }, { kind: "home", name: "b" }), false);
  assert.equal(Place.same(null, { kind: "home", name: "a" }), false);
});
