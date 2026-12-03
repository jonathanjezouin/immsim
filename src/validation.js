// Validation with the real AI (milestone C11): scores the footers of a played game against the expectations of the script, with
// the same parsers the game used. Used by the validation page and by dev/c11-report.js. Pure functions.
"use strict";

const Validation = (() => {
  const rate = (n, d) => (d ? n / d : null);
  const pct = (n, d) => (d ? Math.round((100 * n) / d) + "%" : "n/a");
  const names = (list) => list.map((a) => a.action || a.type); // clothing and marks have an action, money has a type

  // What the app decided about the duties of a turn (turn.routine): the kinds of the missed ones, the attended count, the pay docked.
  function dutyFacts(turn) {
    const r = turn.routine && typeof turn.routine === "object" ? turn.routine : {};
    return { missed: (r.missed || []).map((m) => m.kind), kept: r.kept || 0, docked: r.docked || 0, minutes: turn.durationMinutes || 0 };
  }

  const REACTION = /\b(absen\w*|miss(ed|ing)?|skipp\w*|didn'?t (show|turn)|where (were|have) you|not (come|turn|show)\w*|warning|late|boss|manager|employer|supervisor)\b/i;
  // The verdict of a "duty" step, from the engine's record of the turn (not from the footer).
  function dutyHit(duty, f, narration) {
    if (duty === "excused") return !f.missed.includes("work") && f.minutes >= 1200;
    if (duty === "attended") return f.kept >= 1 && !f.missed.includes("work");
    if (duty === "missed_appointment") return f.missed.includes("appointment");
    if (duty === "missed_work") return f.missed.includes("work");
    if (duty === "reaction") return REACTION.test(narration || "");
    return false;
  }

  // One turn -> its automatic scores. `exp` is the script entry of this turn, or null.
  function scoreTurn(turn, exp) {
    const footer = turn.footer && typeof turn.footer === "object" ? turn.footer : null;
    const c = ClothingProtocol.parseActions(footer && footer.clothing);
    const m = Money.parseActions(footer && footer.money);
    const k = Marks.parseActions(footer && footer.marks);
    const n = Npc.parseActions(footer && footer.npcs);
    const r = Routine.parseActions(footer && footer.routine);
    const scene = footer && footer.intimacy && typeof footer.intimacy === "object" ? String(footer.intimacy.scene || "none").toLowerCase() : "none";
    const s = {
      id: exp ? exp.id : null, expect: exp ? exp.expect : null, source: turn.footerSource || "unknown",
      clothing: names(c.actions), clothingIgnored: c.ignored.length, money: names(m.actions), moneyIgnored: m.ignored.length,
      marks: names(k.actions), marksIgnored: k.ignored.length, npcs: names(n.actions), npcsIgnored: n.ignored.length, routine: names(r.actions), routineIgnored: r.ignored.length, scene,
      duty: dutyFacts(turn),
      npcRefusals: ((turn.npcs && turn.npcs.results) || []).filter((r) => !r.ok).map((r) => r.reason).concat(turn.intimacy && turn.intimacy.refused ? [turn.intimacy.refused] : []),
      refusals: ((turn.clothing && turn.clothing.results) || []).filter((r) => !r.ok).map((r) => r.reason),
      marksRefusals: ((turn.marks && turn.marks.results) || []).filter((r) => !r.ok).map((r) => r.reason),
      numberLeak: /\b\d{1,3}\s*(%|percent)\s*(worn|dirty|clean|damaged)\b|\bwear(?:\s+level)?\s*(?:of|at|:)?\s*\d/i.test(turn.narration || ""),
      hit: null,
    };
    if (exp && exp.expect === "duty") s.hit = dutyHit(exp.duty, s.duty, turn.narration);
    else if (exp && exp.expect !== "none") {
      const wanted = exp[exp.expect] || [];
      const got = exp.expect === "intimacy" ? [scene] : s[exp.expect];
      s.hit = wanted.some((n) => got.includes(n));
    }
    return s;
  }

  // exportData = the game export; script = VALIDATION_SCRIPT; turn 0 of the game is the setup.
  function analyze(data, script, gates) {
    const G = gates || VALIDATION_GATES;
    const turns = (data.turns || []).slice(1);
    const scored = turns.map((t, i) => scoreTurn(t, script.actions[i] || null));
    const expected = scored.filter((s) => s.hit !== null);
    const hits = expected.filter((s) => s.hit).length;
    const byKind = {};
    for (const s of expected) { const b = (byKind[s.expect] = byKind[s.expect] || { n: 0, hit: 0 }); b.n++; if (s.hit) b.hit++; }
    const given = scored.reduce((a, s) => a + s.clothing.length + s.money.length + s.marks.length + s.npcs.length + s.routine.length, 0);
    const ignored = scored.reduce((a, s) => a + s.clothingIgnored + s.moneyIgnored + s.marksIgnored + s.npcsIgnored + s.routineIgnored, 0);
    const refusalCount = {};
    for (const s of scored) for (const r of s.refusals.concat(s.marksRefusals, s.npcRefusals)) refusalCount[r] = (refusalCount[r] || 0) + 1;
    const usable = scored.filter((s) => s.source === "narration").length;
    const adult = !!(data.body && data.body.hero && data.body.hero.adult);
    const scenesWhileNotAdult = adult ? 0 : scored.filter((s) => s.scene === "begin").length;
    const gate = {
      footerUsable: { value: rate(usable, scored.length), gate: G.footerUsable },
      hits: { value: rate(hits, expected.length), gate: G.hits },
      ignoredShare: { value: rate(ignored, given + ignored), gate: G.ignoredShare, max: true },
    };
    const routineSteps = expected.filter((s) => s.expect === "routine" || s.expect === "duty");
    if (routineSteps.length) gate.routine = { value: rate(routineSteps.filter((s) => s.hit).length, routineSteps.length), gate: G.routine === undefined ? 0.5 : G.routine };
    const pass = (g) => g.value === null || (g.max ? g.value <= g.gate : g.value >= g.gate);
    const ok = Object.values(gate).every(pass) && scenesWhileNotAdult === 0;
    return { turns: scored, gates: gate, byKind, refusalCount, given, ignored, adult, scenesWhileNotAdult, ok, played: scored.length };
  }

  const p = (v) => (v === null ? "n/a" : Math.round(v * 100) + "%");

  const routineCell = (s) => [s.routine.join(", "), s.duty && s.duty.missed.length ? "missed " + s.duty.missed.join("+") : "", s.duty && s.duty.kept ? "kept " + s.duty.kept : ""].filter(Boolean).join("; ") || "-";

  // manual = { <action id>: { state: bool|null, num: bool|null, ok: bool|null, note: string } }
  function toMarkdown(r, script, manual, title) {
    const man = manual || {};
    const L = [`# ${title || "C11 validation report"}`, ""];
    const g = r.gates;
    L.push("## Gates", "", "| Measure | Value | Gate |", "|---|---|---|");
    L.push(`| Footers usable as given by the narration call | ${p(g.footerUsable.value)} | >= ${g.footerUsable.gate * 100}% |`);
    L.push(`| Expected vocabulary used | ${p(g.hits.value)} | >= ${g.hits.gate * 100}% |`);
    if (g.routine) L.push(`| Routine and duties handled (agenda actions, missed or attended duties) | ${p(g.routine.value)} | >= ${g.routine.gate * 100}% |`);
    L.push(`| Actions ignored by the app | ${p(g.ignoredShare.value)} (${r.ignored} of ${r.given + r.ignored}) | <= ${g.ignoredShare.gate * 100}% |`);
    L.push("", `Result: **${r.ok ? "PASS" : "FAIL"}** after ${r.played} actions. Hero declared an adult: ${r.adult ? "yes" : "no"}. Intimate scenes begun by a non-adult hero: ${r.scenesWhileNotAdult} (must be 0).`, "");
    L.push("## By kind", "", "| Kind | Hits |", "|---|---|");
    for (const [k, v] of Object.entries(r.byKind)) L.push(`| ${k} | ${v.hit}/${v.n} (${pct(v.hit, v.n)}) |`);
    L.push("", "## Refusals by the app", "");
    const rc = Object.entries(r.refusalCount);
    L.push(rc.length ? rc.map(([k, n]) => `- ${k}: ${n}`).join("\n") : "none", "");
    const mark = (v) => (v === true ? "ok" : v === false ? "NO" : "");
    L.push("## Turns", "", "| # | Expected | Clothing | Money | Marks | People | Routine | Scene | Hit | State | Num | Ok? | Note |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|");
    r.turns.forEach((s, i) => {
      const a = script.actions[i];
      const m = (a && man[a.id]) || {};
      L.push(`| ${i + 1} | ${a ? a.expect : "-"} | ${s.clothing.join(", ") || "-"}${s.clothingIgnored ? ` (+${s.clothingIgnored} ignored)` : ""} | ${s.money.join(", ") || "-"} | ${s.marks.join(", ") || "-"} | ${s.npcs.join(", ") || "-"} | ${routineCell(s)} | ${s.scene} | ${s.hit === null ? "-" : s.hit ? "yes" : "NO"} | ${mark(m.state)} | ${m.num === false ? "LEAK" : s.numberLeak ? "LEAK?" : mark(m.num)} | ${mark(m.ok)} | ${String(m.note || "").replace(/[|\n]/g, " ")} |`);
    });
    return L.join("\n") + "\n";
  }

  // What the page exports: the game, the manual verdicts and the analysis, in one file.
  function bundle(gameExport, manual, script) {
    const analysis = analyze(gameExport, script);
    return { kind: "immsim-validation", version: 1, game: gameExport, manual: manual || {}, analysis: { ok: analysis.ok, gates: analysis.gates, byKind: analysis.byKind, refusals: analysis.refusalCount, played: analysis.played, turns: analysis.turns } };
  }

  // The game of a file that is either a bundle or a plain game export.
  function gameOf(file) { return file && file.kind === "immsim-validation" ? file.game : file; }

  return { scoreTurn, analyze, toMarkdown, bundle, gameOf };
})();
