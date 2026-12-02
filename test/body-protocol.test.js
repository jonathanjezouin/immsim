// M5: the protocol with the AI: prompt block, footer format, parsing of segments and events.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const { loadApp, plain } = require("./helpers/load");

const FILES = ["clock.js", "bible.js", "prompts.js", "rng.js", "body-data.js", "body.js", "body-protocol.js"];
const app = loadApp({ files: FILES });
const {
  Rng, Body, BodyProtocol, Clock, BODY_ACTIVITY_IDS, BODY_ACTIVITIES, BODY_EVENT_IDS, BODY_EVENT_MEANINGS, BODY_MAX_EVENTS, BODY_MAX_SEGMENTS,
  BODY_TRACKER_BY_ID, STATE_DELIMITER, buildNarrationPrompt, buildAnalysisPrompt, parseNarrationReply, normalizeFooter, emptyBible,
} = app;

const at = (h, m = 0) => Date.UTC(1995, 2, 14, h, m);
const parse = (raw, duration) => BodyProtocol.parseReport(raw, duration);
const seg = (activity, minutes, extra = {}) => ({ activity, minutes, ...extra });
const view = (report) => plain(report.segments.map((s) => [s.activity, s.minutes]));

// ---- Footer parsing ----

test("a complete footer gives its segments and events, cleaned", () => {
  const r = parse({
    durationMinutes: 18,
    update: ["hero"],
    segments: [seg("walk", 12), seg("eat_snack", 6, { portion: "small", with: ["chat_light"] })],
    events: [{ type: "shame", intensity: 2 }, { type: "temptation", intensity: 1, appetite: "food" }],
  });
  assert.equal(r.durationMinutes, 18);
  assert.deepEqual(view(r), [["walk", 12], ["eat_snack", 6]]);
  assert.equal(r.segments[1].portion, "small");
  assert.deepEqual(plain(r.segments[1].with), ["chat_light"]);
  assert.deepEqual(plain(r.events.map((e) => [e.type, e.intensity])), [["shame", 2], ["temptation", 1]]);
  assert.equal(r.fallback, false);
  assert.deepEqual(plain(r.warnings), []);
});

test("legacy footers (duration and sections only) still work: one idle segment, no event", () => {
  const r = parse({ durationMinutes: 12, update: ["hero", "plot"] });
  assert.deepEqual(view(r), [["idle", 12]]);
  assert.deepEqual(plain(r.events), []);
  assert.equal(r.durationMinutes, 12);
  assert.equal(parse({ durationMinutes: "7" }).durationMinutes, 7);
  assert.deepEqual(view(parse({ durationMinutes: 0 })), []); // nothing happened: no time, no segment
});

test("no usable duration and no segments: null; duration from the segments if they exist", () => {
  for (const bad of [null, undefined, {}, [], "text", 5, { update: ["hero"] }, { durationMinutes: "soon" }, { durationMinutes: -4 }, { segments: [] }]) {
    assert.equal(parse(bad), null, JSON.stringify(bad));
  }
  const r = parse({ segments: [seg("walk", 10), seg("idle", 5)] });
  assert.equal(r.durationMinutes, 15);
  assert.match(r.warnings.join(), /no duration/);
  assert.equal(parse({ segments: [seg("walk", 10)] }, 40).durationMinutes, 40); // an explicit duration overrides
});

test("segments that do not add up: a small gap adjusts the last segment, a big one falls back to idle", () => {
  const small = parse({ durationMinutes: 30, segments: [seg("walk", 12), seg("eat_snack", 15)] }); // 27 -> +3
  assert.deepEqual(view(small), [["walk", 12], ["eat_snack", 18]]);
  assert.match(small.warnings.join(), /adjusted/);
  const over = parse({ durationMinutes: 20, segments: [seg("walk", 12), seg("eat_snack", 10)] }); // 22 -> -2
  assert.deepEqual(view(over), [["walk", 12], ["eat_snack", 8]]);
  const big = parse({ durationMinutes: 480, segments: [seg("walk", 20)] });
  assert.deepEqual(view(big), [["idle", 480]]);
  assert.match(big.warnings.join(), /do not add up/);
  const tooSmallToAdjust = parse({ durationMinutes: 10, segments: [seg("walk", 9), seg("idle", 2)] }); // gap -1, last would be 1: kept
  assert.deepEqual(view(tooSmallToAdjust), [["walk", 9], ["idle", 1]]);
  const wouldBeZero = parse({ durationMinutes: 10, segments: [seg("walk", 10), seg("idle", 1)] }); // last would be 0 -> idle
  assert.deepEqual(view(wouldBeZero), [["idle", 10]]);
});

