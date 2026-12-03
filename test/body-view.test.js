// M7: the view-model of the interface (chips, notices, debug text), as plain data.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");
const { createFakeAI, narrationReply } = require("./helpers/fake-ai");

const FILES = ["clock.js", "rng.js", "body-data.js", "body.js", "body-view.js"];
const app = loadApp({ files: FILES });
const { Rng, Body, BodyView, BODY_TRACKERS, BODY_TRACKER_BY_ID, BODY_TRACKER_IDS } = app;

const at = (h, m = 0) => Date.UTC(1995, 2, 14, h, m);
const NEUTRAL = {
  hunger: 0, thirst: 0, bladder: 0, sleepiness: 0, discomfort: 0, boredom: 0, stress: 0,
  craving: 0, desire: 0, contactNeed: 0, solitudeNeed: 0, viceUrge: 0, willpower: 100, mood: 0,
};
const LEVELS = { craving: "normal", desire: "normal", contactNeed: "normal", solitudeNeed: "normal", viceUrge: "normal" };
const HERO = { metabolism: 1, bladder: 1, sensitivity: 1, reactivity: 1, selfControl: 1, chronotypeShiftHours: 0, guiltProne: false, adult: true, appetites: LEVELS };
function makeBody(values = {}, clockMs = at(10)) {
  const state = Body.sanitize({ values: { ...NEUTRAL, ...values }, hero: HERO });
  state.circadian = 0;
  return Body.updateBands(state);
}

// ---- Chips ----

test("every tracker has a name and an icon", () => {
  for (const id of BODY_TRACKER_IDS) {
    assert.ok(BodyView.NAMES[id] && BodyView.NAMES[id].name && BodyView.NAMES[id].icon, id);
  }
});

test("a calm hero has no chip at all", () => {
  assert.deepEqual(plain(BodyView.chips(makeBody())), []);
  assert.deepEqual(plain(BodyView.chips(null)), []);
  assert.deepEqual(plain(BodyView.chips(undefined)), []);
});

test("chips: only the non-neutral trackers, in tracker order, with the signifier phrase", () => {
  const body = makeBody({ stress: 85, hunger: 45, sleepiness: 25 });
  const chips = BodyView.chips(body);
  assert.deepEqual(plain(chips.map((c) => c.id)), ["hunger", "sleepiness", "stress"]);
  assert.deepEqual(plain(chips.map((c) => c.label)), plain(Body.signifiers(body).map((s) => s.label)));
  assert.deepEqual(plain(chips.map((c) => c.band)), [2, 1, 4]);
  assert.deepEqual(plain(chips.map((c) => c.tone)), ["medium", "mild", "critical"]);
  assert.equal(chips[0].name, "Hunger");
  assert.equal(chips[0].value, undefined); // no numbers for the player
  assert.ok(chips.every((c) => !/\d/.test(c.name + c.label)));
});

test("tones: needs get stronger with the band; mood goes both ways; willpower shows when low", () => {
  const tone = (values, id) => (BodyView.chips(makeBody(values)).find((c) => c.id === id) || {}).tone;
  assert.equal(tone({ hunger: 25 }, "hunger"), "mild");
  assert.equal(tone({ hunger: 45 }, "hunger"), "medium");
  assert.equal(tone({ hunger: 65 }, "hunger"), "strong");
  assert.equal(tone({ hunger: 95 }, "hunger"), "critical");
  assert.equal(tone({ mood: -80 }, "mood"), "critical");
  assert.equal(tone({ mood: -45 }, "mood"), "strong");
  assert.equal(tone({ mood: -20 }, "mood"), "mild");
  assert.equal(tone({ mood: 30 }, "mood"), "good");
  assert.equal(tone({ mood: 70 }, "mood"), "good");
  assert.equal(tone({ willpower: 10 }, "willpower"), "critical");
  assert.equal(tone({ willpower: 90 }, "willpower"), undefined);
  const sad = BodyView.chips(makeBody({ mood: -45 })).find((c) => c.id === "mood");
  const happy = BodyView.chips(makeBody({ mood: 30 })).find((c) => c.id === "mood");
  assert.notEqual(sad.icon, happy.icon);
});

test("numbers appear on the chips only on request (debug)", () => {
  const chips = BodyView.chips(makeBody({ hunger: 63.7 }), null, { numbers: true });
  assert.equal(chips[0].value, 64);
});

test("a perception mask hides the chip that the hero does not perceive", () => {
  const body = makeBody({ sleepiness: 45 });
  assert.equal(BodyView.chips(body).length, 1);
  const out = Body.applyEvents(body, [{ type: "scare", intensity: 3 }], at(10));
  assert.deepEqual(plain(BodyView.chips(out.state).map((c) => c.id)), ["stress"]); // tiredness is masked, fear is felt
});

