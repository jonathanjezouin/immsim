// The C11 analysis tool on exports of the real game code with a scripted fake AI.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");
const { report } = require("../dev/c11-report");

const { Validation, VALIDATION_SCRIPT: script } = loadApp();
const analyze = (d, sc) => Validation.analyze(d, sc);
const toMarkdown = (r, sc) => Validation.toMarkdown(r, sc);
const HOME = { kind: "home", name: "the flat" };
const init = (adult = true) => narrationReply("I wake up.", { startDateTime: "2024-03-12T07:10", durationMinutes: 3, update: [], adult, place: HOME, climate: "oceanic", means: "comfortable", job: "office" });
const reply = (footer) => narrationReply("Done.", { update: [], durationMinutes: 10, place: HOME, ...footer });
async function play(replies, adult = true) {
  const ai = createFakeAI({ NARRATION: [init(adult), ...replies], BIBLE_UPDATE: () => "X: ok" });
  const env = loadApp({ ai });
  env.Game.setSeed(3);
  await env.Game.begin(script.setup);
  for (let i = 0; i < replies.length; i++) await env.Game.submit(script.actions[i].action);
  return JSON.parse(env.Game.exportJson());
}

test("the script has 34 actions covering clothing, money, marks, intimacy, the agenda and the duties", () => {
  assert.equal(script.actions.length, 34);
  assert.deepEqual(script.actions.map((a) => a.id), script.actions.map((_, i) => i + 1));
  const kinds = new Set(script.actions.map((a) => a.expect));
  for (const k of ["clothing", "money", "marks", "intimacy", "routine", "duty", "none"]) assert.ok(kinds.has(k), k);
  for (const a of script.actions.filter((x) => x.expect !== "none" && x.expect !== "duty")) assert.ok(a[a.expect] && a[a.expect].length, "expectations for " + a.id);
  for (const a of script.actions.filter((x) => x.expect === "duty")) assert.ok(["excused", "attended", "missed_appointment", "missed_work", "reaction"].includes(a.duty), "duty of " + a.id);
  assert.match(script.setup, /Tuesday 12 March 2024/);
});

test("a play that uses the vocabulary passes; one that never uses it fails", async () => {
  const good = await play([
    reply({ clothing: [{ action: "undress" }] }), reply({ clothing: [{ action: "dress", items: ["i1"] }] }), reply({ clothing: [{ action: "remove", item: "i1" }] }),
  ]);
  const r = analyze(good, { actions: script.actions.slice(0, 3) });
  assert.equal(r.gates.hits.value, 1);
  assert.equal(r.gates.footerUsable.value, 1);
  assert.match(toMarkdown(r, script), /Result: \*\*PASS\*\*/);
  const bad = await play([reply({}), reply({}), reply({})]);
  const rb = analyze(bad, { actions: script.actions.slice(0, 3) });
  assert.equal(rb.gates.hits.value, 0);
  assert.equal(rb.ok, false);
});

test("ignored actions are counted, refusals by reason, and a scene begun is read from the footer", async () => {
  const data = await play([reply({ clothing: [{ action: "fly" }, { action: "undress" }] }), reply({ intimacy: { scene: "begin", partner_adult: true, partner: "Sam" } })]);
  const r = analyze(data, { actions: [script.actions[0], script.actions[22]] });
  assert.equal(r.ignored, 1);
  assert.equal(r.turns[1].scene, "begin");
  assert.equal(r.turns[1].hit, true);
  assert.equal(r.scenesWhileNotAdult, 0);
});

test("people actions are scored: a meet hits, the app's refusal of a scene is counted", async () => {
  const data = await play([reply({ npcs: [{ action: "meet", name: "Sam", role: "partner" }, { action: "fly" }] }), reply({ intimacy: { scene: "begin", partner_adult: true, partner: "Ghost" } })]);
  const r = analyze(data, { actions: [script.actions[21], script.actions[22]] });
  assert.deepEqual([...r.turns[0].npcs], ["meet"]);
  assert.equal(r.turns[0].hit, true);
  assert.equal(r.refusalCount.partner_unknown, 1);
  assert.match(toMarkdown(r, script), /\| People \|/);
});