test("unknown activity ids use `like` or idle, unknown events are ignored, with warnings", () => {
  const r = parse({
    durationMinutes: 30,
    segments: [seg("other", 20, { like: "walk" }), seg("flying", 10)],
    events: [{ type: "teleportation", intensity: 2 }, { type: "laugh", intensity: 9 }, { type: "laugh", intensity: "nope" }],
  });
  assert.deepEqual(view(r), [["walk", 20], ["idle", 10]]);
  assert.deepEqual(plain(r.events.map((e) => [e.type, e.intensity])), [["laugh", 3]]);
  assert.equal(r.ignoredEvents.length, 2);
  assert.ok(r.warnings.length >= 4);
});

test("minutes as strings, empty arrays, extra fields, too many segments and events", () => {
  assert.deepEqual(view(parse({ durationMinutes: "20", segments: [seg("walk", "12"), seg("idle", "8")] })), [["walk", 12], ["idle", 8]]);
  const empty = parse({ durationMinutes: 10, segments: [], events: [] });
  assert.deepEqual(view(empty), [["idle", 10]]);
  assert.deepEqual(plain(empty.events), []);
  const extra = parse({ durationMinutes: 10, banana: 1, segments: [{ ...seg("walk", 10), colour: "red" }], events: [], x: { y: 1 } });
  assert.deepEqual(view(extra), [["walk", 10]]);
  assert.equal(Object.keys(extra.segments[0]).sort().join(), "activity,minutes,portion,with");
  const many = parse({ durationMinutes: 50, segments: Array.from({ length: 7 }, () => seg("idle", 10)), events: Array.from({ length: 6 }, () => ({ type: "laugh", intensity: 1 })) });
  assert.equal(many.segments.length <= BODY_MAX_SEGMENTS, true);
  assert.equal(many.events.length, BODY_MAX_EVENTS);
});

test("wrong types never throw: segments or events that are not arrays, nested junk", () => {
  for (const junk of ["walk", 5, {}, null, true, [[]], [[], [1, 2]], [{ activity: { a: 1 } }], [{ activity: 5, minutes: [] }]]) {
    assert.doesNotThrow(() => parse({ durationMinutes: 10, segments: junk, events: junk }), JSON.stringify(junk));
    const r = parse({ durationMinutes: 10, segments: junk, events: junk });
    assert.deepEqual(view(r), [["idle", 10]]);
  }
});

test("fuzz: the parser never throws and always returns a consistent report or null", () => {
  const rng = Rng.create(2718);
  const atoms = () => [null, undefined, true, false, 0, 1, 7, 12.5, -3, 1e9, "", "walk", "7", "high", "idle", [], {}, NaN, Infinity];
  const junk = (depth = 0) => {
    const a = atoms();
    const roll = rng.int(0, 5);
    if (depth > 2 || roll < 3) return rng.pick(a);
    if (roll === 3) return Array.from({ length: rng.int(0, 6) }, () => junk(depth + 1));
    const o = {};
    for (const key of ["activity", "minutes", "like", "with", "portion", "amount", "type", "intensity", "appetite", "durationMinutes", "segments", "events"]) if (rng.chance(0.5)) o[key] = junk(depth + 1);
    return o;
  };
  for (let i = 0; i < 1500; i++) {
    const raw = rng.chance(0.7)
      ? { durationMinutes: rng.chance(0.8) ? junk() : undefined, segments: rng.chance(0.8) ? junk() : undefined, events: rng.chance(0.8) ? junk() : undefined }
      : junk();
    let r;
    assert.doesNotThrow(() => { r = parse(raw); }, JSON.stringify(raw));
    if (r === null) continue;
    assert.ok(Number.isInteger(r.durationMinutes) && r.durationMinutes >= 0 && r.durationMinutes <= Clock.MAX_DURATION_MINUTES);
    assert.ok(r.segments.length <= BODY_MAX_SEGMENTS && r.events.length <= BODY_MAX_EVENTS);
    for (const s of r.segments) assert.ok(BODY_ACTIVITIES[s.activity] && Number.isInteger(s.minutes) && s.minutes >= 1);
    assert.equal(r.segments.reduce((a, s) => a + s.minutes, 0), r.durationMinutes, JSON.stringify(raw));
    // the report is directly usable by the body module
    const body = Body.sanitize({ values: Object.fromEntries(app.BODY_TRACKERS.map((t) => [t.id, 10])), hero: {} });
    assert.doesNotThrow(() => Body.integrate(body, r.segments, at(10), Rng.create(1)));
    assert.doesNotThrow(() => Body.applyEvents(body, r.events, at(10)));
  }
});

// ---- Resolution chain and safe default ----

