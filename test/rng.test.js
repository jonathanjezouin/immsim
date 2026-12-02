"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const { Rng } = loadApp({ files: ["rng.js"] });
const draw = (rng, n) => Array.from({ length: n }, () => rng.next());

test("same seed gives the same sequence, different seeds differ", () => {
  assert.deepEqual(draw(Rng.create(42), 20), draw(Rng.create(42), 20));
  assert.notDeepEqual(draw(Rng.create(42), 20), draw(Rng.create(43), 20));
  assert.deepEqual(draw(Rng.create("abc"), 5), draw(Rng.create("abc"), 5));
  assert.notDeepEqual(draw(Rng.create("abc"), 5), draw(Rng.create("abd"), 5));
});

test("next stays in [0, 1) and is roughly uniform", () => {
  const values = draw(Rng.create(7), 20000);
  assert.ok(values.every((v) => v >= 0 && v < 1));
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  assert.ok(Math.abs(mean - 0.5) < 0.01, "mean " + mean);
  const lowHalf = values.filter((v) => v < 0.5).length / values.length;
  assert.ok(Math.abs(lowHalf - 0.5) < 0.02, "low half " + lowHalf);
});

test("range, int, chance and pick respect their bounds", () => {
  const rng = Rng.create(1);
  for (let i = 0; i < 2000; i++) {
    const r = rng.range(-3, 5);
    assert.ok(r >= -3 && r < 5);
    const n = rng.int(2, 4);
    assert.ok(Number.isInteger(n) && n >= 2 && n <= 4);
  }
  const seen = new Set(Array.from({ length: 500 }, () => rng.int(2, 4)));
  assert.deepEqual([...seen].sort(), [2, 3, 4]); // both ends are reachable
  assert.equal(Array.from({ length: 200 }, () => rng.chance(0)).some(Boolean), false);
  assert.equal(Array.from({ length: 200 }, () => rng.chance(1)).every(Boolean), true);
  assert.ok(["a", "b", "c"].includes(rng.pick(["a", "b", "c"])));
});

test("the state can be saved and resumed", () => {
  const rng = Rng.create(99);
  draw(rng, 10);
  const saved = plain(rng.getState());
  const expected = draw(rng, 10);
  const resumed = Rng.restore(saved);
  assert.deepEqual(draw(resumed, 10), expected);
});

test("restore rejects unusable states", () => {
  for (const bad of [null, undefined, {}, { s: "x" }, { s: 1.5 }, { s: -1 }, { s: 2 ** 32 }, 5]) {
    assert.equal(Rng.restore(bad), null, JSON.stringify(bad));
  }
  assert.notEqual(Rng.restore({ s: 0 }), null);
});

test("fork does not advance the parent and is deterministic per label", () => {
  const a = Rng.create(5);
  const b = Rng.create(5);
  a.fork("body");
  a.fork("npc");
  assert.deepEqual(draw(a, 5), draw(b, 5)); // parent untouched by forking
  const c = Rng.create(5);
  assert.deepEqual(draw(c.fork("body"), 5), draw(Rng.create(5).fork("body"), 5));
  assert.notDeepEqual(draw(Rng.create(5).fork("body"), 5), draw(Rng.create(5).fork("npc"), 5));
  assert.notDeepEqual(draw(Rng.create(5).fork("body"), 5), draw(Rng.create(6).fork("body"), 5));
});
