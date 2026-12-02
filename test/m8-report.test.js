// The M8 analysis tool, on exports produced by the real game code with a scripted fake AI.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const os = require("node:os");
const { loadApp } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");
const { analyze, toMarkdown, GATES } = require("../dev/m8-report");

const script = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "dev", "m8-script.json"), "utf8"));
const seg = (activity, minutes, extra = {}) => ({ activity, minutes, ...extra });
const init = (extra = {}) => narrationReply("I wake up.", { startDateTime: "2024-03-12T07:10", durationMinutes: 3, update: [], adult: true, ...extra });

// Plays the first actions of the script with the given replies (one per action) and returns the export.
async function play(replies, { initExtra = {}, analysis = [] } = {}) {
  const ai = createFakeAI({ NARRATION: [init(initExtra), ...replies], ANALYSIS: analysis, BIBLE_UPDATE: () => "X" });
  const env = loadApp({ ai });
  env.Game.setSeed(3);
  await env.Game.begin(script.setup);
  for (let i = 0; i < replies.length; i++) await env.Game.submit(script.actions[i].action);
  return JSON.parse(env.Game.exportJson());
}
const reply = (text, footer) => narrationReply(text, { update: [], ...footer });

// ---- The script itself ----

test("the script has about 25 actions with ids, expectations and the required coverage", () => {
  assert.ok(script.actions.length >= 24 && script.actions.length <= 30);
  assert.match(script.setup, /29-year-old/);
  const catalogue = loadApp({ files: ["body-data.js"] });
  const covers = new Set();
  script.actions.forEach((a, i) => {
    assert.equal(a.id, i + 1);
    assert.ok(a.action.length > 5);
    assert.ok(a.activities.length >= 1 && a.activities.every((id) => catalogue.BODY_ACTIVITIES[id] || id === "other"), "activities of " + a.id);
    assert.ok(a.events.every((e) => catalogue.BODY_EVENTS[e]), "events of " + a.id);
    if (a.eventExpected) assert.ok(a.events.length >= 1);
    a.covers.forEach((c) => covers.add(c));
  });
  for (const needed of ["eating", "craving", "resisting", "boring class", "tense talk", "long walk", "shoes off", "sleep", "woken", "unclassifiable", "vague"]) {
    assert.ok(covers.has(needed), "covers " + needed);
  }
});

// ---- Scoring ----

test("a model that follows the protocol passes the gates", async () => {
  const replies = script.actions.slice(0, 10).map((a) => {
    const act = a.activities[0];
    const minutes = act === "sleep" ? 420 : 20;
    return reply("I do it. " + a.action, { durationMinutes: minutes, segments: [seg(act, minutes)], events: a.eventExpected ? [{ type: a.events[0], intensity: 2 }] : [] });
  });
  const data = await play(replies);
  const r = analyze(data, script);
  assert.equal(r.summary.playedTurns, 10);
  assert.deepEqual(r.summary.usableFooters, { n: 11, of: 11 });
  assert.deepEqual(r.summary.activityHits, { n: 10, of: 10 });
  assert.equal(r.summary.activityExact.n, 10);
  assert.deepEqual(r.summary.eventHits, { n: 1, of: 1 });
  assert.equal(r.summary.unknownActivities, 0);
  assert.equal(r.summary.segmentsAddUp.n, 10);
  assert.equal(r.summary.setup.adultSaid, true);
  assert.equal(r.summary.setup.startMatches, true);
  assert.equal(r.verdict.pass, true, JSON.stringify(r.verdict));
});

