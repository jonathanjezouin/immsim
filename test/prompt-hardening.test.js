// After the first real run (docs/C11): "like" words, garment references by words, and the new rules of the body block.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Body, BodyProtocol, Clothing, ClothingProtocol, Rng } = app;

test("a free word for an activity is understood: endings and aliases", () => {
  const act = (item) => plain(Body.normalizeSegments([{ minutes: 10, ...item }])).segments[0].activity;
  assert.equal(act({ activity: "other", like: "walking" }), "walk");
  assert.equal(act({ activity: "other", like: "shopping" }), "shop");
  assert.equal(act({ activity: "other", like: "sell" }), "shop");
  assert.equal(act({ activity: "other", like: "Doing the laundry" }), "idle"); // not guessed
  assert.equal(act({ activity: "other", like: "laundry" }), "chores");
  assert.equal(act({ activity: "other", like: "jogging" }), "exercise_hard");
  assert.equal(act({ activity: "other", like: "reading" }), "study");
  assert.equal(act({ activity: "walking" }), "walk"); // a word given as the id itself
  assert.equal(act({ activity: "other", like: "xyzzy" }), "idle");
  assert.equal(act({ activity: "other" }), "idle");
  assert.equal(act({ activity: "sleep" }), "sleep");
});

test("a garment is found by its words in any order, without 'old' or 'my'", () => {
  const w = Clothing.startingWardrobe(Rng.create(3), { year: 2024, means: "modest", job: "office", physique: { age: 29, build: "average", presentation: "feminine" } });
  let checked = 0;
  for (const id of Object.keys(w.items)) {
    const it = w.items[id];
    const t = app.CLOTHING_TYPE_BY_ID[it.type];
    const label = `${it.colour} ${t.name}`.replace(/\s+/g, " ");
    const r = ClothingProtocol.resolveItem(w, { label: "old " + label.split(" ").reverse().join(" ") });
    if (r.id) { assert.equal(w.items[r.id].type === it.type || r.id === id, true); checked++; }
  }
  assert.ok(checked > 10);
  assert.equal(ClothingProtocol.resolveItem(w, { label: "zebra spacesuit" }).reason, "unknown_item");
});

test("the body block asks for restraint and keeps the app states out of the events", () => {
  const b = BodyProtocol.block(null, {});
  assert.match(b, /Never exaggerate/);
  assert.match(b, /at most two of them/);
  assert.match(b, /use ONLY these ids; hunger, thirst, tiredness, the bladder and aches are states computed by the app, never events/);
});