test("trend: the latest change of displayed band in the last turn", () => {
  const info = { crossings: [{ id: "hunger", from: 0, to: 1, up: true }, { id: "hunger", from: 1, to: 2, up: true }, { id: "stress", from: 3, to: 2, up: false }] };
  const chips = BodyView.chips(makeBody({ hunger: 45, stress: 45 }), info);
  assert.deepEqual(plain(chips.map((c) => c.trend)), ["up", "down"]);
  assert.equal(BodyView.arrow("up"), "↑");
  assert.equal(BodyView.arrow("down"), "↓");
  assert.equal(BodyView.arrow(null), "");
  assert.equal(BodyView.chips(makeBody({ hunger: 45 }), null)[0].trend, null);
  assert.equal(BodyView.chipDetail(chips[0]), "Hunger: " + BODY_TRACKER_BY_ID.hunger.bands[2].label + " (rising)");
  assert.match(BodyView.chipDetail(chips[1]), /\(easing\)$/);
  assert.equal(BodyView.chipDetail({ name: "X", label: "y", trend: null }), "X: y");
});

// ---- Notices ----

test("turnNotice: nothing to say, a cut sleep, and what became noticeable", () => {
  assert.equal(BodyView.turnNotice(null), null);
  assert.equal(BodyView.turnNotice({ crossings: [], interrupted: null }), null);
  const cut = BodyView.turnNotice({ crossings: [], interrupted: { reason: "bladder", minutesDone: 35, minutesPlanned: 480 } });
  assert.equal(cut, "Woke up after 35 min instead of 8 h: needed the toilet.");
  assert.match(BodyView.turnNotice({ interrupted: { reason: "alarm", minutesDone: 130, minutesPlanned: 600 } }), /after 2 h 10 min instead of 10 h: the alarm rang/);
  assert.equal(BodyView.turnNotice({ interrupted: { reason: "banana", minutesDone: 1, minutesPlanned: 2 } }), null);
  const crossings = [
    { id: "hunger", from: 1, to: 2, up: true }, { id: "thirst", from: 0, to: 1, up: true }, { id: "stress", from: 2, to: 1, up: false },
    { id: "mood", from: 3, to: 2, up: false }, { id: "sleepiness", from: 1, to: 3, up: true }, { id: "boredom", from: 1, to: 2, up: true }, { id: "bladder", from: 1, to: 2, up: true },
  ];
  const now = BodyView.turnNotice({ crossings });
  assert.match(now, /^Now: /);
  assert.ok(now.includes(BODY_TRACKER_BY_ID.hunger.bands[2].label));
  assert.ok(now.includes(BODY_TRACKER_BY_ID.sleepiness.bands[3].label));
  assert.ok(!now.includes(BODY_TRACKER_BY_ID.thirst.bands[1].label)); // only clearly noticeable states
  assert.ok(now.split(",").length <= 3); // kept short
  assert.doesNotMatch(now, /\d/);
});

// ---- Debug text ----

test("the journal of a turn lists segments, changes, events, cuts and warnings", () => {
  const body = makeBody({ bladder: 70, sleepiness: 90, hunger: 20 });
  const out = Body.integrate(body, [{ activity: "walk", minutes: 20 }, { activity: "sleep", minutes: 480, with: [] }], at(22), Rng.create(3), { variance: false });
  const ev = Body.applyEvents(out.state, [{ type: "scare", intensity: 3 }, { type: "bogus", intensity: 1 }], out.clockMs);
  const lines = BodyView.journalLines({ journal: { integrate: out.journal, events: ev.journal }, report: { warnings: ["something odd"] } });
  const text = lines.join("\n");
  assert.match(text, /segment: walk 20 min/);
  assert.match(text, /segment: sleep \d+\/480 min/);
  assert.match(text, /hunger +\d+\.\d -> \d+\.\d/);
  assert.match(text, /CUT: bladder after \d+\/480 min/);
  assert.match(text, /event: scare 3 \(mood -[\d.]+.*mask 30 min\)/);
  assert.match(text, /event ignored: unknown type \(bogus\)/);
  assert.match(text, /mood [-\d.]+ -> [-\d.]+/);
  assert.match(text, /warning: something odd/);
  assert.deepEqual(plain(BodyView.journalLines(null)), ["(no journal for this turn)"]);
  assert.deepEqual(plain(BodyView.journalLines({ journal: null })), ["(no journal for this turn)"]);
});