test("resolveReport: the footer, else the analysis, else the safe default (never null)", () => {
  const good = { durationMinutes: 12, segments: [seg("walk", 12)] };
  const fromFooter = BodyProtocol.resolveReport(good, { durationMinutes: 99 });
  assert.equal(fromFooter.durationMinutes, 12);
  const fromAnalysis = BodyProtocol.resolveReport(null, { durationMinutes: 40, segments: [seg("sleep", 40)] });
  assert.deepEqual(view(fromAnalysis), [["sleep", 40]]);
  assert.equal(fromAnalysis.fallback, false);
  for (const bad of [[null, null], [{}, "x"], [{ durationMinutes: "?" }, { segments: [] }], [undefined, undefined]]) {
    const r = BodyProtocol.resolveReport(...bad);
    assert.equal(r.fallback, true);
    assert.deepEqual(view(r), [["idle", Clock.DEFAULT_DURATION_MINUTES]]);
    assert.deepEqual(plain(r.events), []);
    assert.ok(r.warnings.length >= 1);
  }
});

// ---- Prompt block ----

function stateWith(values, hero = {}) {
  const base = Object.fromEntries(app.BODY_TRACKERS.map((t) => [t.id, t.id === "willpower" ? 100 : 0]));
  const state = Body.sanitize({ values: { ...base, ...values }, hero: { adult: true, appetites: { craving: "normal", desire: "none" }, ...hero } });
  return Body.updateBands(state, at(10));
}

