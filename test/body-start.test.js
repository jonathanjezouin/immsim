"use strict";
// S1: calm start. Needs begin below their first displayed band unless the setup says otherwise; a start before the hero's own
// wake-up hour is the moment of waking, not 23 hours awake.
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/load");

const app = loadApp({ files: ["clock.js", "rng.js", "body-data.js", "body.js", "body-protocol.js"] });
const { Rng, Body, BodyProtocol, BODY_START_STATES, BODY_TRACKER_IDS } = app;
const at = (h, m = 0) => Date.UTC(1995, 2, 14, h, m);
const NEEDS = ["hunger", "thirst", "bladder", "discomfort", "boredom", "stress", "willpower"];
const felt = (b, id) => b.values[id];

test("calm start: no need reaches its first displayed band, over 2000 seeds and morning hours", () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const hour = [6, 7, 8, 9, 10][seed % 5];
    const b = Body.init(Rng.create(seed), { clockMs: at(hour) });
    for (const id of ["hunger", "thirst", "bladder", "discomfort", "boredom", "stress"]) assert.ok(felt(b, id) < 20, `${id} ${felt(b, id)} (seed ${seed}, ${hour}h)`);
    assert.ok(felt(b, "willpower") >= 80, "willpower stays high");
    assert.ok(Math.abs(felt(b, "mood")) <= 10, "mood is neutral");
  }
});

test("calm start: an 08:00 start of a late riser (+2 h chronotype) is not tired", () => {
  let tested = 0;
  for (let seed = 1; seed <= 3000 && tested < 100; seed++) {
    const b = Body.init(Rng.create(seed), { clockMs: at(8) });
    if (b.hero.chronotypeShiftHours < 1.5) continue;
    tested++;
    assert.ok(b.values.sleepiness < 20, `sleepiness ${b.values.sleepiness} for shift ${b.hero.chronotypeShiftHours}`);
  }
  assert.ok(tested > 0);
});

test("a late-evening start is still tired (the hour matters)", () => {
  const b = Body.init(Rng.create(5), { clockMs: at(22, 30) });
  assert.ok(b.values.sleepiness > 40);
});

test("start states: tired, rushed, hungry and hungover show their trackers", () => {
  const b = (s) => Body.init(Rng.create(7), { clockMs: at(8), startState: s });
  assert.ok(b("tired").values.sleepiness >= 45);
  assert.ok(b("rushed").values.stress >= 35);
  assert.ok(b("hungry").values.hunger >= 45);
  const h = b("hungover");
  assert.ok(h.values.thirst >= 48 && h.values.discomfort >= 24);
});

test("an unknown start state is calm; every declared state has a profile", () => {
  const a = Body.init(Rng.create(3), { clockMs: at(8), startState: "volcano" });
  const c = Body.init(Rng.create(3), { clockMs: at(8) });
  assert.deepEqual(a.values, c.values);
  for (const s of BODY_START_STATES) assert.ok(Body.init(Rng.create(1), { clockMs: at(8), startState: s }));
});

test("a state other than calm keeps every other need calm", () => {
  for (const st of ["tired", "rushed"]) {
    const b = Body.init(Rng.create(7), { clockMs: at(7, 10), startState: st });
    for (const id of ["hunger", "thirst", "bladder"]) assert.ok(b.values[id] < 20, `${st} ${id} ${b.values[id]}`);
  }
});

test("parseStartState reads the first footer tolerantly; a state other than calm needs the setup description to say so", () => {
  const brief = "I am Claire, a 29-year-old accountant. It is a Tuesday morning, around 7:10, and I have just woken up.";
  assert.equal(BodyProtocol.parseStartState({ startState: "tired" }, brief), "calm"); // the case of the real run
  assert.equal(BodyProtocol.parseStartState({ startState: "tired" }, "I barely slept last night and my alarm just rang."), "tired");
  assert.equal(BodyProtocol.parseStartState({ startState: "tired" }, "Je n'ai pas dormi de la nuit."), "tired");
  assert.equal(BodyProtocol.parseStartState({ startState: "hungover" }, "A Sunday after a heavy night out."), "hungover");
  assert.equal(BodyProtocol.parseStartState({ startState: "hungry" }, "I skipped breakfast."), "hungry");
  assert.equal(BodyProtocol.parseStartState({ startState: "rushed" }, "I am running late for a meeting."), "rushed");
  assert.equal(BodyProtocol.parseStartState({ startState: "rushed" }, "A calm morning."), "calm");
  assert.equal(BodyProtocol.parseStartState({ startState: " Tired " }, "I am exhausted."), "tired");
  assert.equal(BodyProtocol.parseStartState({ startState: "angry" }, "I am angry"), "calm");
  assert.equal(BodyProtocol.parseStartState({ startState: 5 }), "calm");
  assert.equal(BodyProtocol.parseStartState(null), "calm");
  assert.ok(BodyProtocol.initJsonFields.includes("startState"));
});

test("the start is deterministic by seed", () => {
  const a = Body.init(Rng.create(9), { clockMs: at(7, 30), startState: "calm" });
  const b = Body.init(Rng.create(9), { clockMs: at(7, 30), startState: "calm" });
  assert.deepEqual(a.values, b.values);
  assert.ok(BODY_TRACKER_IDS.length > 0 && NEEDS.length > 0);
});
