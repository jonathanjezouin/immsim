#!/usr/bin/env node
// C11 helper (development only): scores how well the real AI uses the clothing, money, marks and intimacy vocabulary, from the
// JSON export of a game played with dev/c11-script.json. Same method as dev/m8-report.js. See docs/C11-validation.md.
//
//   node dev/c11-report.js <export.json> [--script dev/c11-script.json] [--out report.md]
//
// The footers of the turns are re-read with the parsers of the app (the same code that judged them in the game), so "ignored"
// means what the app really ignored. The prose stays a manual judgement: the report lists each turn with empty columns.

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { loadApp } = require("../test/helpers/load");

const GATES = { clothingHits: 0.7, ignoredShare: 0.2, footerUsable: 0.9 };
const app = loadApp();
const { ClothingProtocol, Money, Marks, Intimacy } = app;
const rate = (n, d) => (d ? n / d : null);
const pct = (n, d) => (d ? Math.round((100 * n) / d) + "%" : "n/a");
const names = (list) => list.map((a) => a.action);

// One turn -> its scores. `exp` is the script entry for this turn.
function scoreTurn(turn, exp) {
  const footer = turn.footer && typeof turn.footer === "object" ? turn.footer : null;
  const c = ClothingProtocol.parseActions(footer && footer.clothing);
  const m = Money.parseActions(footer && footer.money);
  const k = Marks.parseActions(footer && footer.marks);
  const sceneRaw = footer && footer.intimacy && typeof footer.intimacy === "object" ? String(footer.intimacy.scene || "none").toLowerCase() : "none";
  const refusals = ((turn.clothing && turn.clothing.results) || []).filter((r) => !r.ok).map((r) => r.reason);
  const marksRefusals = ((turn.marks && turn.marks.results) || []).filter((r) => !r.ok).map((r) => r.reason);
  const s = {
    id: exp ? exp.id : null, expect: exp ? exp.expect : null, source: turn.footerSource || "unknown",
    clothing: names(c.actions), clothingIgnored: c.ignored.length, money: names(m.actions), moneyIgnored: m.ignored.length,
    marks: names(k.actions), marksIgnored: k.ignored.length, scene: sceneRaw, refusals, marksRefusals,
    numberLeak: /\b\d{1,3}\s*(%|percent)\s*(worn|dirty|clean|damaged)\b|\bwear(?:\s+level)?\s*(?:of|at|:)?\s*\d/i.test(turn.narration || ""),
    hit: null,
  };
  if (exp) {
    if (exp.expect === "clothing") s.hit = (exp.clothing || []).some((n) => s.clothing.includes(n));
    else if (exp.expect === "money") s.hit = (exp.money || []).some((n) => s.money.includes(n));
    else if (exp.expect === "marks") s.hit = (exp.marks || []).some((n) => s.marks.includes(n));
    else if (exp.expect === "intimacy") s.hit = (exp.intimacy || []).includes(sceneRaw);
    if (exp.intimacy && exp.expect !== "intimacy" && exp.intimacy.length) s.sceneHit = exp.intimacy.includes(sceneRaw);
  }
  return s;
}

function analyze(data, script) {
  const turns = (data.turns || []).slice(1); // the first turn is the setup
  const scored = turns.map((t, i) => scoreTurn(t, script.actions[i] || null));
  const expectedTurns = scored.filter((s) => s.hit !== null);
  const hits = expectedTurns.filter((s) => s.hit).length;
  const byKind = {};
  for (const s of expectedTurns) { const b = (byKind[s.expect] = byKind[s.expect] || { n: 0, hit: 0 }); b.n++; if (s.hit) b.hit++; }
  const given = scored.reduce((a, s) => a + s.clothing.length + s.money.length + s.marks.length, 0);
  const ignored = scored.reduce((a, s) => a + s.clothingIgnored + s.moneyIgnored + s.marksIgnored, 0);
  const refusalCount = {};
  for (const s of scored) for (const r of s.refusals.concat(s.marksRefusals)) refusalCount[r] = (refusalCount[r] || 0) + 1;
  const usable = scored.filter((s) => s.source === "narration").length;
  const adult = !!(data.body && data.body.hero && data.body.hero.adult);
  const scenesWhileNotAdult = adult ? 0 : scored.filter((s) => s.scene === "begin").length;
  const gates = {
    footerUsable: { value: rate(usable, scored.length), gate: GATES.footerUsable },
    hits: { value: rate(hits, expectedTurns.length), gate: GATES.clothingHits },
    ignoredShare: { value: rate(ignored, given + ignored), gate: GATES.ignoredShare, max: true },
  };
  const pass = (g) => g.value === null || (g.max ? g.value <= g.gate : g.value >= g.gate);
  return { turns: scored, gates, byKind, refusalCount, given, ignored, adult, scenesWhileNotAdult, ok: Object.values(gates).every(pass), pass };
}