test("the debug text shows the seed, the hero sheet, every tracker and the active effects", () => {
  const body = makeBody({ hunger: 63.7, craving: 71.9, willpower: 20 });
  const withEvents = Body.applyEvents(body, [{ type: "scare", intensity: 3 }, { type: "humiliation", intensity: 2 }, { type: "temptation", intensity: 2 }], at(10)).state;
  const text = BodyView.debugText({ body: withEvents, bodyInfo: { crossings: [{ id: "hunger", from: 1, to: 2, up: true }] }, seed: 12345, rngState: { s: 99 }, clockMs: at(11), lastTurn: null });
  assert.match(text, /seed 12345 +rng 99 +clock 1995-03-14 11:00/);
  assert.match(text, /adult yes +guilt-prone no/);
  assert.match(text, /appetites: craving normal, desire normal/);
  for (const t of BODY_TRACKERS) assert.ok(text.includes(t.id), t.id);
  assert.match(text, /hunger +63\.7 +63\.7/);
  assert.match(text, /\(masked\)/);
  assert.match(text, /MOOD OFFSETS[\s\S]*humiliation/);
  assert.match(text, /MASKS/);
  assert.match(text, /CUES[\s\S]*craving/);
  assert.match(text, /PRESSURES/);
  assert.match(text, /CHANGES LAST TURN[\s\S]*hunger +band 1 -> 2/);
  assert.match(text, /LAST TURN\n +\(no journal/);
  assert.equal(BodyView.debugText({ body: null }), "No body state yet: it is created by the first turn.");
});

// ---- In the game: notices ----

test("the game posts a short info notice when a sleep is cut, and none on an uneventful turn", async () => {
  const ai = createFakeAI({
    NARRATION: [
      narrationReply("I wake up.", { startDateTime: "1995-03-14T08:42", durationMinutes: 3, update: [], adult: true }),
      narrationReply("I sleep.", { durationMinutes: 480, update: [], segments: [{ activity: "sleep", minutes: 480 }] }),
      narrationReply("I wait.", { durationMinutes: 2, update: [] }),
    ],
    BIBLE_UPDATE: () => "X",
  });
  const env = loadApp({ ai });
  env.Game.setSeed(5);
  await env.Game.begin("A quiet town.");
  assert.equal(env.game.notice, null);
  env.game.body.hero.bladder = 1;
  env.Body.set(env.game.body, "bladder", 79);
  env.Body.set(env.game.body, "sleepiness", 95);
  await env.Game.submit("I go to sleep.");
  assert.equal(env.game.notice.type, "info");
  assert.match(env.game.notice.text, /^Woke up after \d+ min instead of 8 h: needed the toilet\./);
  await env.Game.submit("I wait.");
  assert.ok(env.game.notice === null || env.game.notice.type === "info"); // a new turn starts from a clean notice
  assert.doesNotMatch(env.game.notice ? env.game.notice.text : "", /Woke up/);
});

// ---- N1: every need, always ----

test("allChips lists every tracker the hero has, neutral ones with a quiet tone, in three groups", () => {
  const chips = BodyView.allChips(makeBody({ hunger: 63.7 }));
  assert.equal(chips.length, BODY_TRACKER_IDS.length); // the hero of makeBody has every appetite
  const hunger = chips.find((c) => c.id === "hunger");
  assert.equal(hunger.neutral, false);
  assert.match(hunger.label, /hunger/);
  const thirst = chips.find((c) => c.id === "thirst");
  assert.equal(thirst.neutral, true);
  assert.equal(thirst.tone, "ok");
  assert.equal(thirst.label, "not thirsty");
  assert.deepEqual(new Set(chips.map((c) => c.group)), new Set(["body", "mind", "wants"]));
  for (const c of chips) assert.ok(c.label && c.name && c.icon, c.id);
});

test("allChips leaves out the appetites the hero does not have, and agrees with chips on what matters", () => {
  const state = makeBody({ hunger: 63.7, stress: 45 });
  state.hero.appetites = { craving: "none", desire: "none", contactNeed: "normal", solitudeNeed: "none", viceUrge: "none" };
  const ids = BodyView.allChips(state).map((c) => c.id);
  for (const id of ["craving", "desire", "solitudeNeed", "viceUrge"]) assert.ok(!ids.includes(id), id);
  assert.ok(ids.includes("contactNeed"));
  const matters = BodyView.allChips(state).filter((c) => !c.neutral).map((c) => c.id);
  assert.deepEqual(matters, BodyView.chips(state).map((c) => c.id));
});

test("allChips adds values only with the numbers option", () => {
  assert.equal(BodyView.allChips(makeBody({ hunger: 10 })).find((c) => c.id === "hunger").value, undefined);
  assert.equal(BodyView.allChips(makeBody({ hunger: 10 }), null, { numbers: true }).find((c) => c.id === "hunger").value, 10);
});