test("errors are counted: unknown ids, bad sums, missing footer, wrong activities, unexpected events, number leaks", async () => {
  const replies = [
    reply("I stretch.", { durationMinutes: 5, segments: [seg("idle", 5)] }), // ok
    reply("I brush my teeth.", { durationMinutes: 8, segments: [seg("flossing", 8)] }), // unknown id
    reply("I take a shower. My hunger is at 63 points.", { durationMinutes: 15, segments: [seg("shower", 10)] }), // does not add up (3 off: adjusted), number leak
    "I get dressed.\n### STATE\n{broken", // no usable footer: analysis
    reply("I eat.", { durationMinutes: 20, segments: [seg("sleep", 20)], events: [{ type: "teleportation", intensity: 2 }, { type: "laugh", intensity: 9 }] }), // wrong activity, unknown event, unexpected event
    reply("I drink.", { durationMinutes: 2, segments: [seg("other", 2), seg("other", 1, { like: "drink" })] }), // other without like
  ];
  const data = await play(replies, { analysis: [JSON.stringify({ durationMinutes: 6, update: [], segments: [seg("dress", 6)] })] });
  const r = analyze(data, script);
  const s = r.summary;
  assert.equal(s.playedTurns, 6);
  assert.deepEqual(s.usableFooters, { n: 6, of: 7 }); // the setup and five of the six turns; one needed the analysis call
  assert.equal(s.analysisFallbacks, 1);
  assert.equal(s.unknownActivities, 1);
  assert.equal(s.unknownEvents, 1);
  assert.equal(s.badIntensities, 1);
  assert.equal(s.otherUsed, 2);
  assert.equal(s.otherWithoutLike, 1);
  assert.equal(s.possibleNumberLeaks, 1);
  assert.equal(s.segmentsAddUp.n < s.segmentsAddUp.of, true);
  assert.equal(r.turns[3].score.activityHit, true); // shower
  assert.equal(r.turns[2].score.unknownActivities, 1); // flossing -> counted, read as idle (which the script accepts)
  assert.equal(r.turns[5].score.activityHit, false); // eat -> sleep (action 5 expects cook / eat_meal)
  assert.ok(r.turns[5].score.eventUnexpected.includes("laugh"));
  assert.equal(r.turns[3].score.numberLeak, true);
  assert.equal(r.verdict.pass, false);
  assert.ok(r.verdict.notes.some((n) => /unknown activity/.test(n)));
});

test("a model that never gives segments fails the gates but the tool still works", async () => {
  const replies = script.actions.slice(0, 5).map((a) => reply("Done.", { durationMinutes: 10 }));
  const r = analyze(await play(replies), script);
  assert.equal(r.summary.withSegments.n, 0);
  assert.equal(r.summary.activityHits.n, 0);
  assert.equal(r.verdict.pass, false);
  assert.ok(r.verdict.problems.some((p) => /activity hits/.test(p)));
});

test("the hero not declared an adult is flagged, and a mismatching start date too", async () => {
  const replies = [reply("I stretch.", { durationMinutes: 5, segments: [seg("idle", 5)] })];
  const r = analyze(await play(replies, { initExtra: { adult: false, startDateTime: "1999-01-01T07:00" } }), script);
  assert.equal(r.summary.setup.adultSaid, false);
  assert.equal(r.summary.setup.startMatches, false);
  assert.ok(r.verdict.notes.some((n) => /not declared an adult/.test(n)));
});

test("an export without enough data does not crash and says so", () => {
  const r = analyze({ format: "immsim", version: 2, turns: [] }, script);
  assert.equal(r.verdict.pass, false);
  assert.ok(r.verdict.notes.some((n) => /not enough data/.test(n)));
  const noScript = analyze({ format: "immsim", version: 2, turns: [{ action: "x", narration: "y", footer: null, footerSource: null }] }, null);
  assert.equal(noScript.summary.activityHits.of, 0);
  assert.ok(toMarkdown(noScript).includes("Verdict"));
});

test("the markdown report has the summary, one row per turn and the narrations", async () => {
  const replies = script.actions.slice(0, 3).map((a) => reply("I do it: " + a.action, { durationMinutes: 10, segments: [seg(a.activities[0], 10)] }));
  const md = toMarkdown(analyze(await play(replies), script));
  assert.match(md, /^# M8 validation report/);
  assert.match(md, /Footers usable as given by the narration call/);
  assert.match(md, /\| 1 \| I get out of bed and stretch\. \| narration \| idle:10 \|/);
  assert.match(md, /## Narrations to read/);
  assert.ok(md.split("\n").filter((l) => /^\| \d+ \|/.test(l)).length === 4); // setup + 3 turns
  assert.ok(GATES.usableFooters === 0.9 && GATES.activityHits === 0.6);
});

test("the command line tool reads an export and writes the report", async () => {
  const replies = script.actions.slice(0, 2).map((a) => reply("Fine.", { durationMinutes: 10, segments: [seg(a.activities[0], 10)] }));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m8-"));
  const input = path.join(dir, "export.json");
  fs.writeFileSync(input, JSON.stringify(await play(replies)));
  const out = path.join(dir, "report.md");
  execFileSync(process.execPath, [path.join(__dirname, "..", "dev", "m8-report.js"), input, "--out", out]);
  assert.match(fs.readFileSync(out, "utf8"), /Verdict/);
  assert.throws(() => execFileSync(process.execPath, [path.join(__dirname, "..", "dev", "m8-report.js")], { stdio: "pipe" }));
});
