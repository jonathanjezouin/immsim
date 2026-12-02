#!/usr/bin/env node
// M8 helper (development only): scores how well the real AI follows the body / mood protocol, from the JSON export of a
// game played with dev/m8-script.json. See docs/M8-validation.md.
//
//   node dev/m8-report.js <export.json> [--script dev/m8-script.json] [--out report.md]
//
// The automatic part counts: usable footers, fallbacks, unknown ids, segments that do not add up, activities and events
// compared with the expectations of the script. The judgement of the narration (respects the state, no numbers) stays
// manual: the report lists each turn with empty columns for it.

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { loadApp } = require("../test/helpers/load");

const GATES = { usableFooters: 0.9, activityHits: 0.6 };
const NUMBER_LEAK = /\b\d{1,3}\s*(%|percent|points?)\b|\b(hunger|thirst|bladder|fatigue|tiredness|stress|mood|willpower|boredom|craving)\b[^.\n]{0,14}\b\d{1,3}\b/i;

function loadCatalogue() {
  const app = loadApp({ files: ["clock.js", "rng.js", "body-data.js", "body.js", "body-protocol.js"] });
  return { activities: app.BODY_ACTIVITIES, events: app.BODY_EVENTS };
}

const pct = (n, d) => (d ? Math.round((100 * n) / d) + "%" : "n/a");
const rate = (n, d) => (d ? n / d : null);

// One turn -> its automatic scores. `expected` is the script entry for this turn (or null).
function scoreTurn(turn, expected, catalogue) {
  const footer = turn.footer && typeof turn.footer === "object" ? turn.footer : null;
  const rawSegments = footer && Array.isArray(footer.segments) ? footer.segments : null;
  const rawEvents = footer && Array.isArray(footer.events) ? footer.events : null;
  const warnings = (turn.report && Array.isArray(turn.report.warnings)) ? turn.report.warnings : [];
  const score = {
    source: turn.footerSource || "unknown",
    hasSegments: !!(rawSegments && rawSegments.length),
    hasEventsField: rawEvents !== null,
    unknownActivities: 0,
    otherUsed: 0,
    otherWithoutLike: 0,
    unknownEvents: 0,
    badIntensity: 0,
    sumsOk: null,
    durationOutOfRange: [],
    chosen: [],
    events: [],
    activityHit: null,
    activityExact: null,
    eventHit: null,
    eventUnexpected: [],
    numberLeak: NUMBER_LEAK.test(turn.narration || ""),
    interrupted: turn.interrupted ? turn.interrupted.reason : null,
    fallback: !!(turn.report && turn.report.fallback),
    warnings,
  };

  if (rawSegments) {
    let sum = 0;
    for (const s of rawSegments) {
      const id = s && typeof s.activity === "string" ? s.activity : "";
      const minutes = Math.round(Number(s && s.minutes));
      if (Number.isFinite(minutes)) sum += minutes;
      let resolved = id;
      if (id === "other") {
        score.otherUsed++;
        if (s.like && catalogue.activities[s.like]) resolved = s.like; else { score.otherWithoutLike++; resolved = "idle"; }
      } else if (!catalogue.activities[id]) {
        score.unknownActivities++;
        resolved = "idle";
      }
      score.chosen.push(resolved);
      const def = catalogue.activities[resolved];
      if (def && resolved !== "idle" && Number.isFinite(minutes) && (minutes < def.minutes[0] * 0.3 || minutes > def.minutes[1] * 3)) {
        score.durationOutOfRange.push(`${resolved} ${minutes} min (typical ${def.minutes[0]}-${def.minutes[1]})`);
      }
    }
    const duration = Math.round(Number(footer.durationMinutes));
    score.sumsOk = Number.isFinite(duration) ? sum === duration : false;
  }
  if (rawEvents) {
    for (const e of rawEvents) {
      const type = e && typeof e.type === "string" ? e.type : "";
      if (!catalogue.events[type]) { score.unknownEvents++; continue; }
      const i = Number(e.intensity);
      if (typeof e.intensity === "string" ? Number.isNaN(i) && !/^(light|low|small|slight|medium|moderate|noticeable|high|strong|big|intense)$/i.test(e.intensity) : !(i >= 1 && i <= 3)) score.badIntensity++;
      score.events.push(type);
    }
  }

  if (expected) {
    const accept = new Set(expected.activities);
    if (score.chosen.length) {
      score.activityHit = score.chosen.some((id) => accept.has(id));
      score.activityExact = score.chosen.every((id) => accept.has(id));
    } else {
      score.activityHit = false;
      score.activityExact = false;
    }
    const okEvents = new Set(expected.events);
    score.eventUnexpected = score.events.filter((t) => !okEvents.has(t));
    if (expected.eventExpected) score.eventHit = score.events.some((t) => okEvents.has(t));
  }
  return score;
}

