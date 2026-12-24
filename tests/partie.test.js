// The minimal version (partie/): rules of a turn, without AI and without page.
const test = require("node:test"), assert = require("node:assert"), vm = require("vm");
const { read } = require("./load-app.js");
const H = 3600000, M = 60000;
function load() {
  const box = { console, document: { getElementById: () => null }, setTimeout, clearTimeout };
  box.window = box; vm.createContext(box);
  vm.runInContext(read("partie/index.html").match(/<script>([\s\S]*)<\/script>/)[1], box);
  return box;
}
const box = load(), P = box.Partie;
const start = (trait = "loyal", g = 1) => { const x = P.newGame(); x.trait.id = trait; x.ankle.g = g; return x; };
const plan = (g, more) => ({ type: "action", stake: "agir", hard: "facile", min: 10, effort: 0, help: 0, duty: "", place: "", manner: "à fond", next: "", exam: false, ...more });
const quiet = p => Object.assign(p, { air: "calm", worse: false });
const yes = (...keys) => keys.map(k => Array.isArray(k) ? { key: k[0], ok: "oui", who: k[1], quote: k[2] || "x" } : { key: k, ok: "oui", who: "Éric", quote: "x" });
const step = (g, more, answers) => { const p = quiet(P.decide(g, plan(g, more))); g.n++; P.apply(g, "x", p, answers || []); return p; };