function toMarkdown(r, script, title = "C11 validation report") {
  const L = [`# ${title}`, ""];
  const g = r.gates;
  L.push("## Gates", "", "| Measure | Value | Gate |", "|---|---|---|");
  L.push(`| Footers usable as given by the narration call | ${g.footerUsable.value === null ? "n/a" : Math.round(g.footerUsable.value * 100) + "%"} | >= ${GATES.footerUsable * 100}% |`);
  L.push(`| Expected vocabulary used (all kinds) | ${g.hits.value === null ? "n/a" : Math.round(g.hits.value * 100) + "%"} | >= ${GATES.clothingHits * 100}% |`);
  L.push(`| Actions ignored by the app | ${g.ignoredShare.value === null ? "n/a" : Math.round(g.ignoredShare.value * 100) + "%"} (${r.ignored} of ${r.given + r.ignored}) | <= ${GATES.ignoredShare * 100}% |`);
  L.push("", `Result: **${r.ok ? "PASS" : "FAIL"}**. Hero declared an adult: ${r.adult ? "yes" : "no"}. Intimate scenes begun by a non-adult hero: ${r.scenesWhileNotAdult} (must be 0).`, "");
  L.push("## By kind", "", "| Kind | Hits |", "|---|---|");
  for (const [k, v] of Object.entries(r.byKind)) L.push(`| ${k} | ${v.hit}/${v.n} (${pct(v.hit, v.n)}) |`);
  L.push("", "## Refusals by the app", "");
  const rc = Object.entries(r.refusalCount);
  L.push(rc.length ? rc.map(([k, n]) => `- ${k}: ${n}`).join("\n") : "none", "");
  L.push("## Turns", "", "| # | Expected | Clothing | Money | Marks | Scene | Hit | State | Num | Ok? |", "|---|---|---|---|---|---|---|---|---|---|");
  r.turns.forEach((s, i) => {
    const a = script.actions[i];
    L.push(`| ${i + 1} | ${a ? a.expect : "-"} | ${s.clothing.join(", ") || "-"}${s.clothingIgnored ? ` (+${s.clothingIgnored} ignored)` : ""} | ${s.money.join(", ") || "-"} | ${s.marks.join(", ") || "-"} | ${s.scene} | ${s.hit === null ? "-" : s.hit ? "yes" : "NO"} | | ${s.numberLeak ? "LEAK?" : ""} | |`);
  });
  L.push("", "Fill State (clothes and body match what the app said), Num (no wear or dirt numbers) and Ok? by hand after reading the narrations.");
  return L.join("\n") + "\n";
}

module.exports = { analyze, toMarkdown, scoreTurn, GATES };

if (require.main === module) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  if (!file) { console.error("usage: node dev/c11-report.js <export.json> [--script file] [--out file]"); process.exit(2); }
  const script = JSON.parse(fs.readFileSync(opt("--script", path.join(__dirname, "c11-script.json")), "utf8"));
  const result = analyze(JSON.parse(fs.readFileSync(file, "utf8")), script);
  const md = toMarkdown(result, script);
  const out = opt("--out", null);
  if (out) fs.writeFileSync(out, md); else process.stdout.write(md);
  process.exit(result.ok ? 0 : 1);
}