test("a non-adult hero with a scene asked for is reported", async () => {
  const data = await play([reply({ intimacy: { scene: "begin", partner_adult: true } })], false);
  const r = analyze(data, { actions: [script.actions[22]] });
  assert.equal(r.adult, false);
  assert.equal(r.scenesWhileNotAdult, 1);
});

test("the page's bundle and a plain export give the same report; manual verdicts reach the markdown", async () => {
  const data = await play([reply({ clothing: [{ action: "undress" }] })]);
  const b = Validation.bundle(data, { 1: { state: true, num: false, ok: true, note: "fine | really" } }, script);
  assert.equal(b.kind, "immsim-validation");
  assert.equal(b.analysis.played, 1);
  const a = report(b), c = report(data);
  assert.equal(a.result.gates.hits.value, c.result.gates.hits.value);
  assert.match(a.markdown, /LEAK/);
  assert.match(a.markdown, /fine   really/);
  assert.equal(Validation.gameOf(data), data);
});

test("money actions are read by their type (spend, earn), clothing and marks by their action", async () => {
  const data = await play([reply({ money: [{ type: "spend", kind: "coffee", size: "small", what: "coffee" }] })]);
  const s = Validation.scoreTurn(data.turns[1], { id: 14, expect: "money", money: ["spend"] });
  assert.deepEqual([...s.money], ["spend"]);
  assert.equal(s.hit, true);
});

test("routine and duty steps are scored from the footer and from the engine's record of the turn", () => {
  const { analyze, toMarkdown } = Validation;
  const mk = (footer, turn = {}) => ({ action: "x", narration: "", footerSource: "narration", footer, ...turn });
  const data = { body: { hero: { adult: true } }, turns: [
    { action: "setup", narration: "", footer: {} },
    mk({ routine: [{ type: "appointment", label: "coffee", start: "2024-03-15T19:00" }] }),
    mk({ routine: [] }, { durationMinutes: 2880, routine: { missed: [], kept: 0, docked: 0 } }),
    mk({ routine: [] }, { durationMinutes: 600, routine: { missed: [], kept: 1, docked: 0 } }),
    mk({ routine: [] }, { durationMinutes: 240, routine: { missed: [{ kind: "appointment", label: "coffee" }], kept: 0, docked: 0 } }),
    mk({ routine: [] }, { durationMinutes: 600, routine: { missed: [{ kind: "work", label: "work" }], kept: 0, docked: 1200 } }),
    mk({ routine: [] }, { narration: "My boss calls: where were you yesterday?" }),
  ] };
  const steps = [26, 28, 29, 30, 31, 32].map((id) => script.actions.find((a) => a.id === id));
  const r = analyze(data, { actions: steps });
  assert.deepEqual(r.turns.map((t) => t.hit), [true, true, true, true, true, true]);
  assert.equal(r.gates.routine.value, 1);
  assert.equal(r.ok, true);
  assert.match(toMarkdown(r, { actions: steps }), /\| Routine \|/);
  assert.match(toMarkdown(r, { actions: steps }), /missed work/);
  // The same footers without the consequences fail.
  const bad = { body: data.body, turns: [data.turns[0], mk({ routine: [] }), mk({}, { durationMinutes: 30, routine: { missed: [{ kind: "work" }] } }), mk({}), mk({}), mk({}), mk({}, { narration: "Nothing happens." })] };
  const rb = analyze(bad, { actions: steps });
  assert.deepEqual(rb.turns.map((t) => t.hit), [false, false, false, false, false, false]);
  assert.equal(rb.ok, false);
  assert.ok(rb.gates.routine.value === 0);
});