test("understanding: read, bounded, and usable when the AI answers badly", () => {
  const g = start(), p = P.parseUnderstanding(g, "TYPE : action\nENJEU : déborder le latéral\n**DIFFICULTÉ** : très dur\nDURÉE : 90 minutes\nMANIÈRE : rien\nSUITE : rien\nEFFORT : 3\nEXAMEN : non\nAIDE : gêne\nATTENTE : 1\nLIEU : terrain.");
  assert.deepEqual([p.hard, p.min, p.manner, p.next, p.effort, p.help, p.duty, p.place], ["très dur", 90, "", "", 3, -1, "opp", "terrain"]);
  const bad = P.parseUnderstanding(g, "je ne sais pas"); assert.deepEqual([bad.type, bad.hard, bad.read], ["action", "facile", false]);
});
test("the narrator never gets the hidden trait, the reader does", () => {
  for (const t of P.TRAITS) {
    const g = start(t.id); P.addLine(g, { key: "trait", unnamed: true, what: "Quelque chose te pèse", w: -7, life: "fade" });
    const p = quiet(P.decide(g, plan(g, {}))), told = P.tellPrompt(g, "x", p), plain = P.understandPrompt(g, "x");
    for (const s of [told, plain]) assert.ok(!s.includes(t.cause) && !s.includes(t.hit.q) && !s.includes("Quelque chose te pèse") && !s.includes("Traits : perfectionniste, susceptible, superstitieux, " + t.name));
    assert.ok(P.questionsFor(g, p).some(q => q.q === t.hit.q));
  }
});
test("the gravity of the ankle reaches the narrator only for an examination", () => {
  const g = start("loyal", 2);
  assert.doesNotMatch(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /ligament/); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, { exam: true })))), /ligament/);
});
test("time stops before an appointment the action does not answer, and only then", () => {
  let g = start(); assert.equal(P.decide(g, plan(g, { min: 300 })).to, P.at(14, 9, 20));
  g = start(); g.t = P.at(14, 9, 25); assert.equal(P.decide(g, plan(g, { min: 90, duty: "opp" })).to, P.at(14, 11, 0));
  g = start(); g.t = P.at(14, 9, 25); assert.equal(P.decide(g, plan(g, { min: 60 })).to, P.at(14, 10, 25)); // skipped on purpose
  g = start(); g.t = P.at(14, 23, 0); g.duties = g.duties.filter(d => !["opp", "ang1"].includes(d.id)); assert.equal(P.decide(g, plan(g, { min: 900, duty: "sleep" })).to, P.at(15, 7, 30));
});
test("a missed appointment weighs, an honoured one does not", () => {
  let g = start(); g.t = P.at(14, 9, 25); step(g, { min: 60 }); assert.ok(P.getLine(g, "miss:opp"));
  g = start(); g.t = P.at(14, 9, 25); step(g, { min: 90, duty: "opp" }, yes("duty:opp")); assert.ok(!P.getLine(g, "miss:opp")); assert.equal(g.sessions, 1);
});
test("hunger comes back and grows, a meal removes it", () => {
  const g = start(); g.duties = g.duties.filter(d => d.body); g.t = P.at(14, 12, 50); step(g, { min: 20 }); assert.equal(P.getLine(g, "eat").w, -3);
  step(g, { min: 200 }); assert.equal(P.getLine(g, "eat").w, -7); step(g, {}, yes("duty:eat")); assert.ok(!P.getLine(g, "eat"));
});
test("a night removes tiredness and sets the next one", () => {
  const g = start("loyal", 0); g.duties = g.duties.filter(d => d.body); g.t = P.at(15, 0, 30); step(g, { min: 5 }); assert.ok(P.getLine(g, "sleep"));
  step(g, { min: 480, duty: "sleep" }, yes("duty:sleep")); assert.ok(!P.getLine(g, "sleep")); assert.ok(!P.getLine(g, "ankle")); assert.equal(g.duties.find(d => d.id === "sleep").due, P.at(15, 23, 30));
});
test("quotes and authors are checked", () => {
  const scene = "> Je dis à Priya que j'ai mal.\n\nPriya hoche la tête. Tu poses ton sac.", qs = [{ key: "a", q: "?", mine: true }, { key: "b", q: "?", mine: true }, { key: "c", q: "?" }, { key: "d", q: "?" }];
  const r = P.judge(qs, P.parseReading("1 | oui | tu | j'ai mal\n2 | oui | Priya | Priya hoche la tête\n3 | oui | Moore | Moore rit\nLibre :\n4 | oui | x | y"), scene);
  assert.deepEqual(r.map(x => x.ok), ["oui", "", "", ""]); assert.deepEqual(r.map(x => x.why), ["", "autre personne", "citation introuvable", "illisible"]);
});
test("the hidden trait: unnamed line, circumstance the second time, wrong then right name", () => {
  const g = start("fier"); g.duties = [];
  step(g, {}, yes(["hit", "Priya"])); let l = P.getLine(g, "trait"); assert.ok(l.unnamed && l.what === "Quelque chose te pèse" && l.w === -7); assert.equal(P.traitHint(g), "");
  step(g, { min: 90 }, yes(["hit", "Priya"])); assert.equal(P.traitHint(g), "encore avec Priya");
  const list = P.guessChoices(g); assert.equal(new Set(list).size, 4); assert.ok(list.includes("fier"));
  assert.equal(P.guess(g, list.find(x => x !== "fier")), false); assert.equal(P.guess(g, "fier"), false, "locked until it comes back");
  step(g, { min: 90 }, yes(["hit", "Moore"])); assert.equal(P.guess(g, "fier"), true); l = P.getLine(g, "trait"); assert.ok(!l.unnamed && l.w === -3);
  step(g, {}, yes("ease")); assert.ok(!P.getLine(g, "trait"));
});
test("the report keeps the hidden trait secret unless asked", () => {
  const g = start("jaloux"); g.turns.push({ n: 1, at: g.t, text: "x", plan: { ...plan(g), to: g.t, result: "facile", air: "calm" }, told: "y", answers: [{ q: P.TRAITS.find(t => t.id === "jaloux").hit.q, secret: true, said: "oui", who: "Moore", quote: "z", why: "" }], changes: ["trait touché"], mood: 50, seconds: [1, 2, 3] });
  assert.doesNotMatch(P.report(g, false), /jaloux|éloge|trait touché/); assert.match(P.report(g, true), /jaloux[\s\S]*éloge/);
});
test("apologies soothe without erasing, a partial answer only reduces", () => {
  const g = start(); g.duties = []; step(g, {}, yes(["hurt", "Inès"])); assert.equal(P.getLine(g, "hurt:Inès").w, -7);
  step(g, {}, yes("line:hurt:Inès")); assert.equal(P.getLine(g, "hurt:Inès").w, -3); assert.equal(P.getLine(g, "hurt:Inès").life, "fade");
});
test("a serious examination cancels training during the rest", () => {
  const g = start("loyal", 2); step(g, { exam: true }, yes(["exam", "Priya"])); assert.ok(P.getLine(g, "rest")); assert.ok(!g.duties.some(d => d.sport && d.at < g.t + 4 * 24 * H));
});
test("a failed reading changes nothing but time", () => {
  const g = start(); const p = quiet(P.decide(g, plan(g, {}))); P.apply(g, "x", p, null); assert.equal(g.t, P.at(14, 8, 20)); assert.ok(P.getLine(g, "secret"));
});
test("balance: mood stays playable over 400 random weeks", () => {
  const ends = [];
  for (let i = 0; i < 400; i++) {
    const g = P.newGame();
    for (let k = 0; k < 120 && g.t < P.at(19, 12); k++) {
      const d = g.duties.filter(x => x.at && x.at - g.t < 40 * M && x.at >= g.t - 5 * M)[0], h = new Date(g.t).getUTCHours(), sleep = h >= 22 || h < 5, r = Math.random();
      const a = []; if (d) a.push("duty:" + d.id); if (sleep) a.push("duty:sleep"); if (P.getLine(g, "eat") || r < 0.1) a.push("duty:eat"); if (r < 0.08) a.push(["hit", "Moore"]); if (r > 0.95) a.push("ease"); if (r > 0.7) a.push(["kind", "Moore"]); if (r > 0.97) a.push(["hurt", "Inès"]);
      const p = P.decide(g, plan(g, { min: d ? 80 : sleep ? 480 : 40, duty: d ? d.id : sleep ? "sleep" : "", hard: r < 0.3 ? "limite" : r < 0.4 ? "dur" : "facile", effort: d && d.sport ? 2 : 0 }));
      assert.ok(p.to > g.t); g.n++; P.apply(g, "x", p, yes(...a)); const m = P.mood(g); assert.ok(m >= 0 && m <= 100);
    }
    ends.push(P.mood(g));
  }
  ends.sort((a, b) => a - b); console.log("mood after five days: 10% " + ends[40] + ", median " + ends[200] + ", 90% " + ends[360]);
  assert.ok(ends[200] > 35 && ends[200] < 85);
});