// export (parsed JSON) + script (parsed JSON or null) -> { turns, summary, verdict }
function analyze(exportData, script) {
  const catalogue = loadCatalogue();
  const turns = Array.isArray(exportData.turns) ? exportData.turns : [];
  const actions = script && Array.isArray(script.actions) ? script.actions : [];
  const results = turns.map((turn, i) => {
    const expected = i === 0 ? null : actions[i - 1] || null;
    return { index: i, turn, expected, score: scoreTurn(turn, expected, catalogue) };
  });

  const played = results.filter((r) => r.index > 0);
  const all = results;
  const count = (list, f) => list.filter(f).length;
  const withExpect = played.filter((r) => r.expected);
  const eventExpected = withExpect.filter((r) => r.expected.eventExpected);
  const summary = {
    turns: all.length,
    playedTurns: played.length,
    usableFooters: { n: count(all, (r) => r.score.source === "narration"), of: all.length },
    analysisFallbacks: count(all, (r) => r.score.source === "analysis"),
    safeDefaults: count(all, (r) => r.score.source === "default"),
    withSegments: { n: count(played, (r) => r.score.hasSegments), of: played.length },
    segmentsAddUp: { n: count(played, (r) => r.score.sumsOk === true), of: count(played, (r) => r.score.sumsOk !== null) },
    unknownActivities: played.reduce((a, r) => a + r.score.unknownActivities, 0),
    otherUsed: played.reduce((a, r) => a + r.score.otherUsed, 0),
    otherWithoutLike: played.reduce((a, r) => a + r.score.otherWithoutLike, 0),
    unknownEvents: played.reduce((a, r) => a + r.score.unknownEvents, 0),
    badIntensities: played.reduce((a, r) => a + r.score.badIntensity, 0),
    activityHits: { n: count(withExpect, (r) => r.score.activityHit), of: withExpect.length },
    activityExact: { n: count(withExpect, (r) => r.score.activityExact), of: withExpect.length },
    eventHits: { n: count(eventExpected, (r) => r.score.eventHit), of: eventExpected.length },
    unexpectedEventTurns: { n: count(withExpect, (r) => r.score.eventUnexpected.length > 0), of: withExpect.length },
    durationOutOfRange: count(played, (r) => r.score.durationOutOfRange.length > 0),
    possibleNumberLeaks: count(all, (r) => r.score.numberLeak),
    cutSleeps: count(played, (r) => r.score.interrupted),
    setup: null,
  };

  // The setup turn: is the hero an adult, is the start date plausible.
  if (turns.length) {
    const first = turns[0];
    const adult = first.footer ? first.footer.adult : undefined;
    const clock = turns[1] && turns[1].before ? turns[1].before.clockMs : exportData.clockMs;
    const start = Number.isFinite(clock) ? new Date(clock) : null;
    const want = script && script.expectedSetup;
    summary.setup = {
      adultSaid: adult === true,
      adultValue: adult === undefined ? "missing" : String(adult),
      startDate: start ? start.toISOString().slice(0, 16).replace("T", " ") : "unknown",
      startMatches: want && start ? start.getUTCFullYear() === want.startYear && start.getUTCMonth() + 1 === want.startMonth : null,
    };
  }

  const usable = rate(summary.usableFooters.n, summary.usableFooters.of);
  const hits = rate(summary.activityHits.n, summary.activityHits.of);
  const problems = [];
  if (usable !== null && usable < GATES.usableFooters) problems.push(`usable footers ${pct(summary.usableFooters.n, summary.usableFooters.of)} (< ${GATES.usableFooters * 100}%)`);
  if (hits !== null && hits < GATES.activityHits) problems.push(`activity hits ${pct(summary.activityHits.n, summary.activityHits.of)} (< ${GATES.activityHits * 100}%)`);
  const notes = [];
  if (summary.setup && !summary.setup.adultSaid) notes.push(`the hero was not declared an adult (adult: ${summary.setup.adultValue}): the desire appetite stays off`);
  if (summary.unknownActivities) notes.push(`${summary.unknownActivities} unknown activity id(s): consider shorter ids or synonyms`);
  if (summary.unknownEvents) notes.push(`${summary.unknownEvents} unknown event type(s)`);
  if (summary.otherWithoutLike) notes.push(`${summary.otherWithoutLike} "other" without a usable "like"`);
  if (summary.segmentsAddUp.of && summary.segmentsAddUp.n < summary.segmentsAddUp.of) notes.push(`${summary.segmentsAddUp.of - summary.segmentsAddUp.n} turn(s) whose segments do not add up to the duration`);
  if (summary.possibleNumberLeaks) notes.push(`${summary.possibleNumberLeaks} narration(s) may quote numbers: check them by hand`);
  if (usable === null || hits === null) notes.push("not enough data for the gates (play the whole script and give --script)");
  const verdict = { pass: usable !== null && hits !== null && problems.length === 0, problems, notes };
  return { turns: results, summary, verdict };
}

