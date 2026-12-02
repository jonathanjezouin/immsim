"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp({ files: ["clock.js", "bible.js", "prompts.js"] });
const {
  Clock, BIBLE_SECTION_IDS, emptyBible, MAX_HISTORY_TURNS, STATE_DELIMITER, buildNarrationPrompt, buildAnalysisPrompt,
  buildBibleUpdatePrompt, buildContinuePrompt, visibleNarration, parseNarrationReply, extractJson, normalizeFooter,
  cleanBibleText,
} = app;

const CLOCK = Date.UTC(1995, 2, 14, 8, 42);
const baseCtx = () => ({ description: "A quiet town.", bible: emptyBible(), clockMs: CLOCK, turns: [] });

// ---- Reply parsing ----

test("visibleNarration hides the STATE line, even a partial one while streaming", () => {
  assert.equal(visibleNarration("I walk.\n### STATE\n{\"durationMinutes\": 3}"), "I walk.");
  assert.equal(visibleNarration("I walk.\n###"), "I walk.");
  assert.equal(visibleNarration("I walk.\n### ST"), "I walk.");
  assert.equal(visibleNarration("I walk.\n## STATE"), "I walk.");
  assert.equal(visibleNarration("  I walk.  "), "I walk.");
  assert.equal(visibleNarration("I walk to the #1 shop."), "I walk to the #1 shop.");
});

test("parseNarrationReply splits narration and footer", () => {
  const r = parseNarrationReply('I walk.\n### STATE\n{"durationMinutes": 3, "update": ["hero"]}');
  assert.equal(r.narration, "I walk.");
  assert.deepEqual(plain(r.footer), { durationMinutes: 3, update: ["hero"] });
});

test("parseNarrationReply without delimiter or with a broken footer", () => {
  assert.deepEqual(plain(parseNarrationReply("  Just text.  ")), { narration: "Just text.", footer: null });
  const broken = parseNarrationReply("I walk.\n### STATE\n{durationMinutes: 3");
  assert.equal(broken.narration, "I walk.");
  assert.equal(broken.footer, null);
  assert.equal(parseNarrationReply("I walk.\n### STATE\n").footer, null);
});

test("extractJson finds an object in noisy text and rejects anything else", () => {
  assert.deepEqual(plain(extractJson('Sure! {"a": 1} hope that helps')), { a: 1 });
  assert.deepEqual(plain(extractJson('```json\n{"a": {"b": 2}}\n```')), { a: { b: 2 } });
  for (const bad of ["no json", "{broken", "} {", "[1, 2]"]) assert.equal(extractJson(bad), null, bad);
});

test("normalizeFooter on a normal turn", () => {
  const f = plain(normalizeFooter({ durationMinutes: "12", update: ["hero", "plot", "hero", "bogus"] }, false));
  assert.deepEqual(f, { durationMinutes: 12, update: ["hero", "plot"] });
  assert.deepEqual(plain(normalizeFooter({ durationMinutes: 5 }, false)), { durationMinutes: 5, update: [] });
  assert.deepEqual(plain(normalizeFooter({ durationMinutes: 5, update: "hero" }, false)), { durationMinutes: 5, update: [] });
});

test("normalizeFooter rejects an unusable duration", () => {
  assert.equal(normalizeFooter(null, false), null);
  assert.equal(normalizeFooter({}, false), null);
  assert.equal(normalizeFooter({ durationMinutes: "soon" }, false), null);
  assert.equal(normalizeFooter({ durationMinutes: -5 }, false), null);
});

test("normalizeFooter on the first turn updates every section and reads the start date", () => {
  const f = plain(normalizeFooter({ durationMinutes: 3, update: ["hero"], startDateTime: "1995-03-14T08:42" }, true));
  assert.deepEqual(f.update, plain(BIBLE_SECTION_IDS));
  assert.equal(f.startMs, CLOCK);
  assert.equal(normalizeFooter({ durationMinutes: 3, startDateTime: "not a date" }, true).startMs, null);
});

test("cleanBibleText strips code fences and trims", () => {
  assert.equal(cleanBibleText("```text\nNAME: Ann\n```"), "NAME: Ann");
  assert.equal(cleanBibleText("  NAME: Ann \n"), "NAME: Ann");
});

// ---- Prompts ----

test("every prompt starts with its TASK line", () => {
  const ctx = baseCtx();
  const turn = { action: "I wait.", narration: "Time passes.", isInit: false };
  assert.match(buildNarrationPrompt({ ...ctx, action: "I wait.", isInit: false }), /^TASK: NARRATION\n/);
  assert.match(buildAnalysisPrompt({ ...ctx, turn }), /^TASK: ANALYSIS\n/);
  assert.match(buildBibleUpdatePrompt({ sectionId: "hero", ...ctx, turn, isInit: false }), /^TASK: BIBLE_UPDATE\nSECTION: hero\n/);
  assert.match(buildContinuePrompt({ ...ctx, turn }), /^TASK: CONTINUE_PARAGRAPH\n/);
});

test("narration prompt carries the time, the action and the footer format", () => {
  const p = buildNarrationPrompt({ ...baseCtx(), action: "I open the door.", isInit: false });
  assert.match(p, /Tuesday 14 March 1995, 08:42/);
  assert.match(p, /# Hero's action[^\n]*\nI open the door\./);
  assert.ok(p.includes(STATE_DELIMITER));
  assert.match(p, /durationMinutes/);
  assert.doesNotMatch(p, /startDateTime/);
});

test("first-turn narration prompt asks for a start date and has no action block", () => {
  const p = buildNarrationPrompt({ ...baseCtx(), clockMs: null, action: "A quiet town.", isInit: true });
  assert.match(p, /very first turn/);
  assert.match(p, /startDateTime/);
  assert.match(p, /\(not set yet\)/);
  assert.doesNotMatch(p, /# Hero's action/);
});

test("history is capped to the last turns, with a note when older ones are left out", () => {
  const turns = Array.from({ length: MAX_HISTORY_TURNS + 5 }, (_, i) => ({ action: `act${i}`, narration: `nar${i}`, isInit: false }));
  const p = buildNarrationPrompt({ ...baseCtx(), turns, action: "go", isInit: false });
  assert.match(p, /Earlier events are omitted/);
  assert.doesNotMatch(p, /act4\b/);
  assert.match(p, /act5\b/);
  assert.match(p, new RegExp(`act${MAX_HISTORY_TURNS + 4}\\b`));
  const few = buildNarrationPrompt({ ...baseCtx(), turns: turns.slice(0, 2), action: "go", isInit: false });
  assert.doesNotMatch(few, /Earlier events are omitted/);
});

test("bible update prompt shows the existing section content or (empty)", () => {
  const turn = { action: "I wait.", narration: "Time passes.", isInit: false };
  const empty = buildBibleUpdatePrompt({ sectionId: "plot", ...baseCtx(), turn, isInit: false });
  assert.match(empty, /# Existing content of this section\n\(empty\)/);
  const filled = buildBibleUpdatePrompt({ sectionId: "plot", ...baseCtx(), bible: { ...plain(emptyBible()), plot: "GOAL: leave" }, turn, isInit: false });
  assert.match(filled, /# Existing content of this section\nGOAL: leave/);
  assert.match(filled, /Hero's action: I wait\./);
});