// From the first real game (24 December): five turns, and the match never began.
test("the player who says how they play is never stopped at the threshold, and the match runs", () => {
  const g = start(); g.t = P.at(14, 8, 17); const text = "Je joue l'opposition à fond en essayant de me démarquer.\nEnsuite j'appelle Kevin";
  const p = P.parseUnderstanding(g, "TYPE : action\nENJEU : se démarquer\nDIFFICULTÉ : dur\nDURÉE : 90\nMANIÈRE : rien\nSUITE : appeler Kévin\nEFFORT : 3\nEXAMEN : non\nAIDE : rien\nATTENTE : 0\nLIEU : terrain", text);
  assert.equal(p.manner, "Je joue l'opposition à fond en essayant de me démarquer.");
  assert.equal(p.duty, "opp"); quiet(P.decide(g, p)); assert.equal(p.wait, false); assert.ok(p.roll >= 1); assert.equal(p.start, P.at(14, 9, 30)); assert.equal(p.to, P.at(14, 11, 0));
  assert.match(P.tellPrompt(g, text, p), /Pas encore, n'en raconte rien : appeler Kévin/);
});
test("without a manner the story stops once, at kick-off, then never again", () => {
  const g = start(); const p = step(g, { duty: "opp", manner: "", min: 90, effort: 2, hard: "dur" }); assert.ok(p.wait); assert.equal(g.t, P.at(14, 9, 30)); assert.ok(g.duties.some(d => d.id === "opp"));
  assert.ok(!P.questionsFor(g, p).some(q => q.key === "duty:opp")); assert.equal(P.decide(g, plan(g, { duty: "opp", manner: "", min: 90 })).wait, false);
});
test("a manner given while warming up is kept for the match", () => {
  const g = start(); step(g, { manner: "pour me montrer" }); assert.equal(P.decide(g, plan(g, { duty: "opp", manner: "", min: 90 })).manner, "pour me montrer");
});
test("a call begun is not a call made, an announcement proves nothing", () => {
  const g = start(); step(g, {}, [{ key: "duty:kev", ok: "en partie" }]); assert.ok(g.duties.some(d => d.id === "kev"));
  const scene = "> Je joue. Ensuite j'appelle Kevin\n\nTu joues."; assert.equal(P.judge([{ key: "a", q: "?" }], P.parseReading("1 | oui | Éric | j'appelle Kevin"), scene, "Ensuite j'appelle Kevin")[0].why, "seulement annoncé");
});
test("nobody guesses since when it hurts, until it is said", () => {
  const g = start(); g.t += M; step(g, {}, yes("line:secret")); assert.ok(P.getLine(g, "since")); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /PERSONNE NE LE SAIT[^\n]*depuis dimanche/);
  step(g, {}, yes("line:since")); assert.doesNotMatch(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /PERSONNE NE LE SAIT/);
});
test("stray English word removed, except in English speech", () => {
  assert.equal(P.cleanStory("Elle own examine la zone. Hale observe own le groupe. « On your own », dit Priya."), "Elle examine la zone. Hale observe le groupe. « On your own », dit Priya.");
});
test("worn words and people are named to the narrator", () => {
  const g = start(); g.story.push({ text: "Hale observe. Une chaleur sourde." }, { me: true, text: "x" }, { text: "Hale observe encore, la chaleur monte." });
  const w = P.worn(g); assert.ok(w.words.includes("chaleur") && w.words.includes("observe")); assert.deepEqual([...w.people], ["Hale"]);
  assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /Mots usés, à éviter : [^\n]*chaleur/);
});