function toMarkdown(result, title = "M8 validation report") {
  const s = result.summary;
  const L = [];
  L.push(`# ${title}`, "");
  L.push(`**Verdict: ${result.verdict.pass ? "PASS" : "NOT YET"}**`, "");
  for (const p of result.verdict.problems) L.push(`- Problem: ${p}`);
  for (const n of result.verdict.notes) L.push(`- Note: ${n}`);
  L.push("", "## Summary", "", "| Measure | Result |", "|---|---|");
  const row = (k, v) => L.push(`| ${k} | ${v} |`);
  row("Turns (including the setup)", s.turns);
  row("Footers usable as given by the narration call (gate ≥ 90%)", `${s.usableFooters.n}/${s.usableFooters.of} (${pct(s.usableFooters.n, s.usableFooters.of)})`);
  row("Analysis fallback calls / safe defaults", `${s.analysisFallbacks} / ${s.safeDefaults}`);
  row("Turns with segments", `${s.withSegments.n}/${s.withSegments.of}`);
  row("Segments add up to the duration", `${s.segmentsAddUp.n}/${s.segmentsAddUp.of}`);
  row("Activity hits: at least one expected id (gate ≥ 60%)", `${s.activityHits.n}/${s.activityHits.of} (${pct(s.activityHits.n, s.activityHits.of)})`);
  row("Activity exact: every id expected", `${s.activityExact.n}/${s.activityExact.of} (${pct(s.activityExact.n, s.activityExact.of)})`);
  row("Required events reported", `${s.eventHits.n}/${s.eventHits.of} (${pct(s.eventHits.n, s.eventHits.of)})`);
  row("Turns with an unexpected event", `${s.unexpectedEventTurns.n}/${s.unexpectedEventTurns.of}`);
  row("Unknown activity ids / unknown event types / bad intensities", `${s.unknownActivities} / ${s.unknownEvents} / ${s.badIntensities}`);
  row('"other" used / without a usable "like"', `${s.otherUsed} / ${s.otherWithoutLike}`);
  row("Turns with a duration out of the typical range", s.durationOutOfRange);
  row("Possible numbers quoted in the narration", s.possibleNumberLeaks);
  row("Sleeps cut short by the app (not an AI error)", s.cutSleeps);
  if (s.setup) {
    row("Hero declared an adult", `${s.setup.adultSaid ? "yes" : "no"} (adult: ${s.setup.adultValue})`);
    row("Start date", `${s.setup.startDate}${s.setup.startMatches === null ? "" : s.setup.startMatches ? " (matches the setup)" : " (DOES NOT match the setup)"}`);
  }
  L.push("", "## Turn by turn", "",
    "Manual columns: **State** = the narration respects the felt state (not more comfortable than it should be); **Num** = no numbers quoted; **Ok?** = overall judgement. Fill with y / n.", "",
    "| # | Action | Source | Segments | Events | Auto | State | Num | Ok? |", "|---|---|---|---|---|---|---|---|---|");
  for (const r of result.turns) {
    const sc = r.score;
    const action = (r.index === 0 ? "(setup) " : "") + String(r.turn.action || "").replace(/\|/g, "/").slice(0, 70);
    const segs = r.turn.footer && Array.isArray(r.turn.footer.segments) ? r.turn.footer.segments.map((x) => `${x && x.activity}${x && x.like ? "~" + x.like : ""}:${x && x.minutes}`).join(", ") : "-";
    const auto = [];
    if (sc.activityHit === true) auto.push(sc.activityExact ? "act ✓" : "act ~"); else if (sc.activityHit === false) auto.push("act ✗");
    if (sc.eventHit === true) auto.push("ev ✓"); else if (sc.eventHit === false) auto.push("ev missing");
    if (sc.eventUnexpected.length) auto.push("ev? " + sc.eventUnexpected.join("/"));
    if (sc.sumsOk === false) auto.push("sum ✗");
    if (sc.unknownActivities || sc.unknownEvents) auto.push("unknown id");
    if (sc.durationOutOfRange.length) auto.push("dur?");
    if (sc.numberLeak) auto.push("num?");
    if (sc.interrupted) auto.push("cut:" + sc.interrupted);
    L.push(`| ${r.index} | ${action} | ${sc.source} | ${segs} | ${sc.events.join(", ") || "-"} | ${auto.join(" ") || "-"} |  |  |  |`);
  }
  L.push("", "## Narrations to read", "");
  for (const r of result.turns) {
    const n = String(r.turn.narration || "").replace(/\s+/g, " ").slice(0, 260);
    const exp = r.expected && r.expected.note ? ` _(${r.expected.note})_` : "";
    L.push(`${r.index}. **${String(r.turn.action || "").slice(0, 80)}**${exp}`, `   > ${n}${(r.turn.narration || "").length > 260 ? "…" : ""}`, "");
  }
  return L.join("\n");
}

module.exports = { analyze, toMarkdown, scoreTurn, GATES };

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1]; };
  const file = args.find((a) => !a.startsWith("--") && a !== opt("--script") && a !== opt("--out"));
  if (!file) {
    console.error("usage: node dev/m8-report.js <export.json> [--script dev/m8-script.json] [--out report.md]");
    process.exit(2);
  }
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  if (data.format !== "immsim") { console.error("This file is not an Immersive Simulator export."); process.exit(2); }
  const scriptPath = opt("--script") || path.join(__dirname, "m8-script.json");
  const script = fs.existsSync(scriptPath) ? JSON.parse(fs.readFileSync(scriptPath, "utf8")) : null;
  const markdown = toMarkdown(analyze(data, script));
  const out = opt("--out");
  if (out) { fs.writeFileSync(out, markdown); console.log("report written to " + out); } else console.log(markdown);
}