test("the block carries the felt state, the pressures, what changed, the rules and the vocabulary", () => {
  const state = stateWith({ hunger: 63.7, sleepiness: 57.3, craving: 71.9, willpower: 20.4 });
  const crossings = [{ id: "hunger", from: 1, to: 2 }, { id: "stress", from: 1, to: 0 }];
  const block = BodyProtocol.block(state, { crossings, interrupted: { reason: "bladder" } });
  assert.match(block, /^# Hero's body and mood/);
  assert.match(block, /Hero feels: .*a hunger that occupies the mind/);
  assert.match(block, /Pressures: .*the urge to eat is strong/);
  assert.match(block, /Since last turn: now hungry; no longer a bit tense\./);
  assert.match(block, /sleep was cut short: a full bladder/);
  assert.match(block, /Rules for the body/);
  assert.match(block, /never refuse it/);
  for (const id of BODY_ACTIVITY_IDS) assert.ok(block.includes(id + " ("), "activity " + id);
  for (const id of BODY_EVENT_IDS) assert.ok(block.includes(id + " = "), "event " + id);
  assert.match(block, /walk \(5-60 min\)/);
});

test("the block never contains the internal values of the state", () => {
  const state = stateWith({ hunger: 63.7, sleepiness: 57.3, craving: 71.9, willpower: 20.4, mood: -41.3, stress: 88.8 });
  const block = BodyProtocol.block(state, {});
  for (const forbidden of ["63.7", "63", "57.3", "71.9", "72", "20.4", "41.3", "88.8", "89"]) {
    assert.ok(!new RegExp("(^|[^0-9])" + forbidden.replace(".", "\\.") + "([^0-9]|$)").test(block), "found " + forbidden);
  }
  const state2 = stateWith({ hunger: 15 });
  assert.match(BodyProtocol.block(state2), /Hero feels: nothing in particular\./);
  assert.doesNotMatch(BodyProtocol.block(state2), /Pressures|Since last turn/);
});

test("every event has a meaning for the AI, and the crossings/interruptions texts ignore junk", () => {
  for (const id of BODY_EVENT_IDS) assert.ok(BODY_EVENT_MEANINGS[id] && BODY_EVENT_MEANINGS[id].length > 5, id);
  assert.equal(BodyProtocol.crossingsToPrompt([{ id: "bogus", from: 0, to: 1 }, null, { id: "hunger", from: 0, to: 99 }, { id: "hunger", from: 0, to: 0 }]), "");
  assert.equal(BodyProtocol.crossingsToPrompt(undefined), "");
  assert.equal(BodyProtocol.interruptionToPrompt({ reason: "banana" }), "");
  assert.equal(BodyProtocol.interruptionToPrompt(null), "");
  assert.match(BodyProtocol.interruptionToPrompt({ reason: "alarm" }), /alarm/);
});

// ---- Prompts ----

const bodyPart = () => ({ block: BodyProtocol.block(stateWith({ hunger: 45 })), jsonFields: BodyProtocol.jsonFields, formatLines: BodyProtocol.formatLines });
const ctx = { description: "A quiet town.", bible: emptyBible(), clockMs: at(18, 47), turns: [] };

test("without a body part, the narration and analysis prompts are exactly what they were", () => {
  const plainNarration = buildNarrationPrompt({ ...ctx, action: "I wait.", isInit: false });
  assert.doesNotMatch(plainNarration, /segments|events|Hero's body/);
  assert.match(plainNarration, /JSON: \{"durationMinutes": <whole number>, "update": \[<section ids>\]\}/);
  const turn = { action: "I wait.", narration: "Time passes.", isInit: false };
  assert.doesNotMatch(buildAnalysisPrompt({ ...ctx, turn }), /segments|events/);
});

test("with a body part, the narration prompt shows the state before the action and asks for segments and events", () => {
  const p = buildNarrationPrompt({ ...ctx, action: "I walk home.", isInit: false, body: bodyPart() });
  assert.match(p, /# Hero's body and mood[\s\S]*# Hero's action/);
  assert.match(p, /"update": \[<section ids>\], "segments": \[\{"activity": <id>, "minutes": <whole number>\}\], "events": \[/);
  assert.match(p, /- segments: what the hero actually did/);
  assert.match(p, /- events: the notable/);
  assert.match(p, /Tuesday 14 March 1995, 18:47/);
  assert.ok(p.indexOf("# Output format") < p.indexOf("- segments:"));
  assert.ok(p.indexOf("- durationMinutes") < p.indexOf("- segments:"));
});

test("the first-turn prompt and the analysis prompt carry the same additions", () => {
  const init = buildNarrationPrompt({ ...ctx, clockMs: null, action: "A quiet town.", isInit: true, body: bodyPart() });
  assert.match(init, /startDateTime[^\n]*"segments"/);
  assert.match(init, /- segments:/);
  const turn = { action: "I wait.", narration: "Time passes.", isInit: false };
  const analysis = buildAnalysisPrompt({ ...ctx, turn, body: bodyPart() });
  assert.match(analysis, /# Hero's body and mood[\s\S]*# Turn to analyse/);
  assert.match(analysis, /"segments"/);
  assert.match(analysis, /- events:/);
  const analysisInit = buildAnalysisPrompt({ ...ctx, turn: { ...turn, isInit: true }, body: bodyPart() });
  assert.match(analysisInit, /startDateTime[^\n]*"segments"/);
});

test("a reply in the format of the prompt is understood end to end", () => {
  const reply = "I walk home through the rain.\n" + STATE_DELIMITER + "\n" + JSON.stringify({
    durationMinutes: 25, update: ["hero"], segments: [seg("walk", 20), seg("eat_snack", 5, { portion: "small" })], events: [{ type: "pleasant_sensation", intensity: 1 }],
  });
  const parsed = parseNarrationReply(reply);
  assert.equal(parsed.narration, "I walk home through the rain.");
  const legacy = normalizeFooter(parsed.footer, false);
  assert.deepEqual(plain(legacy), { durationMinutes: 25, update: ["hero"] }); // the existing footer logic is untouched
  const r = BodyProtocol.resolveReport(parsed.footer);
  assert.deepEqual(view(r), [["walk", 20], ["eat_snack", 5]]);
  const out = Body.integrate(stateWith({ hunger: 30 }), r.segments, at(18), Rng.create(1), { variance: false });
  assert.equal(out.elapsedMinutes, 25);
  const events = Body.applyEvents(out.state, r.events, out.clockMs);
  assert.equal(events.applied.length, 1);
});

// ---- The local mock AI speaks the same protocol ----

test("dev/mock-ai.js emits footers the protocol accepts, for the first turn, a normal turn and the analysis", async () => {
  const sandbox = { setTimeout, clearTimeout, window: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "dev", "mock-ai.js"), "utf8"), sandbox);
  const ask = (instruction) => new Promise((resolve) => {
    let text = "";
    sandbox.window.ai({ instruction, onChunk: (d) => { text += d.textChunk; }, onFinish: () => resolve(text) });
  });
  const state = stateWith({});
  const body = { block: BodyProtocol.block(state), jsonFields: BodyProtocol.jsonFields, formatLines: BodyProtocol.formatLines };
  const initReply = parseNarrationReply(await ask(buildNarrationPrompt({ ...ctx, clockMs: null, action: "A quiet town.", isInit: true, body })));
  const r0 = BodyProtocol.resolveReport(initReply.footer);
  assert.equal(r0.fallback, false);
  assert.equal(r0.warnings.length, 0, r0.warnings.join());
  const turnReply = parseNarrationReply(await ask(buildNarrationPrompt({ ...ctx, action: "I eat a sandwich and laugh at a joke", isInit: false, body })));
  const r1 = BodyProtocol.resolveReport(turnReply.footer);
  assert.equal(r1.fallback, false);
  assert.equal(r1.warnings.length, 0, r1.warnings.join());
  assert.equal(r1.segments[0].activity, "eat_snack");
  assert.deepEqual(plain(r1.events.map((e) => e.type)), ["laugh"]);
  const turn = { action: "I wait.", narration: "Time passes.", isInit: false };
  const analysis = BodyProtocol.resolveReport(null, JSON.parse(await ask(buildAnalysisPrompt({ ...ctx, turn, body }))));
  assert.equal(analysis.fallback, false);
  assert.equal(analysis.durationMinutes, 12);
});
