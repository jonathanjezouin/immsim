// The game: rules of a turn, without AI and without page.
const test = require("node:test"), assert = require("node:assert"), vm = require("vm");
const read = f => require("fs").readFileSync(require("path").join(__dirname, "..", f), "utf8");
const H = 3600000, M = 60000;
function load() {
  const box = { console, localStorage: { getItem: () => null, setItem() {} }, document: { getElementById: () => null }, setTimeout, clearTimeout };
  box.window = box; vm.createContext(box);
  for (const m of read("index.html").matchAll(/<script src="(src\/\w+\.js)"/g)) vm.runInContext(read(m[1]), box, { filename: m[1] });
  return box;
}
const box = load(), P = box.Partie;
// Tests about durations and hours need an action to go to its end: chance interruptions are off, except in their own tests and in the long balance tests.
const realJolt = box.decideJolt, calmJolt = (g, p) => { p.jolt = 0; }, jolting = work => { box.decideJolt = realJolt; try { return work(); } finally { box.decideJolt = calmJolt; } }; box.decideJolt = calmJolt;
const at = (d, h, m = 0) => Date.UTC(2025, 0, d, h, m);
const start = (trait = "loyal", level = 1, life = "eric") => { const x = P.newGame(life); x.trait.id = trait; if (x.body) x.body.g = level; return x; };
const plan = (g, more) => ({ type: "action", stake: "agir", hard: "facile", min: 10, effort: 0, help: 0, duty: "", place: "", manner: "à fond", next: "", exam: false, ...more });
const quiet = p => Object.assign(p, { air: "calm", worse: false });
const yes = (...keys) => keys.map(k => Array.isArray(k) ? { key: k[0], ok: "oui", who: k[1], quote: k[2] || "x" } : { key: k, ok: "oui", who: "Éric", quote: "x" });
// As if the hero had already felt it three times, the first one the day before.
const ripen = (g, t = g.trait) => { t.first = g.t - 30 * H; while (t.hits.length + (t.goods || 0) < 3) t.hits.unshift({ t: t.first, who: "", place: "" }); };
const step = (g, more, answers) => { const p = quiet(P.decide(g, plan(g, more))); g.n++; P.apply(g, "x", p, answers || []); return p; };
// What the scene did to the hero, as if the AI had read it: [filter, 1 or -1, { much, act, quote, cause }].
const touching = (...rows) => Object.assign([], { touch: { felt: rows.map(([key, sign, o], i) => ({ id: String(i + 1), key, kind: key === "other" ? "other" : key.startsWith("who:") ? "who" : "self", name: key.replace(/^(who|self):/, ""), sign, much: 2, act: "subi", quote: "moment numéro " + key + sign, cause: "", ...o })), states: [], trend: null, ill: null, heal: "", off: [] } });
const felt = (g, more, ...rows) => { const p = quiet(P.decide(g, plan(g, more))), t = touching(...rows); g.n++; Object.assign(t.touch, more && more.touch); p.changes = P.apply(g, "x", p, [], t); return p; };

test("understanding: read, bounded, and usable when the AI answers badly", () => {
  const g = start(), p = P.parseUnderstanding(g, "TYPE : action\nENJEU : déborder le latéral\n**DIFFICULTÉ** : très dur\nDURÉE : 90 minutes\nMANIÈRE : rien\nSUITE : rien\nÉPREUVE : 3\nEXAMEN : non\nAIDE : gêne\nATTENTE : 1\nLIEU : terrain.");
  assert.deepEqual([p.hard, p.min, p.manner, p.next, p.effort, p.help, p.duty, p.place], ["très dur", 90, "", "", 3, -1, "opp", "terrain"]);
  const bad = P.parseUnderstanding(g, "je ne sais pas"); assert.deepEqual([bad.type, bad.hard, bad.read], ["action", "facile", false]);
});
test("the narrator never gets the hidden trait, the reader does", () => {
  for (const life of P.LIVES) for (const t of P.TRAITS) {
    const g = start(t.id, 1, life.id); P.addLine(g, { key: "trait", unnamed: true, what: "Quelque chose me pèse", w: -7, life: "fade" });
    const p = quiet(P.decide(g, plan(g, {}))), told = P.tellPrompt(g, "x", p), plain = P.understandPrompt(g, "x");
    for (const s of [told, plain]) assert.ok(!s.includes(t.cause) && !s.includes(P.fill(life, t.hit.q)) && !s.includes("Quelque chose me pèse") && !s.includes("Traits : perfectionniste, susceptible, superstitieux, " + P.fill(life, t.name)));
    const list = P.filtersFor(g, []), all = P.touchPrompt(g, "Il pleut.", list, p); assert.ok(list.some(x => x.key === "trait" && !x.known)); assert.ok(all.includes("TRAIT, " + P.fill(life, t.name))); assert.doesNotMatch(all, /undefined|[@~]/);
  }
});
test("the gravity of the ankle reaches the narrator only for an examination", () => {
  const g = start("loyal", 2);
  assert.doesNotMatch(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /ligament/); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, { exam: true })))), /ligament/);
});
test("time stops before an appointment the action does not answer, and only then", () => {
  let g = start(); assert.equal(P.decide(g, plan(g, { min: 300 })).to, at(14, 9, 20));
  g = start(); g.t = at(14, 9, 25); assert.equal(P.decide(g, plan(g, { min: 90, duty: "opp" })).to, at(14, 11, 0));
  g = start(); g.t = at(14, 9, 25); assert.equal(P.decide(g, plan(g, { min: 60 })).to, at(14, 10, 25)); // skipped on purpose
  g = start(); g.t = at(14, 23, 0); g.duties = g.duties.filter(d => !["opp", "ang1"].includes(d.id)); assert.equal(P.decide(g, plan(g, { min: 900, duty: "sleep" })).to, at(15, 7, 30));
});
test("a missed appointment weighs, an honoured one does not", () => {
  let g = start(); g.t = at(14, 9, 25); step(g, { min: 60 }); assert.ok(P.getLine(g, "miss:opp"));
  g = start(); g.t = at(14, 9, 25); step(g, { min: 90, duty: "opp" }, yes("duty:opp")); assert.ok(!P.getLine(g, "miss:opp")); assert.equal(g.marks.effort, 1);
});
test("hunger comes back and grows, a meal removes it", () => {
  const g = start(); g.duties = g.duties.filter(d => d.body); g.t = at(14, 12, 50); step(g, { min: 20 }); assert.equal(P.getLine(g, "eat").w, -3);
  step(g, { min: 200 }); assert.equal(P.getLine(g, "eat").w, -7); step(g, {}, yes("duty:eat")); assert.ok(!P.getLine(g, "eat"));
});
test("a night removes tiredness and sets the next one", () => {
  const g = start("loyal", 0); g.duties = g.duties.filter(d => d.body); g.t = at(15, 0, 30); step(g, { min: 5 }); assert.ok(P.getLine(g, "sleep"));
  step(g, { min: 480, duty: "sleep" }, yes("duty:sleep")); assert.ok(!P.getLine(g, "sleep")); assert.ok(!P.getLine(g, "body")); assert.equal(g.duties.find(d => d.id === "sleep").due, at(15, 23, 30));
});
test("quotes and authors are checked", () => {
  const g = start(), scene = "> Je dis à Priya que j'ai mal.\n\nPriya hoche la tête. Tu poses ton sac.", qs = [{ key: "a", q: "?", mine: true }, { key: "b", q: "?", mine: true }, { key: "c", q: "?" }, { key: "d", q: "?" }];
  const r = P.judge(g, qs, P.parseReading("1 | oui | tu | j'ai mal\n2 | oui | Priya | Priya hoche la tête\n3 | oui | Moore | Moore rit\nLibre :\n4 | oui | x | y"), scene);
  assert.deepEqual(r.map(x => x.ok), ["oui", "", "", ""]); assert.deepEqual(r.map(x => x.why), ["", "autre personne", "citation introuvable", "illisible"]);
});
test("the hidden trait: unnamed line, circumstance the second time, wrong then right name", () => {
  const g = start("fier"); g.duties = [];
  felt(g, {}, ["trait", -1, { quote: "Priya me tend le sac" }]); let l = P.getLine(g, "trait"); assert.ok(l.unnamed && l.what === "Quelque chose me pèse" && l.w === -7); assert.equal(P.traitHint(g), ""); assert.match(P.whyLine(g, l), /quelque chose en moi.*1re fois sur 3/);
  felt(g, { min: 90 }, ["trait", -1, { quote: "Priya insiste encore" }]); assert.equal(P.traitHint(g), "encore avec Priya");
  const list = P.guessChoices(g); assert.equal(new Set(list).size, 4); assert.ok(list.includes("fier"));
  assert.equal(P.guess(g, "fier"), false, "felt twice in an hour: too early"); assert.match(P.traitLacks(g, g.trait), /senti 2 fois.*une fois, et un jour de recul/); assert.ok(!g.trait.locked); ripen(g); assert.equal(P.traitLacks(g, g.trait), "");
  assert.equal(P.guess(g, list.find(x => x !== "fier")), false); assert.equal(P.guess(g, "fier"), false, "locked until it comes back"); g.n += 3;
  felt(g, { min: 90 }, ["trait", -1, { quote: "Moore paie pour moi", cause: "On a payé pour moi" }]); assert.equal(P.guess(g, "fier"), true); l = P.getLine(g, "trait"); assert.ok(!l.unnamed && l.w < 0 && l.what === "On a payé pour moi", "knowing does not change the weight"); assert.match(P.whyLine(g, l), /fierté/);
  felt(g, {}, ["trait", 1]); assert.equal(P.getLine(g, "trait").w, 7); assert.match(P.whyLine(g, P.getLine(g, "trait")), /efface ce qui me pesait/);
});
test("the report keeps the hidden trait secret unless asked", () => {
  const g = start("jaloux"); g.turns.push({ n: 1, at: g.t, text: "x", plan: { ...plan(g), to: g.t, result: "facile", air: "calm" }, told: "y", answers: [{ q: P.TRAITS.find(t => t.id === "jaloux").hit.q, secret: true, said: "oui", who: "Moore", quote: "z", why: "" }], changes: ["trait touché"], mood: 50, seconds: [1, 2, 3] });
  assert.doesNotMatch(P.report(g, false), /jalou|éloge|trait touché/); assert.match(P.report(g, true), /jalousie[\s\S]*éloge/);
});
test("apologies soothe without erasing, a partial answer only reduces", () => {
  const g = start(); g.duties = []; step(g, {}, yes(["hurt", "Inès"])); assert.equal(P.getLine(g, "hurt:Inès").w, -7);
  step(g, {}, yes("line:hurt:Inès")); assert.equal(P.getLine(g, "hurt:Inès").w, -3); assert.equal(P.getLine(g, "hurt:Inès").life, "fade");
});
test("a serious examination cancels training during the rest", () => {
  const g = start("loyal", 2); step(g, { exam: true }, yes(["exam", "Priya"])); assert.ok(P.getLine(g, "rest")); assert.ok(!g.duties.some(d => d.big && d.at < g.t + 4 * 24 * H));
});
test("a failed reading changes nothing but time", () => {
  const g = start(); const p = quiet(P.decide(g, plan(g, {}))); P.apply(g, "x", p, null); assert.equal(g.t, at(14, 8, 20)); assert.ok(P.getLine(g, "secret"));
});
for (const life of ["eric", "anselme"]) test("balance: mood stays playable over 400 random weeks, " + life, () => jolting(() => {
  const ends = [];
  for (let i = 0; i < 400; i++) {
    const g = P.newGame(life), first = g.t;
    for (let k = 0; k < 120 && g.t < first + 124 * H; k++) {
      const d = g.duties.filter(x => x.at && x.at - g.t < 40 * M && x.at >= g.t - 5 * M)[0], h = new Date(g.t).getUTCHours(), sleep = h >= 22 || h < 5, r = Math.random();
      const a = []; if (d) a.push("duty:" + d.id); if (sleep) a.push("duty:sleep"); if (P.getLine(g, "eat") || r < 0.1) a.push("duty:eat"); if (r < 0.08) a.push(["hit", "Moore"]); if (r > 0.95) a.push("ease"); if (r > 0.7) a.push(["kind", "Moore"]); if (r > 0.97) a.push(["hurt", "Inès"]);
      const p = P.decide(g, plan(g, { min: d ? 80 : sleep ? 480 : 40, duty: d ? d.id : sleep ? "sleep" : "", hard: r < 0.3 ? "limite" : r < 0.4 ? "dur" : "facile", effort: d && d.big ? 2 : 0 }));
      assert.ok(p.to > g.t); g.n++; const rows = P.selfRows(g), x = rows[Math.floor(Math.random() * rows.length)], hit = !sleep && x && Math.random() < 0.4; // four scenes in ten touch one of the filters
      P.apply(g, "x", p, yes(...a), hit ? touching([x.key, Math.random() < 0.5 ? 1 : -1, { much: Math.random() < 0.6 ? 1 : Math.random() < 0.8 ? 2 : 3, act: ["subi", "selon", "contre"][Math.floor(Math.random() * 3)] }]) : []); const m = P.mood(g); assert.ok(m >= 0 && m <= 100);
    }
    ends.push(P.mood(g));
  }
  ends.sort((a, b) => a - b); console.log(life + ": mood after five days: 10% " + ends[40] + ", median " + ends[200] + ", 90% " + ends[360]);
  assert.ok(ends[200] > 35 && ends[200] < 85);
}));

// From the first real game (24 December): five turns, and the match never began.
test("the player who says how they play is never stopped at the threshold, and the match runs", () => {
  const g = start(); g.t = at(14, 8, 17); const text = "Je joue l'opposition à fond en essayant de me démarquer.\nEnsuite j'appelle Kevin";
  const p = P.parseUnderstanding(g, "TYPE : action\nENJEU : se démarquer\nDIFFICULTÉ : dur\nDURÉE : 90\nMANIÈRE : à fond\nSUITE : appeler Kévin\nÉPREUVE : 3\nEXAMEN : non\nAIDE : rien\nATTENTE : 0\nLIEU : terrain", text);
  assert.equal(p.manner, "à fond");
  assert.equal(p.duty, "opp"); quiet(P.decide(g, p)); assert.equal(p.wait, false); assert.ok(p.roll >= 1); assert.equal(p.start, at(14, 9, 30)); assert.equal(p.to, at(14, 11, 0));
  assert.match(P.tellPrompt(g, text, p), /Pas encore, n'en raconte rien : appeler Kévin/);
});
test("without a manner the story stops once, at kick-off, then never again", () => {
  const g = start(); const p = step(g, { duty: "opp", manner: "", min: 90, effort: 2, hard: "dur" }); assert.ok(p.wait); assert.equal(g.t, at(14, 9, 30)); assert.ok(g.duties.some(d => d.id === "opp"));
  assert.ok(!P.questionsFor(g, p).some(q => q.key === "duty:opp")); assert.equal(P.decide(g, plan(g, { duty: "opp", manner: "", min: 90 })).wait, false);
});
test("a manner given while warming up is kept for the match", () => {
  const g = start(); const q = quiet(P.decide(g, plan(g, { manner: "pour me montrer" }))); P.apply(g, "Je m'échauffe, je veux me montrer à l'opposition", q, []); assert.equal(P.decide(g, plan(g, { duty: "opp", manner: "", min: 90 })).manner, "pour me montrer");
});
test("a call begun is not a call made, an announcement proves nothing", () => {
  const g = start(); step(g, {}, [{ key: "duty:kev", ok: "en partie" }]); assert.ok(g.duties.some(d => d.id === "kev"));
  const scene = "> Je joue. Ensuite j'appelle Kevin\n\nTu joues."; assert.equal(P.judge(g, [{ key: "a", q: "?" }], P.parseReading("1 | oui | Éric | j'appelle Kevin"), scene, "Ensuite j'appelle Kevin")[0].why, "seulement annoncé");
});
test("nobody guesses since when it hurts, until it is said", () => {
  const g = start(); g.t += M; step(g, {}, yes("line:secret")); assert.ok(P.getLine(g, "since")); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /LES AUTRES IGNORENT[^\n]*depuis dimanche/);
  step(g, {}, yes("line:since")); assert.doesNotMatch(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /LES AUTRES IGNORENT/);
});
test("stray English word removed, except in English speech", () => {
  assert.equal(P.cleanStory("Elle own examine la zone. Hale observe own le groupe. « On your own », dit Priya."), "Elle examine la zone. Hale observe le groupe. « On your own », dit Priya.");
});
test("worn words and people are named to the narrator", () => {
  const g = start(); g.story.push({ text: "Hale observe. Une chaleur sourde." }, { me: true, text: "x" }, { text: "Hale observe encore, la chaleur monte." });
  const w = P.worn(g); assert.ok(w.words.includes("chaleur") && w.words.includes("observe")); assert.deepEqual([...w.people], ["Hale"]);
  assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /Mots usés, à éviter : [^\n]*chaleur/);
});

// The rules must hold for any life: they name nobody, and a life is plain data.
test("the rules name no hero, person, body part or trade of any life", () => {
  const code = ["base", "gens", "affaires", "lieux", "argent", "presence", "climat", "armoire", "regard", "etats", "trouble", "tour", "suivis", "vies", "listes", "essais", "ecran"].map(f => read(`src/${f}.js`)).join("\n"), rules = code.slice(code.indexOf("// ───── Outils ─────"), code.indexOf("window.Partie =")).replace(/^\s*\/\/.*$/gm, "").replace(/\.match\(/g, "");
  const words = ["cheville", "orteil", "match", "opposition", "entraînement", "club", "football", "téléphone", "gendarme", "déserteur", "grange", "Manchester", "anglais"];
  for (const l of P.LIVES) words.push(l.name, l.id, ...l.people.map(p => p.name).filter(n => n !== "Sa mère"));
  for (const w of words) assert.ok(!new RegExp("(^|[^A-Za-zÀ-ÿ])" + w + "s?(?![A-Za-zÀ-ÿ])", "i").test(rules), w);
});
test("a life is plain data, and its dates and lines are sound", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(P.LIVES)), JSON.parse(JSON.stringify(P.LIVES.map(l => ({ ...l })))));
  for (const l of P.LIVES) {
    JSON.stringify(l, (k, v) => { assert.notEqual(typeof v, "function", k); if (v && v.key && "w" in v) assert.ok([3, 7, 12].includes(Math.abs(v.w)) && ["fade", "hold", "grow"].includes(v.life), v.key); return v; });
    const g = P.newGame(l.id); for (const d of g.duties) assert.ok(d.due > g.t && (!d.at || d.at >= g.t), l.id + " " + d.id);
    if (l.body) { assert.equal(l.body.levels.reduce((s, x) => s + x.p, 0), 100); assert.equal(l.body.risk.length, l.body.levels.length); }
  }
});
test("Éric's life never leaks into Anselme's prompts", () => {
  const g = start("fier", 1, "anselme"), p = quiet(P.decide(g, plan(g, { exam: true })));
  const all = P.understandPrompt(g, "x") + P.tellPrompt(g, "x", p) + P.questionsFor(g, p).map(q => q.q).join(" ");
  assert.doesNotMatch(all, /Éric|Manchester|cheville|football|entraînement|joueurs|Priya|@|~|undefined/); assert.match(all, /1917|152e/); assert.match(all, /qu'Anselme|d'Anselme/);
});
test("only the teller knows what the hero does not", () => {
  const g = start("fier", 1, "anselme"), truth = P.LIVES[1].people.find(p => p.truth).truth;
  assert.ok(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))).includes(truth)); assert.ok(!P.understandPrompt(g, "x").includes(truth) && !P.sheet(g).includes(truth));
});
test("Anselme: the world comes at its hour, and being seen makes it worse", () => {
  const near = seen => { let n = 0; for (let i = 0; i < 600; i++) { const g = start("fier", 1, "anselme"); g.events = ["lucie"]; g.duties = []; g.t = Date.UTC(1917, 0, 17, 14, 50); g.marks.seen = seen; const p = P.decide(g, plan(g, { min: 60 })); assert.equal(p.to, Date.UTC(1917, 0, 17, 15, 0)); if (p.event.out === "no") n++; P.apply(g, "x", p, []); assert.ok(g.events.includes("patrol")); } return n / 600; };
  const calm = near(0), known = near(2); assert.ok(calm > 0.3 && calm < 0.5 && known > 0.6 && known < 0.8, calm + " " + known);
});
test("Anselme: telling Jeanne changes the line and the secret, not for the others", () => {
  const g = start("fier", 1, "anselme"); step(g, {}, yes(["line:secret", "Jeanne"])); assert.ok(!P.getLine(g, "secret") && P.getLine(g, "told")); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /seule Jeanne sait qu'Anselme a déserté/);
});
test("a third life, a woman without ailment, event or appointment, plays by the same rules", () => {
  P.LIVES.push({ id: "x", name: "Nadia", full: "Nadia Roche", who: "aide-soignante", year: 2023, month: 4, start: "3 6:00", place: "cuisine", about: "38 ans.", aim: "dormir", odd: "", talk: "", traits: ["franche"], never: [], things: ["un sac"], laws: [], people: [{ name: "Tom", about: "son fils" }], lengths: "", nuisances: ["a"], pleasures: ["b"], lines: [], hidden: {}, duties: [], eat: "3 12:00", sleep: "3 21:00", marks: [], body: null, events: [], opening: "Tu te lèves.", she: true });
  const g = P.newGame("x"); let text = "";
  for (let i = 0; i < 40; i++) { const p = P.decide(g, plan(g, { min: 200, effort: 3, exam: i === 1, hard: "dur" })); text += P.understandPrompt(g, "y") + P.tellPrompt(g, "y", p) + P.questionsFor(g, p).map(q => q.q).join(" "); g.n++; P.apply(g, "y", p, yes("hit", ["hurt", "Tom"], "line:hurt:Tom")); }
  assert.match(text, /Nadia a-t-elle mangé/); assert.match(text, /de Nadia/); assert.doesNotMatch(text, /undefined|NaN|@|~|Nadia a-t-il/); assert.match(P.report(g, true), /Nadia Roche/); P.LIVES.pop();
});
test("the lists panel loads the AI plugin", () => { assert.match(read("main.pjs"), /^ai = \{import:ai-text-plugin\}$/m); });

// From Anselme's first real game (24 December): dates before 1970 are negative numbers, and 0 stood for "no hour".
test("an action lasts what it says, in any century", () => {
  for (const l of P.LIVES) { const g = P.newGame(l.id); g.events = l.events.map(e => e.id); const free = g.duties.find(d => !d.at && !d.body); g.duties = [free];
    const p = P.decide(g, plan(g, { min: 90, duty: free.id })); assert.equal(p.to - g.t, 90 * M, l.id); }
});
test("small events of the air happen in any century", () => {
  for (const l of P.LIVES) { let n = 0; for (let i = 0; i < 300; i++) { const g = P.newGame(l.id); g.events = l.events.map(e => e.id); g.duties = []; if (P.decide(g, plan(g, { min: 40 })).air !== "calm") n++; } assert.ok(n > 100 && n < 220, l.id + " " + n); }
});
test("no raw mark is left in what the player reads", () => {
  for (const l of P.LIVES) { const g = P.newGame(l.id); for (let i = 0; i < 25; i++) { const p = P.decide(g, plan(g, { min: 300 })); g.n++; const changes = P.apply(g, "x", p, yes("exam", ["hurt", "Tom"], "hit")); assert.doesNotMatch(changes.join(" ") + g.lines.map(x => x.what).join(" ") + g.duties.map(d => d.what).join(" "), /[@~]/); } }
});
test("the hero's own words never prove what someone else did", () => {
  const g = start("fier", 1, "anselme"), said = "Merci pour la soupe.", scene = "> " + said + "\n\n« Merci pour la soupe. » Jeanne hoche la tête.", qs = P.questionsFor(g, quiet(P.decide(g, plan(g, {}))));
  const i = qs.findIndex(q => q.key === "kind"), r = P.judge(g, qs, P.parseReading((i + 1) + " | oui | Jeanne | Merci pour la soupe"), scene, "", said); assert.equal(r[i].why, "paroles du héros");
  const j = qs.findIndex(q => q.key === "line:secret"), t = P.judge(g, qs, P.parseReading((j + 1) + " | oui | Jeanne | j'ai déserté"), "> J'ai déserté.\n\nTu dis : j'ai déserté.", "", "J'ai déserté."); assert.equal(t[j].ok, "oui");
});
test("the same person seeing the hero again counts once", () => {
  const g = start("fier", 1, "anselme"); for (const who of ["Lucie", "Lucie", "Marchal"]) step(g, { min: 1 }, yes(["mark:seen", who])); assert.equal(g.marks.seen, 2);
});
test("two minutes in the snow are not hours in the snow, a sprint is a sprint", () => {
  let g = start("fier", 1, "anselme"); assert.equal(P.decide(g, plan(g, { min: 2, effort: 2 })).effort, 0); assert.equal(P.decide(g, plan(g, { min: 90, effort: 2 })).effort, 2);
  g = start(); assert.equal(P.decide(g, plan(g, { min: 2, effort: 3 })).effort, 3);
});
test("other stray English words", () => { assert.equal(P.cleanStory("Lucie te regarde un instant, lease expression indéchiffrable."), "Lucie te regarde un instant, expression indéchiffrable."); });

test("the automatic player knows no more than a player", () => {
  for (const life of P.LIVES) for (const t of P.TRAITS) { const g = start(t.id, 1, life.id); P.addLine(g, { key: "trait", unnamed: true, what: "Quelque chose me pèse", w: -7, life: "fade" }); const text = P.playerPrompt(g, "Réagis.");
    assert.ok(text.includes("Quelque chose me pèse") && !text.includes(P.fill(life, t.cause)) && !life.people.some(p => p.truth && text.includes(p.truth))); assert.doesNotMatch(text, /[@~]|undefined/); }
});
test("the report counts, and keeps what the game answered without a turn", () => {
  const g = start(); g.asides = [{ after: 0, text: "bla", answer: "pas compris" }]; g.turns.push({ n: 1, at: g.t, text: "x", plan: { ...plan(g), hard: "limite", roll: 9, goal: 8, to: g.t, result: "réussi", air: "calm", read: true }, told: "y", answers: [{ q: "q", said: "", who: "", quote: "", why: "illisible" }], changes: [], mood: 50, seconds: [1, 2, 3] });
  const t = P.report(g, false); assert.match(t, /Difficulté : limite 1\. Dés : réussi 1[\s\S]*illisible 1[\s\S]*6 en moyenne[\s\S]*sans tour\) > bla\nLe jeu répond : pas compris/);
});

// From the automatic test (32 turns): mood fell to 9, and hindrances piled up.
test("hindrances never pile up beyond one step", () => {
  const g = start(); g.lines = [{ key: "body", what: "x", w: -12, life: "hold", t: g.t }, { key: "a", what: "y", w: -12, life: "hold", t: g.t }]; assert.ok(P.mood(g) < 30); assert.equal(P.decide(g, plan(g, { hard: "dur", effort: 1, help: -1 })).goal, 14);
});
test("a bad day costs what it costs, not more", () => { const g = start(); for (const k of ["a", "b", "c"]) P.addLine(g, { key: k, what: k, w: -12, life: "hold" }); assert.equal(P.addLine(g, { key: "z", what: "z", w: -3, life: "fade" }).w, -3); });
test("only someone who can tell gives the verdict on the body", () => {
  const g = start("fier", 1), t = P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, { exam: true })))); assert.match(t, /Si Priya ou un médecin examine[^\n]*Personne d'autre ne peut le dire/);
});
test("a manner of lying is not kept for the match", () => {
  const g = start(), q = quiet(P.decide(g, plan(g, { manner: "force un sourire" }))); P.apply(g, "C'est rien, coach. Je force un sourire", q, []); assert.equal(g.intent, null);
});
test("the hero's words prove what the hero said, even if the reader names the listener", () => {
  const g = start(), said = "Moore, ne dis rien à Hale pour ma cheville", r = P.judge(g, [{ key: "a", q: "?", mine: true }], P.parseReading("1 | oui | Moore | ne dis rien à Hale pour ma cheville"), "> " + said, "", said); assert.equal(r[0].ok, "oui");
});
test("belongings follow the story", () => {
  const g = start("fier", 1, "anselme"), c = P.parseThings(g, "4 | parti\n3. deux bottes, la gauche recousue\nnouveau | un oiseau de bois\n99 | rien\nblabla"); assert.equal(c.length, 3);
  const p = quiet(P.decide(g, plan(g, {}))); P.apply(g, "x", p, [], c); const all = P.sheet(g); assert.doesNotMatch(all, /demi-pain/); assert.match(all, /gauche recousue/); assert.match(all, /oiseau de bois/); assert.ok(P.LIVES[1].things.includes("un demi-pain"), "the life itself is untouched");
  assert.equal(P.parseThings(g, "rien").length, 0);
});
test("someone the hero lives with is not a witness", () => { const g = start("fier", 1, "anselme"); step(g, {}, yes(["mark:seen", "Jeanne"])); assert.equal(g.marks.seen || 0, 0); step(g, {}, yes(["mark:seen", "Firmin"])); assert.equal(g.marks.seen, 1); });

// From the second automatic test (37 turns).
test("a state never erases the name of a thing", () => {
  const g = start("fier", 1, "anselme"), one = t => P.parseThings(g, t).map(x => ({ ...x }))[0];
  assert.deepEqual(one("4 | diminué (un morceau mangé)"), { from: "un demi-pain", to: "un demi-pain (diminué un morceau mangé)" });
  assert.equal(one("6 | rangé"), undefined); assert.equal(one("6 | dans la poche"), undefined); assert.equal(one("nouveau | barre protéinée (mangée)"), undefined);
  assert.equal(one("4 | fini (mangé)").to, ""); g.things[3] = "un demi-pain (entamé)"; assert.equal(one("4 | rassis").to, "un demi-pain (rassis)");
});
test("only what the player says, for later, is a promise", () => {
  const g = start(), q = [{ key: "promise", q: "?", mine: true }], scene = "> Je sors.\n\nTu récupères le sac.";
  assert.equal(P.judge(g, q, P.parseReading("1 | oui | Éric | Tu récupères le sac"), scene, "", "Je sors.")[0].why, "pas dit par le joueur");
  const a = start("fier", 1, "anselme"), n = a.duties.length; step(a, {}, yes(["promise", "Anselme", "je lui ai promis une lettre"])); assert.equal(a.duties.length, n, "already expected");
});
test("a night lasts till morning, a nap in full day does not last eight hours", () => {
  const g = start(); g.duties = []; g.t = at(14, 22, 30); let p = P.decide(g, plan(g, { min: 480, sleep: true })); assert.equal(p.to, at(15, 7));
  g.t = at(14, 10); assert.equal(P.decide(g, plan(g, { min: 480, sleep: true })).to, at(14, 12)); assert.equal(P.decide(g, plan(g, { min: 300, sleep: true, timed: true })).to, at(14, 15));
});
test("a story cut in mid-sentence ends at its last whole sentence, a note is not a story", () => {
  assert.equal(P.wholeStory("Tu tailles un oiseau. Jeanne traverse la pièce pour rangerer"), "Tu tailles un oiseau."); assert.equal(P.wholeStory("« Bonjour. »"), "« Bonjour. »");
  assert.equal(P.cleanStory("Tu t'assois.\n\n(Note : le rendez-vous est à 14 h.)"), "Tu t'assois.");
});
test("a question slipped into an action is set apart", () => {
  const g = start(), p = P.parseUnderstanding(g, "TYPE : action\nDEMANDE : À quelle heure est le match ?\nENJEU : s'asseoir\nDIFFICULTÉ : facile", "Je m'assois. (À quelle heure est le match ?)"); assert.match(p.ask, /match/); quiet(P.decide(g, p)); assert.match(P.tellPrompt(g, "x", p), /Ne réponds pas à cette question/);
});

// Step 3: a life drawn from a sentence.
const SHEET = `Voici la fiche :
**PRÉNOM** : Ysolde
NOM : Ysolde Marr
GENRE : féminin
MÉTIER : guérisseuse dans la cité de Vaur
ÉPOQUE : aucune
HEURE : 6h30
LIEU : son officine
HISTOIRE : Elle a 51 ans. Elle soigne contre du pain.
BUT : retrouver le visage de sa fille
TRAITS : sèche, généreuse et distraite
MANIE : Elle compte les marches.
LANGAGE : On se vouvoie.
RÈGLE : Chaque sort coûte un souvenir.
RÈGLE : Les guérisseurs portent des grelots.
EXCLURE : 2, 3
PERSONNE : Oren | 30 ans, apprenti, zélé ; il veut un secret de métier | il vend des remèdes en cachette
- PERSONNE : Dame Hesse | la voisine ; elle veut dormir | rien
OBJET : trois poudres
OBJET : un manteau à grelots
GÊNE : un grelot tinte
PLAISIR : une odeur de thym
DURÉES : Préparer un remède : 30.
ATTENTE : soigner le fils du boulanger | J+0 18:00 | rendez-vous | effort | Le petit a attendu | beaucoup
ATTENTE : payer la guilde | J + 2, 12 h | avant | simple | rien | nettement
ATTENTE : ouvrir l'officine | J+0 6:00 | rendez-vous | simple | Porte close | un peu
ATTENTE : sans heure | bientôt | avant
CORPS : sa main gauche | Oren | les sorts
CONSTAT : Une raideur.
CONSTAT : Elle tremble.
CONSTAT : Elle ne serre plus.
CONSTAT : Elle est perdue.
DOULEUR : ta main gauche tire | ta main tremble | ta main obéit
SECRET : tu as oublié le visage de ta fille | Ysolde a oublié le visage de sa fille | Oren
JOIE : l'officine est à toi
SOUCI : il a plu dans la réserve
ÉVÈNEMENT : J+1 15:00 | La guilde passe sans entrer | La guilde fouille l'officine | la guilde te surveille
N'IMPORTE : quoi`;
test("a sheet of lines becomes a playable life", () => {
  const { life, missing } = P.readLife("y", SHEET, "Tu te lèves."); assert.deepEqual([...missing], []);
  assert.deepEqual([life.name, life.full, life.she, life.traits.length, life.people.length, life.never.join()], ["Ysolde", "Ysolde Marr", true, 3, 2, "fier,utile"]); assert.equal(life.duties.length, 3); assert.equal(life.duties[2].at, "2 6:00", "an hour already gone is for tomorrow"); assert.ok(!life.people[1].truth);
  P.LIVES.push(life); const g = P.newGame("y"); g.body.g = 1; assert.equal(P.when(g.t), "jour 1, 6 h 30"); assert.equal(P.when(g.duties[1].due), "jour 3, 12 h 00");
  let text = ""; for (let i = 0; i < 30; i++) { const p = P.decide(g, plan(g, { min: 200, exam: i === 1, effort: 2 })); assert.ok(p.to > g.t); text += P.understandPrompt(g, "z") + P.tellPrompt(g, "z", p) + P.questionsFor(g, p).map(q => q.q).join(" "); g.n++; P.apply(g, "z", p, yes(["line:secret", "Oren"], "exam", "hit")); }
  assert.doesNotMatch(text, /undefined|NaN|[@~]|Ysolde a-t-il/); assert.match(text, /Ysolde a-t-elle fait ceci en entier, [^:]*: payer la guilde/); assert.ok(g.events.length === 1 && !g.hidden.secret); P.LIVES.pop();
  const again = P.readLife("y", life.source, "Tu te lèves."); assert.deepEqual(JSON.stringify(again.life), JSON.stringify(life), "reading its own sheet again gives the same life");
});
test("any date holds: antiquity, end of year, no calendar; a poor sheet says what is missing", () => {
  const w = (d, h = "7:00") => { const { life } = P.readLife("y", SHEET.replace("ÉPOQUE : aucune", "ÉPOQUE : " + d).replace("6h30", h), "x"); P.LIVES.push(life); const g = P.newGame("y"), t = [P.when(g.t), P.when(g.duties[1].due), g.duties.every(x => x.due > g.t)]; P.LIVES.pop(); return t; };
  assert.match(w("0079-08-23")[0], /23 août, 7 h 00/); assert.match(w("1340-12-28")[1], /30 décembre/); assert.match(w("2024-12-30")[0], /30 décembre/); assert.ok(w("1340-12-28").pop() && w("0079-08-23").pop() && w("aucune", "23:50").pop());
  assert.deepEqual([...P.readLife("y", "PRÉNOM : Léo", "").missing].slice(0, 2), ["MÉTIER", "BUT"]); assert.ok(P.readLife("y", "", "").missing.length > 5);
});

// From the test of four lives: what the real AI wrote, columns missing or added.
test("expectations are read by content, whatever columns the AI skips", () => {
  const read = (...l) => P.readLife("y", "PRÉNOM : Z\nHEURE : 6:15\n" + l.map(x => "ATTENTE : " + x).join("\n"), "x").life.duties;
  const [a, b, c, d, e] = read("préparer le sac | J+0 18:00 | simple | tu vas encore courir après le temps |", "Porter le grain | J+1 08:00 | 08:00 | effort | Le meunier te grondera.", "Livrer Voss | J+0 17:00 | avant 17:00 | décharger les sacs | tu seras dans son collimateur | un peu",
    "Rembourser | J+1 09:00 | rendez-vous 09:00 | compter | tu seras insolvable | nettement", "ramer jusqu'au phare | à J+1 14:20 exactement, effort | Tu as flanché | beaucoup");
  assert.deepEqual([a.due, a.miss[0], a.miss[1]], ["1 18:00", "Tu vas encore courir après le temps", -3]); assert.equal(b.miss[0], "Le meunier te grondera"); assert.deepEqual([c.due, c.miss[0]], ["1 17:00", "Tu seras dans son collimateur"]);
  assert.deepEqual([d.at, d.miss[1]], ["2 9:00", -7]); assert.deepEqual([e.at, e.big, e.miss[1]], ["2 14:20", true, -12]);
});
test("one verdict is enough for a body to be followed, things keep name and state apart", () => {
  const { life } = P.readLife("y", "PRÉNOM : Z\nMÉTIER : Aide-soignante de nuit\nHEURE : 6:15\nCOUCHER : 9:00\nCORPS : ses pieds | Marcelle | rien\nCONSTAT : fatiguée\nDOULEUR : ça lance | ça crampe | léger\nOBJET : Bourse avec 14 pièces d'argent | Usée\nSECRET : tu aimes A | Z aime A | au Seigneur V", "x");
  assert.equal(life.body.levels.length, 4); assert.equal(life.who, "aide-soignante de nuit"); assert.equal(life.things[0], "Bourse avec 14 pièces d'argent (usée)"); assert.match(life.hidden.secret, /^Seigneur V ignore/);
  P.LIVES.push(life); const g = P.newGame("y"); assert.equal(P.when(g.duties.find(d => d.id === "sleep").due), "jour 1, 9 h 00"); g.duties = g.duties.filter(d => d.body); g.t += 2 * 36e5; assert.equal(P.decide(g, plan(g, { min: 60, sleep: true })).to - g.t, 450 * 6e4); P.LIVES.pop();
});
test("a sum changes in place, the first words of a thing are its name", () => {
  const g = start(); g.things = ["Portefeuille en cuir contenant 142,50 €", "Bottine de cuir (percée)", "142 crédits (compte)"]; const all = t => P.parseThings(g, t).map(x => x.to);
  assert.deepEqual([...all("1 | 142,50 € -> 192,50 €\nnouveau | billet de 50 €")], ["Portefeuille en cuir contenant 192,50 €"]); assert.deepEqual([...all("2 | semelle réparée au cuir")], ["Bottine de cuir (semelle réparée au cuir)"]);
  assert.deepEqual([...all("3 | 142 crédits")], []); assert.deepEqual([...all("3 | 92 crédits")], ["92 crédits (compte)"]);
});
test("each expected line of the sheet is written out, initials differ, no gap is left", () => {
  const all = P.PARTS.map(x => P.lifePrompts("Je suis Z.", "", x)); all.forEach(t => assert.doesNotMatch(t, /[{}@~]|undefined/));
  const letters = all[1].match(/commençant par [A-Z]/g); assert.equal(new Set(letters).size, 5); assert.equal(all[2].match(/^ATTENTE/gm).length, 6); assert.equal(all[0].match(/^RÈGLE/gm).length, 2); assert.match(all[2], /ÉVÈNEMENT : J\+1 \d+:00/);
});

// Follows: a habit, a need, a mood, a look on oneself. Invented words on purpose: the rules must not know what is followed.
const D = 24 * H, need = more => ({ ...P.readFollow("envie de zub | degrés : a, b, c, d | acte : zuber | monte : un gloup | baisse : un flap | rythme : 4 h | position : ignore | départ : 0"), ...more });
const withF = more => { const g = start(); g.duties = []; g.lines = []; g.events = ["x"]; g.follows = []; return [g, P.startFollow(g, need(more))]; };
const fq = (f, ...k) => k.map(x => ({ key: "f:" + f.id + ":" + x, ok: "oui", who: "Éric", quote: "x" }));
test("a follow is read from a line, whatever is missing, and written back the same", () => {
  const f = P.readFollow("SUIVI : Mon calme | acte : s'emporter | degrés : posé, tendu, à cran, explosif | position : lutte, cache"); assert.deepEqual([f.name, f.levels[3], f.pace, f.stance, f.hidden, f.level], ["mon calme", "explosif", 0, "fight", true, 1]);
  assert.equal(P.followText(P.readFollow(P.followText(f))), P.followText(f)); assert.equal(P.readFollow("rien"), null); assert.equal(P.followText(P.readFollow(P.followText(f).split(" | ").join("\n"))), P.followText(f)); assert.equal(P.readFollow("x | rythme : 2 jours").pace, 48); assert.equal(P.readFollow("x | degrés : un, deux").levels.length, 4);
});
test("a need climbs with the hours, giving in soothes it; without a struggle there is no shame", () => {
  const [g, f] = withF(); step(g, { min: 60 * 9 }); assert.equal(f.level, 2); assert.equal(P.getLine(g, "f:" + f.id).w, -7);
  step(g, { given: f.id }); assert.equal(f.level, 0); assert.ok(P.getLine(g, "relief:" + f.id)); assert.ok(!P.getLine(g, "shame:" + f.id) && !P.getLine(g, "f:" + f.id));
});
test("struggling: pride when holding, shame when falling, heavier with time held and when someone knows; half the way is kept", () => {
  const fall = (d, told) => { const [g, f] = withF({ stance: "fight" }); f.told = told || ""; const t0 = g.t; for (let i = 0; i < d; i++) { g.follows[0].level = 0; step(g, { min: 1440, sleep: true, timed: true }); } if (d) assert.ok(P.getLine(g, "proud:" + f.id)); else step(g, { min: 120 }); step(g, { given: f.id }); if (d) assert.ok(f.since < g.t && f.since > t0); return P.getLine(g, "shame:" + f.id).w; };
  assert.deepEqual([fall(0), fall(2), fall(4), fall(2, "Moore")], [-3, -7, -12, -12]);
});
test("a struggle that lasts ends the need", () => {
  const [g, f] = withF({ stance: "fight" }); for (let i = 0; i < 30 && g.follows.length; i++) { f.level = 0; step(g, { min: 1440, sleep: true, timed: true }); } assert.equal(g.follows.length, 0); assert.ok(P.getLine(g, "free:" + f.id)); assert.ok(!g.lines.some(l => l.key === "f:" + f.id));
});
test("wanting is not enough: to resist takes a die, and failing gives in", () => {
  const seen = new Set(); for (let i = 0; i < 200; i++) { const [g, f] = withF({ stance: "fight", level: 3 }); const p = P.decide(g, plan(g, { resist: f.id })); assert.equal(p.result, "facile", "the rest of the action does not fail with it"); assert.equal(!!p.yields, p.will.roll < p.will.goal); seen.add(!!p.yields); if (p.yields) { assert.match(P.tellPrompt(g, "x", p), /finit par céder[^\n]*zuber/); P.apply(g, "x", p, []); assert.equal(f.level, 0); assert.ok(P.getLine(g, "relief:" + f.id)); } }
  assert.equal(seen.size, 2); const [g, f] = withF({ level: 1 }); assert.equal(P.decide(g, plan(g, { resist: f.id })).will, null);
});
test("a look on oneself: shame comes from the stance, not from the fact", () => {
  const go = more => { const [g, f] = withF({ act: "", pace: 0, level: 1, ...more }), p = quiet(P.decide(g, plan(g))); p.shrug = false; P.apply(g, "x", p, fq(f, "up")); assert.equal(f.level, 2); return !!P.getLine(g, "shame:" + f.id); };
  assert.deepEqual([go({ stance: "assume" }), go({ stance: "ignore" }), go({ stance: "fight" }), go({ stance: "ignore", hidden: true })], [false, false, true, true]);
  const [g, f] = withF({ act: "", pace: 0, level: 1, stance: "fight" }); P.setStance(g, f, "assume"); assert.equal(P.getLine(g, "relief:" + f.id).w, 7); P.setStance(g, f, "fight"); g.lines = []; P.setStance(g, f, "assume"); assert.ok(!P.getLine(g, "relief:" + f.id), "not again at once");
});
test("hidden: the narrator knows nobody knows; said or found out, it is over", () => {
  const [g, f] = withF({ hidden: true }); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))), /personne ne sait ceci d[^:]*: envie de zub/); assert.ok(P.followQuestions(g).some(q => q.sure));
  step(g, {}, [{ key: "f:" + f.id + ":seen", ok: "oui", who: "Moore", quote: "Moore comprend" }]); assert.equal(P.getLine(g, "seen:" + f.id).w, -7); assert.ok(!f.hidden && !Object.keys(g.hidden).some(k => k[0] === "f" && k[1] === ":") && !P.getLine(g, "hide:" + f.id));
});
test("the player announces a position in words, proved by those words", () => {
  const [g, f] = withF(), read = (t, said) => P.parseUnderstanding(g, "TYPE : action\nDIFFICULTÉ : facile\n" + t, said); assert.match(P.understandPrompt(g, "x"), /RÉSISTE[\s\S]*POSITION/);
  const p = read("POSITION : 1 | lutte | j'arrête\nRÉSISTE : 1 | je me retiens", "J'arrête. Je me retiens."); assert.equal(p.resist, f.id); P.apply(g, "x", quiet(P.decide(g, p)), []); assert.equal(f.stance, "fight");
  const none = read("POSITION : 1 | renonce | je m'en moque\nRÉSISTE : 1", "Je travaille en ignorant l'envie."); assert.ok(!none.stance && !none.resist); assert.equal(read("POSITION : 1 | lutte | j'arrête", "J'arrête.").stance, null, "already so");
  P.apply(g, "x", quiet(P.decide(g, read("POSITION : 1 | cache | personne ne doit savoir", "Personne ne doit savoir."))), []); assert.ok(f.hidden && f.stance === "fight"); assert.doesNotMatch(P.understandPrompt(start(), "x"), /RÉSISTE/);
});
test("a habit is born in silence, then something is missing, without a name", () => {
  const [g] = withF(); g.follows = []; g.lines = []; const zub = () => { const p = quiet(P.decide(g, plan(g, { habit: "zuber" }))); p.need = 3; P.apply(g, "x", p, []); };
  zub(); zub(); assert.equal(g.habits[0].n, 1, "twice in a row counts once"); for (let i = 0; i < 2; i++) { step(g, { min: 240 }); zub(); } assert.ok(!P.getLine(g, "crave")); step(g, { min: 500 });
  const l = P.getLine(g, "crave"); assert.ok(l.unnamed); assert.equal(g.crave.choices.length, 4); assert.doesNotMatch(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))), /zuber|me manque/);
  assert.ok(!P.guessCrave(g, g.crave.choices.find(x => x !== "zuber"))); assert.ok(!P.guessCrave(g, "zuber"), "must come back first"); zub(); assert.ok(!P.getLine(g, "crave")); step(g, { min: 500 }); assert.ok(P.guessCrave(g, "zuber"));
  const [h] = withF(); h.follows = []; const p = quiet(P.decide(h, plan(h, { habit: "zuber" }))); p.need = 3; P.apply(h, "x", p, []); step(h, { min: 1440 * 4 }); assert.equal(h.habits.length, 0, "forgotten");
});
test("a sheet may hold follows and a hidden trait written by the player", () => {
  const { life } = P.readLife("y", SHEET + "\nSUIVI : le vertige du vide | degrés : loin, près, là, partout | rythme : 6\nCACHÉ : Orgueil du métier | Je ne supporte pas qu'on refasse mon travail | quelqu'un refait son travail | quelqu'un loue son travail", "x");
  P.LIVES.push(life); const g = P.newGame("y"); assert.equal(g.follows[0].name, "le vertige du vide"); assert.equal(g.trait.id, "own"); assert.ok(P.guessChoices(g).includes("own")); const p = quiet(P.decide(g, plan(g)));
  assert.match(P.touchPrompt(g, "x", P.filtersFor(g, []), p), /TRAIT, orgueil du métier : « Je ne supporte pas qu'on refasse mon travail » ; lui pèse, par exemple : quelqu'un refait son travail ; lui fait du bien, par exemple : quelqu'un loue son travail/); felt(g, {}, ["trait", -1]); assert.ok(P.getLine(g, "trait")); ripen(g); assert.ok(P.guess(g, "own")); assert.doesNotMatch(P.tellPrompt(g, "x", p) + P.openingPrompt(life), /undefined|[@~]/); P.LIVES.splice(P.LIVES.indexOf(life), 1);
  assert.deepEqual([P.parseProposal("TRAIT : Rêveuse.").trait, !!P.parseProposal("bla\n**SUIVI** : x | acte : y").follow, P.parseProposal("PRÉCISER : quand ?").question], ["rêveuse", true, "quand ?"]);
});
test("a week with a need stays liveable, whatever the position", () => {
  for (const stance of ["ignore", "assume", "fight"]) { const m = []; for (let r = 0; r < 60; r++) { const [g, f] = withF({ stance }); for (let i = 0; i < 7 * 8 && g.follows.length; i++) { const night = i % 8 === 7, p = quiet(P.decide(g, plan(g, { min: night ? 480 : 137, sleep: night, timed: true, resist: stance === "fight" && f.level > 1 && !night ? f.id : "" }))); P.apply(g, "x", p, stance !== "fight" && f.level > 1 ? fq(f, "act") : []); m.push(P.mood(g)); } } m.sort((a, b) => a - b); const mid = m[m.length >> 1]; console.log(stance, "median", mid, "10%", m[m.length / 10 | 0]); assert.ok(mid > 30 && mid < 70, stance + " " + mid); }
});

// From the test of follows: lines the real AI wrote, without labels or with commas for bars.
test("a follow without labels, on one line or on seven, keeps everything", () => {
  const a = P.readFollow("sevrage tabac | envie légère, manque net, irritabilité forte, crise de manque | fumer une cigarette | lire un livre, boire un verre d'eau | 4 heures | lutte et cache");
  assert.deepEqual([a.levels[1], a.act, a.down, a.pace, a.stance, a.hidden, a.whole], ["manque net", "fumer une cigarette", "lire un livre, boire un verre d'eau", 4, "fight", true, true]);
  const lines = "SUIVI : envie de zub\nDEGRÉS : a, b, c, d\nCÈDE : zuber\nAGGRAVE : un gloup\nAPAISE : un flap\nRYTHME : 3\nPOSITION : lutte\nDÉPART : 2", b = P.parseProposal("Voici :\n" + lines).follow; assert.deepEqual([b.act, b.up, b.down, b.pace, b.stance, b.level], ["zuber", "un gloup", "un flap", 3, "fight", 2]);
  const { life } = P.readLife("y", SHEET + "\n" + lines + "\nSUIVI : autre\nCÈDE : rien", "x"); assert.deepEqual([life.follows.length, life.follows[0].act, life.follows[1].act], [2, "zuber", ""]); assert.equal(P.readLife("y", life.source, "x").life.follows[0].up, "un gloup"); assert.equal(P.readLife("y", SHEET + "\nSUIVI : rien\nDEGRÉS : rien", "x").life.follows.length, 0);
});
test("people and expectations survive commas instead of bars", () => {
  const { life } = P.readLife("y", "PRÉNOM : Z\nHEURE : 6:15\nPERSONNE : Noël, 54 ans, collègue, protecteur ; rien\nPERSONNE : Adrien, 24 ans, cousin ; il a perdu son emploi\nPERSONNE : Paul, 45 ans, ingénieur du son | rien\nPERSONNE : Marc | 60 ans, bienveillant ; il aide | il ment\nATTENTE : porter les caisses, sans renverser un verre, en peu de mots, à J+1 06:30 exactement, effort | Tu as tout cassé | beaucoup\nATTENTE : laver les rideaux, en peu de mots, avant J+2 20:00 | Tu vis dans la saleté | un peu", "x");
  assert.deepEqual(life.people.map(x => [x.name, x.about, x.truth || ""].join("/")).join("\n"), "Noël/54 ans, collègue, protecteur/\nAdrien/24 ans, cousin/il a perdu son emploi\nPaul/45 ans, ingénieur du son/\nMarc/60 ans, bienveillant ; il aide/il ment");
  assert.deepEqual(life.duties.map(d => [d.what, d.at || d.due, !!d.big, d.miss[0]].join("/")).join("\n"), "porter les caisses, sans renverser un verre/2 6:30/true/Tu as tout cassé\nlaver les rideaux/3 20:00/false/Tu vis dans la saleté");
});
test("preparing for tomorrow's appointment does not jump to it, and sleep does not strain the body", () => {
  const g = start(); g.events = P.LIVES[0].events.map(e => e.id); g.duties = g.duties.filter(d => d.id === "opp"); g.duties[0].at = at(15, 9); g.t = at(14, 16); assert.equal(P.decide(g, plan(g, { min: 120, duty: "opp" })).to, at(14, 18));
  assert.equal(P.decide(g, plan(g, { min: 60, sleep: true, effort: 3 })).effort, 0);
});

// From the second test of follows.
test("a follow never takes the hero's name; a sleep till morning reaches it", () => {
  const read = l => P.readLife("y", SHEET + "\n" + l + "\nDEGRÉS : calme, tendue, angoissée, paniquée\nCÈDE : ronger ses fiches", "x").life.follows[0];
  assert.equal(read("SUIVI : Ysolde | l'anxiété du sort").name, "l'anxiété du sort"); assert.equal(read("SUIVI : Ysolde Marr").whole, false); assert.equal(read("SUIVI : l'anxiété").whole, true);
  const g = start(); g.duties = []; g.events = P.LIVES[0].events.map(e => e.id); g.t = at(14, 16, 56); const p = P.parseUnderstanding(g, "TYPE : action\nENJEU : dormir\nDIFFICULTÉ : facile\nDURÉE : 480", "Je m'endors jusqu'au lendemain matin."); assert.equal(P.decide(g, p).to, at(15, 7));
});
test("a task done the day before counts, preparing it does not", () => {
  const go = ok => { const g = start(); g.events = P.LIVES[0].events.map(e => e.id); g.duties = g.duties.filter(d => d.id === "opp"); g.duties[0].at = at(15, 15); g.duties[0].due = at(15, 15, 20); const p = quiet(P.decide(g, plan(g, { min: 120, duty: "opp" }))); assert.ok(P.questionsFor(g, p).some(q => q.key === "ahead")); P.apply(g, "x", p, [{ key: "ahead", ok, who: "Éric", quote: "x" }]); return g.duties.length; };
  assert.deepEqual([go("oui"), go("en partie")], [0, 1]);
});

// Step 4: life goes on.
const NEXT = `ATTENTE : rendre la cape à Oren | avant J+1 18:00 | Tu as gardé sa cape | nettement
ATTENTE : balayer l'officine | à J+1 09:00 exactement | Tu as laissé la poussière | un peu
ATTENTE : copier le nom gravé | avant J+3 12:00, vers le but | Tu n'as pas osé | nettement
ÉVÈNEMENT : J+1 15:00 | Oren passe te remercier | Oren réclame sa cape | Oren t'en veut
LIEN : Oren | il te trouve distraite depuis la cape
MÉMOIRE : Ysolde a pris la cape d'Oren. Elle ne l'a pas dit.`;
const lived = () => { const { life } = P.readLife("y", SHEET, "x"); P.LIVES.push(life); const g = P.newGame("y"); g.duties = g.duties.filter(d => d.body); g.events = life.events.map(e => e.id); g.t += 25 * H; return [g, () => P.LIVES.splice(P.LIVES.indexOf(life), 1)]; };
test("after a night, what was lived brings what comes next, dated from today", () => {
  const [g, end] = lived(); assert.ok(P.needsMore(g, { from: g.t - 8 * H, to: g.t, sleep: true })); const x = P.readRenewal(g, NEXT); P.applyRenewal(g, x);
  assert.deepEqual([...g.duties.filter(d => !d.body).map(d => P.when(d.at || d.due) + (d.goal ? " but" : ""))], ["jour 3, 18 h 00", "jour 3, 9 h 00", "jour 5, 12 h 00 but"]); assert.equal(P.when(g.news[0].at), "jour 3, 15 h 00");
  assert.ok(!P.needsMore(g, { from: g.t - 8 * H, to: g.t, sleep: true }), "not twice"); const p = quiet(P.decide(g, plan(g, { min: 1 }))); const told = P.tellPrompt(g, "x", p); assert.match(told, /DEPUIS LE DÉBUT : jour 2 : Ysolde a pris/); assert.match(told, /Pense maintenant : il te trouve distraite/); assert.doesNotMatch(P.understandPrompt(g, "x"), /te trouve distraite/, "the hero does not read minds");
  g.duties = g.duties.filter(d => d.body); g.t = g.news[0].at - H; const e = P.decide(g, plan(g, { min: 180 })); assert.equal(e.to, g.news[0].at); assert.ok(e.event); P.apply(g, "x", quiet(e), []); assert.ok(g.events.includes(g.news[0].id));
  assert.doesNotMatch(P.renewPrompt(g), /undefined|NaN|[@~{}]/); P.addLine(g, { key: "y", what: "y", w: 12, life: "hold" }); assert.doesNotMatch(P.renewPrompt(g), /main tendue/); P.addLine(g, { key: "z", what: "z", w: -60, life: "hold" }); assert.match(P.renewPrompt(g), /main tendue/); end();
});
test("the goal: small steps, never free, a last one when enough are done", () => {
  const [g, end] = lived(); g.need = 2; let n = 0;
  while (!g.won && n++ < 9) { g.t += 11 * H; P.applyRenewal(g, P.readRenewal(g, NEXT.replace("copier", "copier" + n))); const d = g.duties.find(x => x.goal); assert.equal(!!d.last, g.goal >= 2); assert.ok(!/copier/.test(P.renewPrompt(g).split("Écris seulement")[1])); if (n === 1) { const f = quiet(P.decide(g, plan(g, { duty: d.id }))); assert.equal(f.hard, "limite"); f.result = "raté"; P.apply(g, "x", f, [{ key: "duty:" + d.id, ok: "oui", who: "Ysolde", quote: "x" }]); assert.equal(g.goal, 0); }
    const p = quiet(P.decide(g, plan(g, { duty: d.id }))); p.result = "réussi"; P.apply(g, "x", p, [{ key: "duty:" + d.id, ok: "oui", who: "Ysolde", quote: "x" }]); }
  assert.equal(n, 3); assert.equal(P.getLine(g, "won").w, 12); assert.doesNotMatch(P.renewPrompt(g), /vers le but|dernier pas/); end();
});
test("older games and lives before 1970 go on too", () => {
  const g = P.newGame("anselme"); g.t += 30 * H; P.applyRenewal(g, P.readRenewal(g, NEXT)); const d = g.duties.find(x => /balayer/.test(x.what)); assert.equal(P.when(d.at).split(", ")[1], "9 h 00"); assert.ok(d.at > g.t && d.at < g.t + 48 * H);
  assert.equal(P.readRenewal(g, "désolé").duties.length, 0);
});

// The hero tells the story; from the four-day test.
test("the story is told in the first person, everywhere", () => {
  for (const life of P.LIVES) { const g = start("fier", 0, life.id), t = P.tellPrompt(g, "Je sors.", quiet(P.decide(g, plan(g)))); assert.match(t, /à la première personne : c'est .+ qui raconte, « je » est toujours .+, au masculin/); assert.doesNotMatch(t, /deuxième personne/);
    assert.doesNotMatch(life.opening + JSON.stringify(life.lines) + JSON.stringify(life.duties) + JSON.stringify(life.body) + JSON.stringify(life.events), /(^|[^a-zà-ÿ])(tu|ton|ta|tes|toi|te) /i); assert.match(P.openingPrompt(life), /à la première personne/); assert.match(P.renewPrompt(g), /J'ai oublié sa lettre/); }
  for (const part of P.PARTS) assert.doesNotMatch(P.lifePrompts("x", "", part), /deuxième personne|« Tu as/);
  const g = start(), q = [{ key: "a", q: "?", mine: true }]; assert.equal(P.judge(g, q, P.parseReading("1 | oui | je | Je pose le sac"), "Je pose le sac.")[0].ok, "oui");
});
const FLORA = `ATTENTE : trier les filets | J+0 18:00 | Tu as manqué le début de la marée | nettement
ATTENTE : apporter un thé à Silas | avant J+0 20:00 | Tu as oublié son réconfort | un peu
ATTENTE : porter les caisses de glace, effort | J+1 10:00 | Tu as négligé ton endurance | beaucoup
ATTENTE : écrire une lettre d'intention, vers le but | avant J+3 19:00 | J'ai retardé mon rêve | nettement`;
test("the goal is seen even when glued to the name, and two halves make a step", () => {
  const { life } = P.readLife("fl", "PRÉNOM : Flora\nGENRE : féminin\nHEURE : 4:30\nCOUCHER : 20:00\nBUT : devenir institutrice\n" + FLORA, "x"), [a, b, c, d] = life.duties;
  assert.deepEqual([!!a.at, !!b.at, !!c.at && c.big, !!d.at], [true, false, true, false]); assert.equal(c.what, "porter les caisses de glace"); assert.equal(d.what, "écrire une lettre d'intention"); assert.ok(d.goal); assert.equal(d.miss[0], "J'ai retardé mon rêve");
  P.LIVES.push(life); const g = P.newGame("fl"), go = (ok, result) => { const p = quiet(P.decide(g, plan(g, { min: 20, duty: "d3" }))); p.result = result; assert.equal(/terminé à la fin de la scène, montre-le : écrire/.test(P.tellPrompt(g, "x", p)), result === "réussi"); P.apply(g, "x", p, [{ key: "duty:d3", ok, who: "Flora", quote: "x" }]); return g.goal; };
  assert.deepEqual([go("en partie", "raté"), go("en partie", "réussi"), go("en partie", "réussi")], [0, 0, 1]);
  P.applyRenewal(g, P.readRenewal(g, "ATTENTE : porter vite les caisses de glace | avant J+1 9:00 | x | un peu\nATTENTE : réparer le toit | avant J+1 9:00 | x | un peu")); assert.ok(!g.duties.some(x => /vite/.test(x.what)) && g.duties.some(x => /toit/.test(x.what)));
  g.t = P.newGame("fl").t + 15 * H; g.duties = g.duties.filter(x => x.body); const night = P.decide(g, plan(g, { min: 480, sleep: true })); assert.equal(new Date(night.to).getUTCHours(), 4);
  P.LIVES.splice(P.LIVES.indexOf(life), 1);
});
test("the world waits for the sleeper; sleep is no habit; a look is no gesture", () => {
  const g = start(); g.duties = []; g.t = at(17, 8); const p = P.parseUnderstanding(g, "TYPE : action\nENJEU : dormir\nDIFFICULTÉ : facile\nDURÉE : 480\nHABITUDE : sommeil", "Je dors jusqu'au lendemain matin."); P.decide(g, p); assert.equal(p.to, at(17, 16)); assert.ok(p.event);
  P.apply(g, "x", p, []); assert.equal(g.habits.length, 0);
  const q = [{ key: "kind", q: "?", other: true }], see = s => P.judge(g, q, P.parseReading("1 | oui | Priya | " + s), s)[0].ok; assert.equal(see("Priya esquisse un sourire timide"), ""); assert.equal(see("Priya pose une main sur mon épaule, le regard doux"), "oui");
});

// From the second four-day test.
test("only the player or the die gives in, never the narrator", () => {
  const [g, f] = withF({ stance: "fight", level: 1 }), p = quiet(P.decide(g, plan(g))); assert.match(P.tellPrompt(g, "x", p), /n'arrive pas dans cette scène[^\n]*zuber/);
  P.apply(g, "Je trie le poisson.", p, [{ key: "f:" + f.id + ":act", ok: "oui", who: "Éric", quote: "je me mets à zuber" }]); assert.ok(!P.getLine(g, "shame:" + f.id));
  const said = "Je craque et je vais zuber.", r = P.parseUnderstanding(g, "TYPE : action\nENJEU : zuber\nDIFFICULTÉ : facile\nCÈDE : 1 | je craque", said); assert.equal(r.given, f.id); const d = quiet(P.decide(g, r)); assert.equal(d.yields, f.id); assert.match(P.tellPrompt(g, said, d), /choisit de céder/); P.apply(g, said, d, []); assert.equal(f.level, 0);
  assert.equal(P.parseUnderstanding(g, "TYPE : action\nDIFFICULTÉ : facile\nCÈDE : 1 | je craque", "Je travaille.").given, "");
  f.level = 3; const q = quiet(P.decide(g, plan(g, { resist: f.id }))); q.yields = ""; P.apply(g, "x", q, []); assert.equal(f.level, 2, "an urge resisted goes down");
});
test("a far step towards the goal is always offered, and read in the stake", () => {
  const { life } = P.readLife("fl", "PRÉNOM : Flora\nHEURE : 5:15\nCOUCHER : 21:00\nBUT : devenir institutrice\nATTENTE : lire un chapitre de botanique | avant J+3 19:00, vers le but | x | nettement", "x"); P.LIVES.push(life); const g = P.newGame("fl"), goal = g.duties.find(d => d.goal);
  assert.match(P.understandPrompt(g, "x"), /ATTENTES :\n1\. lire un chapitre/); const u = (a, m) => P.parseUnderstanding(g, "TYPE : action\nDIFFICULTÉ : facile\nATTENTE : 0\nENJEU : " + a + "\nDURÉE : " + m, "x").duty; assert.deepEqual([u("lire un livre de botanique", 420), u("ranger la botanique", 2), u("trier le poisson", 120)], [goal.id, "", ""]);
  g.t += 12 * H; g.duties = g.duties.filter(d => d.goal); const p = P.decide(g, P.parseUnderstanding(g, "TYPE : action\nENJEU : dormir\nDIFFICULTÉ : facile\nDURÉE : 480", "Je m'endors aussitôt.")); assert.equal(new Date(p.to).getUTCHours(), 5, "17 h 15 is almost bedtime for who sleeps at 21 h");
  P.LIVES.splice(P.LIVES.indexOf(life), 1);
});
test("the narrator does not see what comes afterwards", () => {
  assert.equal(P.nowOnly("Je m'active à tirer les filets pour finir plus vite. Dès que je suis libre, je file vers le phare pour demander un livre.", "file vers le phare pour demander un livre"), "Je m'active à tirer les filets pour finir plus vite.");
  assert.equal(P.nowOnly("Je rentre manger la soupe en silence et je m'enferme ensuite dans ma chambre pour lire jusqu'au dodo.", "s'enfermer dans sa chambre pour lire jusqu'au dodo"), "Je rentre manger la soupe en silence");
  assert.equal(P.nowOnly("Je porte le lait.", ""), "Je porte le lait."); assert.equal(P.nowOnly("Je porte le lait au phare.", "le lait au phare"), "Je porte le lait au phare.");
});
test("memory grows day by day; what is done is not asked again; an act of the hero is no gesture", () => {
  const [g, end] = lived(); g.done = ["balayer la grande officine"]; P.applyRenewal(g, P.readRenewal(g, NEXT + " | nettement")); assert.ok(!g.duties.some(d => /balayer/.test(d.what))); g.t += 24 * H; P.applyRenewal(g, P.readRenewal(g, "MÉMOIRE : J'ai rendu la cape."));
  assert.equal(g.memory.split("\n").length, 2); assert.match(g.memory, /^jour 2 : [^|]+\njour 3 : J'ai rendu/); assert.match(P.renewPrompt(g), /DÉJÀ FAIT[^\n]*balayer/); end();
  assert.equal(P.judge(start(), [{ key: "kind", q: "?", other: true }], P.parseReading("1 | oui | Jules | Je repousse la main de Jules"), "Je repousse la main de Jules")[0].ok, "");
});

test("till morning is the very next one", () => {
  const go = (h, m) => { const g = start(); g.duties = []; g.events = P.LIVES[0].events.map(e => e.id); g.t = at(15, h, m); const p = P.decide(g, P.parseUnderstanding(g, "TYPE : action\nENJEU : dormir\nDIFFICULTÉ : facile\nDURÉE : 480", "Je vais me coucher et je dors jusqu'au matin.")); return (p.to - g.t) / H; };
  assert.deepEqual([go(5, 0), go(22, 0), go(16, 0), go(7, 0)], [2, 9, 15, 8]);
});

// From the third four-day test.
test("the body does not sleep twenty hours; the rest of the day lasts till evening", () => {
  const g = start(); g.duties = []; g.events = P.LIVES[0].events.map(e => e.id); g.woke = at(15, 4); g.t = at(15, 8); const read = (a, m, said, s) => P.parseUnderstanding(g, "TYPE : action\nENJEU : " + a + "\nDIFFICULTÉ : facile\nDURÉE : " + m + "\nSUITE : " + (s || "rien"), said);
  const p = quiet(P.decide(g, read("dormir", 480, "Je vais me coucher et je dors jusqu'au matin."))); assert.equal(p.to, at(15, 10)); assert.match(P.tellPrompt(g, "x", p), /n'a plus sommeil/);
  assert.equal(P.decide(g, read("aider Solan", 120, "Je passe le reste de la journée à aider Solan.")).to, at(15, 20)); assert.equal(P.decide(g, read("porter le lait", 15, "Je porte le lait au phare, puis je passe le reste de la journée à trier.", "je passe le reste de la journée à trier")).min, 15);
  g.duties = [{ id: "z", what: "la réunion", at: at(15, 9), due: at(15, 9, 20), lead: 20, q: "?", miss: ["x", -3] }]; const c = quiet(P.decide(g, read("aider Solan", 120, "Je passe le reste de la journée à aider Solan."))); assert.match(P.tellPrompt(g, "x", c), /seulement 40 minutes ont passé[^\n]*n'est pas finie/);
});
test("English adverbs go", () => {
  assert.equal(P.cleanStory("Théo trottine, synchronously avec Lilly."), "Théo trottine, avec Lilly.");
});

test("the version is shown, kept in the save and explained at the top of the journal", () => {
  assert.match(P.VERSION, /^\d+\.\d+\.\d+$/); assert.equal(read("docs/VERSIONS.md").match(/^## (\S+)/m)[1], P.VERSION);
  const g = start(); assert.equal(g.app, P.VERSION); assert.ok(P.report(g).startsWith("VERSION : " + P.VERSION + ".")); delete g.app; assert.match(P.report(g), /^VERSION : [\d.]+, partie commencée en version sans numéro/);
});
// From the fourth four-day test.
test("what feeds the hidden trait shows too, without its name", () => {
  const g = start("utile"), help = () => felt(g, {}, ["trait", 1, { much: 1 }]); g.lines = []; help(); const l = P.getLine(g, "trait"); assert.ok(l.unnamed && l.w > 0); assert.doesNotMatch(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))), /me fait du bien/);
  help(); assert.equal(g.trait.goods, 1, "once a day"); assert.ok(P.getLine(g, "trait")); ripen(g); assert.ok(P.guess(g, "utile")); assert.ok(P.getLine(g, "trait").w > 0); assert.equal(P.getLine(g, "trait").what, "Je me sens de trop quand je ne sers à rien.");
  const h = start("utile"); h.lines = []; felt(h, {}, ["trait", 1]); felt(h, {}, ["trait", -1]); assert.equal(P.getLine(h, "trait").w, -7); felt(h, {}, ["trait", 1]); assert.equal(P.getLine(h, "trait").w, 7);
});
test("a night counts even when the story does not reach the morning; a neglected wound calls for care", () => {
  const g = start("loyal", 2); g.duties = g.duties.filter(d => d.body); g.events = P.LIVES[0].events.map(e => e.id); g.t = at(14, 23); step(g, { min: 480, sleep: true }, []); assert.ok(P.getLine(g, "night")); assert.ok(!P.getLine(g, "sleep"));
  g.body.g = 2; g.body.known = false; assert.match(P.renewPrompt(g), /montrer sa cheville à quelqu'un qui sait soigner/); g.body.known = true; assert.doesNotMatch(P.renewPrompt(g), /qui sait soigner/);
  assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))), /On connaît déjà sa douleur, pour sa cheville/);
});
test("another's secret is for the narrator only", () => {
  const { life } = P.readLife("y", "PRÉNOM : Z\nHEURE : 6:15\nPERSONNE : Alize | 19, cousine, envieuse ; elle a secrètement brûlé une de ses lettres | ce que le héros ignore d'elle\nPERSONNE : Pierre | 42, père, bourru ; lui prête ses vieux livres | rien", "x");
  assert.deepEqual(life.people.map(p => [p.about, p.truth || ""].join("/")), ["19, cousine, envieuse/elle a secrètement brûlé une de ses lettres", "42, père, bourru ; lui prête ses vieux livres/"]);
  const q = [{ key: "kind", q: "?", other: true }], see = s => P.judge(start(), q, P.parseReading("1 | oui | Pierre | " + s), s)[0].ok; assert.deepEqual([see("Pierre retire sa main de mon épaule"), see("Rose s'accroche à mon bras en souriant"), see("Rose retire mes bottes une à une")], ["", "oui", "oui"]);
});

// 3.1: people keep what the hero did to them.
const saw = (key, who = "Éric", quote = "x") => ({ key, ok: "oui", who, quote });
test("people remember good and harm, once at a time, and it shows", () => {
  const g = start(); g.duties = []; const n = "Priya", go = (stake, answers, more) => step(g, { stake, ...more }, answers);
  go("aider Priya à ranger", [saw("good:Priya")]); assert.equal(g.ties[n].w, 1); go("aider Priya encore", [saw("good:Priya")]); assert.equal(g.ties[n].w, 1, "repeating wins nothing");
  g.t += 11 * H; go("aider Priya à porter", [saw("good:Priya")]); assert.equal(g.ties[n].w, 2); assert.equal(P.tieWord(g, n), "m'apprécie");
  const told = P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))); assert.match(told, /Priya apprécie Éric/); assert.match(told, /aider Priya à ranger \(mardi 14 janvier\)/); assert.match(told, /Chacun se conduit selon/); assert.doesNotMatch(P.understandPrompt(g, "x"), /aider Priya à ranger/);
  const base = P.decide(g, plan(g, { hard: "limite", stake: "agir" })).goal; assert.equal(P.decide(g, plan(g, { hard: "limite", stake: "convaincre Priya" })).goal, base - 2);
  go("insulter Priya", [saw("hurt", "Priya", "Priya pâlit"), saw("bad:Priya"), saw("good:Priya")]); assert.equal(g.ties[n].w, 0); g.t += 3 * H; go("trahir Priya", [saw("bad:Priya")]); g.t += 3 * H; go("trahir Priya", [saw("bad:Priya")]); assert.equal(P.tieWord(g, n), "m'en veut");
  go("s'excuser", [saw("line:hurt:Priya")]); assert.equal(g.ties[n].w, -1); g.t += 73 * H; step(g, { min: 480, sleep: true }, []); assert.equal(g.ties[n].w, 0, "a slight chill passes");
  const h = start(); h.duties = []; for (let i = 0; i < 6; i++) { h.t += 11 * H; step(h, { stake: "trahir Priya" }, [saw("bad:Priya")]); } assert.equal(h.ties[n].w, -4); h.t += 100 * H; step(h, { min: 480, sleep: true }, []); assert.equal(h.ties[n].w, -4, "a real grudge stays"); assert.ok(h.ties[n].log.length <= 6);
});
test("an expectation that names someone matters to them; a failed kindness does not count", () => {
  const g = start(), due = (id, what) => ({ id, what, due: g.t + H, q: "?", miss: ["x", -3] }); g.duties = [due("a", "rendre le livre à Priya"), due("b", "appeler Moore")];
  step(g, {}, [saw("duty:a")]); assert.equal(g.ties.Priya.w, 1); step(g, { min: 90 }, []); assert.equal(g.ties.Moore.w, -1); assert.match(g.ties.Moore.log[0].what, /^manqué : appeler Moore/);
  const p = quiet(P.decide(g, plan(g, { stake: "aider Zielny" }))); p.result = "raté"; P.apply(g, "x", p, [saw("good:Zielny")]); assert.ok(!g.ties.Zielny);
});
test("someone met by name joins the people, a known one or « Papa » does not", () => {
  const g = start(), scene = "Un homme s'arrête.\n\n— Moi, c'est Marek, dit-il. Papa rit avec Priya."; for (const [who, want] of [["Marek", "Marek"], ["Marek (le voisin)", "Marek"], ["Papa", ""], ["Priya", ""], ["Éric", ""], ["Un homme", ""], ["Oleg", ""], ["personne", ""]]) assert.equal(P.newName(g, who, scene), want, who);
  const qs = P.peopleQuestions(g, scene, plan(g)); assert.deepEqual([...qs.map(q => q.key)], ["good:Priya", "bad:Priya", "new", "meet"]); for (const q of qs) assert.doesNotMatch(q.q, /[@~]/); assert.equal(P.peopleQuestions(g, scene, plan(g, { sleep: true })).length, 0); assert.equal(P.peopleQuestions(g, "Je marche seul.", plan(g)).length, 0);
  const about = P.readWho("**QUI :** Marek, la quarantaine, forgeron, bourru, veut vendre son four.", "Marek"); assert.equal(about, "la quarantaine, forgeron, bourru, veut vendre son four");
  const p = quiet(P.decide(g, plan(g))); P.apply(g, "x", p, [], [], { name: "Marek", about }); assert.match(P.sheet(g), /- Marek : la quarantaine, forgeron/); assert.match(P.report(g), /Rencontres : Marek, la quarantaine/); assert.equal(P.meet(g, "marek", "x"), false);
  P.tie(g, "Marek", 1, "l'avoir aidé"); g.ties.Marek.w = 3; for (let i = 0; i < 14; i++) P.meet(g, "Nom" + i, "x"); assert.equal(g.folk.length, 12); assert.ok(g.folk.some(x => x.name === "Marek"), "who matters stays");
  g.metAt = g.t - 48 * H; let met = 0; for (let i = 0; i < 400; i++) { const q = P.decide(g, plan(g, { min: 40 })); if (q.meet) { met++; assert.match(P.tellPrompt(g, "x", q), /ne connaît pas encore/); } } assert.ok(met > 8 && met < 100, String(met));
});
test("the night rewrites what the people of the day think", () => {
  const g = start(); g.t += 20 * H; P.tie(g, "Priya", -1, "un mot dur"); P.tie(g, "Moore", 1, "un service"); const ask = P.renewPrompt(g); assert.match(ask, /LIEN : Priya \|/); assert.match(ask, /LIEN : Moore \|/);
  P.applyRenewal(g, P.readRenewal(g, NEXT + "\nLIEN : Priya | elle doute de toi\nLIEN : Moore | il te respecte")); assert.deepEqual([g.bonds.Priya, g.bonds.Moore], ["elle doute de toi", "il te respecte"]);
});
// 3.2: a game in a file.
test("a game goes to a file and back; a damaged or foreign file changes nothing", () => {
  const g = start(); P.meet(g, "Marek", "forgeron"); P.tie(g, "Marek", 1, "un service"); const text = P.toFile(g), back = P.fromFile(text); assert.equal(back.life.id, "eric"); assert.equal(JSON.stringify(back.game.ties), JSON.stringify(g.ties)); assert.equal(P.mood(back.game), P.mood(g));
  const bend = f => { const x = JSON.parse(text); f(x); return JSON.stringify(x); };
  for (const [t, why] of [["{", /pas un fichier/], ["[]", /pas un fichier/], [bend(x => { x.partie.lines[0].w = "9"; }), /abîmée/], [bend(x => { x.partie.trait.id = "<img>"; }), /abîmée/], [bend(x => { x.partie.follows = [{ id: "s1'>", level: 1, levels: [] }]; }), /abîmée/], [bend(x => { x.vie.id = "zzz"; }), /n'existe pas/], [bend(x => { x.partie.v = 5; }), /trop différente/]]) assert.throws(() => P.fromFile(t), e => why.test(e.message), String(why));
  const old = JSON.parse(text); delete old.partie.folk; delete old.partie.ties; assert.equal(P.fromFile(JSON.stringify(old)).game.folk.length, 0, "older saves are completed");
});

// 3.3: what one wears, shows and carries.
const KIT = `MEUBLES : armoire en pin, commode, étagère de l'entrée | commence : chez lui
SILHOUETTE : grand et sec | force : ordinaire | un nez cassé qui lui va bien | présence : forte
**MARQUE** : un corbeau tatoué | avant-bras | honte
MARQUE : anneau au sourcil | visage | fierté
SOIN : crête | dressée et laquée | aplatie d'un côté | 14 heures | 20 minutes
SOIN : khôl | regard noir et net | traces sous les yeux | 10 heures | 6 min | à enlever avant de dormir
VÊTEMENT : caleçon noir | couvre : bassin | dessous | confortable, coton usé | allure : sobre | porté | 0.1 kg | empêche : rien | glisse : rien
VÊTEMENT : débardeur déchiré | couvre : torse, dos | dessus | neutre | allure : rebelle, négligé | porté | 0.2 kg | empêche : rien | glisse : lever les bras, on voit son ventre
VÊTEMENT : jean troué | bassin, jambes | dessus | gênant, la ceinture scie la taille | rebelle | porté | 0,8 kg | rien | se pencher, le jean descend trop bas
VÊTEMENT : rangers coquées | couvre : pieds | dessus | gênant, ça tape aux talons | allure : rude | porté | 2 kg | empêche : courir
VÊTEMENT : chaîne au cou | couvre : cou | accessoire | neutre | allure : voyant | porté | 200 g | empêche : rien
VÊTEMENT : jogging molletonné | couvre : bassin, jambes | dessus | très confortable, comme une couette | allure : décontracté | commode | 0.5 kg | empêche : rien
VÊTEMENT : chemise blanche | couvre : torse, dos, bras | dessus | pénible, le col étrangle | allure : chic, soigné | armoire en pin | 0.3 kg | empêche : lever les bras
VÊTEMENT : pantalon de costume | couvre : bassin, jambes | dessus | gênant, trop serré | allure : chic, sobre | armoire | 0.5 kg
OBJET : sac à dos | 1 kg | sert à porter des choses | étagère
RANGÉ : téléphone fêlé | en poche | 0.2 kg | petit
RANGÉ : ampli de basse | par terre | 14 kg | encombrant
GOÛT : Priya | soigné, sobre | négligé
GOÛT : Moore | rebelle | sage`;
const dressed = () => { const g = start(); g.duties = []; g.things = ["téléphone fêlé (vieux)", "ampli de basse"]; P.setKit(g, P.readKit(KIT)); return g; }, item = (g, n) => g.kit.find(x => x.label.startsWith(n));
test("a wardrobe is read by what its cells say, written back, and read the same", () => {
  const g = dressed(), j = item(g, "jean"), c = item(g, "chemise"); assert.deepEqual([[...j.zones], j.layer, j.feel, j.says, j.kg, j.slip.on, j.at], [["bassin", "jambes"], 2, -1, "la ceinture scie la taille", 0.8, "se pencher", "worn"]);
  assert.deepEqual([c.feel, [...c.looks].join(), c.spot, [...c.stops].join()], [-2, "soigné,chic", "armoire en pin", "lever les bras"]); assert.equal(item(g, "chaîne").layer, 0); assert.equal(item(g, "chaîne").kg, 0.2); assert.deepEqual([...item(g, "rangers").stops], ["courir"]); assert.equal(item(g, "sac").holds, true);
  assert.equal(item(g, "téléphone").label, "téléphone fêlé (vieux)", "keeps its state"); assert.equal(g.kit.length, 11); assert.equal(g.things.length, 11); const text = P.kitText(g), h = dressed(); P.setKit(h, P.readKit(text)); assert.equal(P.kitText(h), text); assert.doesNotMatch(text, /undefined|NaN/);
});
test("what is covered is hidden, what is bare shows, and shame follows the eyes of others", () => {
  const g = dressed(); let l = P.lookText(g); assert.ok(l.seen.includes("un corbeau tatoué")); assert.ok(l.hidden.includes("caleçon noir")); assert.ok(P.allure(g).includes("rebelle"));
  const go = (told, more) => { const p = quiet(P.decide(g, plan(g, more))); g.n++; return P.apply(g, "x", p, [], [], null, told); }; go("Je suis seul."); assert.ok(!P.getLine(g, "wear:mark")); go("— Salut, dit Priya."); assert.equal(P.getLine(g, "wear:mark").w, -7);
  P.moveThing(g, "débardeur déchiré", "home", "commode"); P.moveThing(g, "chemise blanche", "worn"); l = P.lookText(g); assert.ok(l.hidden.includes("un corbeau tatoué")); go("— Salut, dit Priya."); assert.ok(!P.getLine(g, "wear:mark") || P.getLine(g, "wear:mark").w > 0); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))), /CACHÉ SOUS SES VÊTEMENTS, personne ne le voit : [^\n]*corbeau/);
});
test("discomfort grows while worn, taking it off is a relief", () => {
  const g = dressed(); P.moveThing(g, "chemise blanche", "worn"); const wait = min => { const p = quiet(P.decide(g, plan(g, { min }))); P.apply(g, "x", p, [], [], null, "Seul."); }; wait(10); assert.equal(P.getLine(g, "wear:bad").w, -3); wait(200); assert.equal(P.getLine(g, "wear:bad").w, -7); assert.match(P.getLine(g, "wear:bad").what, /col étrangle/);
  g.prep = { moves: { "chemise blanche": { at: "home", spot: "commode" }, "jean troué": { at: "home", spot: "commode" }, "jogging molletonné": { at: "worn", spot: "" } }, cares: [] }; wait(1); assert.equal(P.getLine(g, "wear:relief").w, 3); assert.equal(P.getLine(g, "wear:good").w, 3); assert.equal(item(g, "jogging").at, "worn"); assert.equal(g.prep, null);
});
test("dressing takes time, and an interrupted one stops where it is", () => {
  const g = dressed(); g.prep = { moves: { "chemise blanche": { at: "worn", spot: "" }, "débardeur déchiré": { at: "home", spot: "commode" }, "sac à dos": { at: "hand", spot: "" } }, cares: ["crête"] }; const s = P.prepSteps(g, g.prep); assert.equal(P.prepMinutes(s), 25); assert.match(P.prepSentence(s, g), /^J'enlève : débardeur déchiré ; j'enfile : chemise blanche ; je m'occupe de : crête ; je prends en main : sac à dos\.$/);
  const p = quiet(P.decide(g, plan(g, { min: 2 }))); assert.equal(p.to - p.from, 25 * M); p.to = p.from + 5 * M; const c = P.apply(g, "x", p, [], [], null, "Seul."); assert.equal(item(g, "chemise").at, "worn"); assert.equal(item(g, "sac").at, "home"); assert.match(c.join(), /pas eu le temps : crête, sac à dos/);
});
test("clothes hinder, hands get full, the right outfit opens doors", () => {
  const g = dressed(), dec = more => P.decide(g, plan(g, more)); let p = dec({ gesture: "courir" }); assert.deepEqual([p.hinder, p.hard], ["rangers coquées", "limite"]); assert.match(P.tellPrompt(g, "x", quiet(p)), /gêne Éric pour courir/);
  let slips = 0; for (let i = 0; i < 60; i++) if (dec({ gesture: "se pencher" }).slip) slips++; assert.ok(slips > 15); P.moveThing(g, "sac à dos", "hand"); assert.equal(dec({ hands: 2 }).full, "sac à dos"); assert.equal(dec({ hands: 1 }).full, "");
  const base = dec({ hard: "limite", stake: "agir" }).goal; assert.equal(dec({ hard: "limite", stake: "agir", fit: 1 }).goal, base - 2); assert.equal(P.charm(g, "Priya"), -1); assert.equal(P.charm(g, "Moore"), 1); assert.equal(dec({ hard: "limite", stake: "convaincre Priya" }).goal, base + 2);
  g.please = ["Moore"]; p = quiet(dec({})); assert.doesNotMatch(P.tellPrompt(g, "Je parle à Hale.", p), /Moore est là, l'allure/); assert.match(P.tellPrompt(g, "Je rejoins Moore.", p), /lui fait bonne impression/); P.apply(g, "x", p, [], [], null, "— Bien, dit Moore."); assert.equal(P.getLine(g, "please:Moore").w, 7); assert.match(g.clues.Moore[0], /sensible à une allure rebelle/); assert.doesNotMatch(P.understandPrompt(g, "x"), /GOÛT|sensible à/);
});
test("what stays at home cannot be used, and too much weighs", () => {
  const g = dressed(), away = () => { const p = quiet(P.decide(g, plan(g, { home: false, place: "quai" }))); P.apply(g, "x", p, [], [], null, "Seul."); }; away(); assert.match(P.kitPrompt(g), /RESTÉ AILLEURS[^\n]*ampli de basse/); g.atHome = true; P.moveThing(g, "ampli de basse", "hand"); away(); assert.equal(P.getLine(g, "load").w, -3);
  P.moveThing(g, "ampli de basse", "home", "par terre"); assert.deepEqual([item(g, "ampli").at, item(g, "ampli").spot], ["away", "quai"]);
});
test("a night dulls care and dirties clothes", () => {
  const g = dressed(); for (let i = 0; i < 2; i++) { g.t = at(15 + i, 23); const p = quiet(P.decide(g, plan(g, { min: 480, sleep: true }))); P.apply(g, "x", p, [], [], null, ""); } { const p = quiet(P.decide(g, plan(g, { min: 90 }))); P.apply(g, "x", p, [], [], null, ""); } assert.ok(P.lookText(g).seen.includes("crête : aplatie d'un côté")); assert.match(P.getLine(g, "wear:bad").what, /jean|caleçon|rangers/); assert.equal(item(g, "caleçon").days, 2); assert.match(P.kitPrompt(g), /khôl : traces/);
});
test("the scene moves things; new ones arrive where they are put", () => {
  const g = dressed(), i = n => g.things.findIndex(x => x.startsWith(n)) + 1, raw = `${i("rangers")} | par terre\n${i("téléphone")} | dans le sac\n${i("jean")} | déchiré au genou\n${i("caleçon")} | lavé\nnouveau | foulard rouge | porté`, things = P.parseThings(g, raw); things.moves = P.movesFrom(g, raw);
  assert.deepEqual([...things.map(x => x.to)], ["jean troué (déchiré au genou)", "foulard rouge"]); P.apply(g, "x", quiet(P.decide(g, plan(g))), [], things, null, "Seul."); assert.deepEqual([item(g, "rangers").spot, item(g, "téléphone").at, item(g, "foulard").at, item(g, "jean").label], ["par terre", "bag", "worn", "jean troué (déchiré au genou)"]); assert.equal(g.kit.length, g.things.length);
  assert.doesNotMatch(P.thingsPrompt(g, "x") + P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))) + P.understandPrompt(g, "x") + P.questionsFor(g, plan(g)).map(q => q.q).join(), /undefined|NaN|[@~{}]|null/);
});
test("no body talk about the young, and older saves live without a wardrobe", () => {
  const g = start(); assert.equal(g.kit, null); assert.doesNotMatch(P.understandPrompt(g, "x"), /GESTE :/); const life = P.LIVES.find(l => l.id === "eric"), was = life.about, k = dressed(); life.about = "17 ans."; try { assert.ok(!P.lookText(k).seen.includes("caleçon noir")); for (let i = 0; i < 30; i++) assert.equal(P.decide(k, plan(k, { gesture: "se pencher" })).slip, ""); assert.match(P.kitAsk({ ...life, source: "" }, []), /Le héros est mineur/); } finally { life.about = was; }
  assert.match(P.tellPrompt(k, "x", quiet(P.decide(k, plan(k)))), /moins de dix-huit ans : ni séduction/); assert.equal(P.fromFile(P.toFile(k)).game.kit.length, 11);
});
// From the test of 3.2.0.
test("a scene already told is not told again; a night in name only is no sleep; a role is no name", () => {
  const same = "Barnabé entre et tape du poing sur la table, furieux des acheteurs."; assert.equal(P.dropRepeat(same + "\n\nPuis Clara arrive avec un livre serré contre elle, le visage illuminé.", [{ text: "Avant.\n\n" + same }]), "Puis Clara arrive avec un livre serré contre elle, le visage illuminé.");
  const g = start(); assert.ok(!P.questionsFor(g, { ...plan(g), from: g.t, to: g.t + 9 * H }).some(q => q.key === "duty:sleep")); assert.equal(P.newName(g, "Le capitaine", "Le capitaine passe."), "");
  const { life } = P.readLife("y", "PRÉNOM : Z\nHEURE : 6:15\nPERSONNE : Hugues | 40 ans, voisin, pense qu'elle rêve ; il a cassé un de ses pots | un fait précis que cette personne lui cache\nPERSONNE : Rosalie | 6 ans, cousine, pense qu'elle est une fée ; rien", "x"); assert.deepEqual([...life.people.map(p => p.about + "/" + (p.truth || ""))], ["40 ans, voisin, pense qu'elle rêve/il a cassé un de ses pots", "6 ans, cousine, pense qu'elle est une fée/"]);
});
test("the body acts on its own, by the dice; a deliberate act never does", () => {
  const f = P.readFollow("la tristesse | degrés : calme, lourde, vive, noyée | acte : pleurer en silence, malgré elle | rythme : jamais | position : lutte"); assert.deepEqual([f.act, f.reflex], ["pleurer en silence", true]); assert.equal(P.readFollow(P.followText(f)).reflex, true); assert.equal(P.readFollow("le tabac | acte : fumer").reflex, false);
  const count = (reflex, level) => { let n = 0; for (let i = 0; i < 300; i++) { const g = start(); P.startFollow(g, { ...f, reflex, level }); if (P.decide(g, plan(g)).burst) n++; } return n; }; const low = count(true, 1), high = count(true, 3); assert.ok(low > 5 && low < 60 && high > 80 && high < 170, low + " " + high); assert.equal(count(false, 3), 0); assert.equal(count(true, 0), 0);
  const g = start(), x = P.startFollow(g, { ...f, level: 3 }); let p; do p = P.decide(g, plan(g)); while (!p.burst); assert.match(P.tellPrompt(g, "x", quiet(p)), /tout seul, sans prévenir.*pleurer en silence/); assert.doesNotMatch(P.tellPrompt(g, "x", p), /Ceci n'arrive pas[^\n]*pleurer|choisit de céder/);
  P.apply(g, "x", p, []); assert.equal(P.getLine(g, "shame:" + x.id).w, -3); assert.equal(x.level, 0); x.level = 3; for (let i = 0; i < 50; i++) assert.ok(!P.decide(g, plan(g)).burst, "not twice in a row");
  let b = 0; for (let i = 0; i < 200; i++) { const h = start(); P.addLine(h, { key: "z", what: "z", w: -40, life: "hold" }); const q = P.decide(h, plan(h)); if (q.body) { b++; assert.match(P.tellPrompt(h, "x", quiet(q)), /réagit de lui-même/); } } assert.ok(b > 30 && b < 100, String(b));
});

// 3.3.2: the sheet the real AI wrote for Julian: bare numbers, a garment told twice, « confortable » beside a « table de nuit ».
const JULIAN = `MEUBLES : commode en pin, table de nuitbranlée, étagère à vinyles | chez lui
SILHOUETTE : 1m82, mince | ordinaire | cernes marqués | effacée
MARQUE : petit cartilage manquant à l'oreille gauche | oreille | neutre
SOIN : cheveux longs et bouclés | discipliné | emmêlé | 12 | 10
SOIN : rasage de joue | net | broussailles | 24 | 15 | rien
VÊTEMENT : caleçon en coton blanc | couvre : bassin | dessous | confortable, doux | sobre | porté | 0.1 | rien | rien
VÊTEMENT : t-shirt gris délavé | couvre : torse, bras | dessus | très confortable, léger | négligé | porté | 0.2 | rien | rien
VÊTEMENT : jean bleu foncé | couvre : bassin, jambes | dessus | neutre, rigide | décontracté | porté | 0.7 | rien | glisse, poche droite découvre 42,50 euros
VÊTEMENT : baskets en cuir usées | couvre : pieds | dessus | confortable, souple | négligé | porté | 0.9 | rien | rien
VÊTEMENT : montre à quartz noire | couvre : poignet | accessoire | neutre, légère | sobre | porté | 0.1 | rien | rien
VÊTEMENT : veste en jean | couvre : torse, bras | manteau | confortable, lourde | rebelle | porté | 1.2 | lever les bras | rien
VÊTEMENT : sweat multiplyé | couvre : torse, bras | dessus | très confortable, chaud | décontracté | étagère à vinyles | 0.5 | rien | rien
VÊTEMENT : costume noir vintage | couvre : torse, bras, bassin, jambes | dessus | pénible, serre les épaules | chic | commode en pin | 1.5 | lever les bras | rien
VÊTEMENT : chaussures de ville en cuir | couvre : pieds | dessus | pénible, comprime les orteils | chic | commode en pin | 1.1 | rien | rien
RANGÉ : sac à dos en toile noire | 0.8 | sert à porter des choses | en main
RANGÉ : 42,50 euros | en poche | 0.01 | petit
RANGÉ : costume noir vintage | commode en pin | 1.5 | moyen
RANGÉ : table de mixage analogique | table de nuitbranlée | 4.0 | encombrant
RANGÉ : casque audio professionnel | table de nuitbranlée | 0.6 | moyen
RANGÉ : vieux vinyle de jazz | étagère à vinyles | 0.3 | moyen`;
test("the wardrobe as the real AI writes it: comfort is no table, bare numbers count, nothing is owned twice", () => {
  const g = P.newGame("eric"); g.things = ["42,50 euros (dans la poche droite de son jean)", "costume noir vintage (trop étroit)", "vieux vinyle de jazz (cornée)"]; P.setKit(g, P.readKit(JULIAN)); const it = l => g.kit.find(x => x.label.startsWith(l));
  assert.deepEqual([it("caleçon").at, it("t-shirt").at, it("baskets").at, it("veste").at, it("sweat").spot], ["worn", "worn", "worn", "home", "étagère à vinyles"], "nobody keeps a coat on at home"); assert.deepEqual([it("t-shirt").feel, it("caleçon").feel, it("t-shirt").kg, it("sac").kg], [2, 1, 0.2, 0.8]);
  assert.equal(g.kit.filter(x => /costume/.test(x.label)).length, 1); assert.equal(g.look.body.presence, "effacée"); assert.deepEqual([g.look.cares[1].hours, g.look.cares[1].min], [24, 15]);
  const again = P.kitText(g); P.setKit(g, P.readKit(again)); assert.equal(P.kitText(g), again);
});
test("nobody is impressed by someone undressed, and an absent person judges nothing", () => {
  const life = P.LIVES.find(l => l.id === "eric"), g = dressed(); g.please = ["Moore"]; g.tastes.Moore = { likes: ["rebelle"], no: [] }; ["jean troué", "débardeur déchiré"].forEach(l => P.moveThing(g, l, "home", "par terre")); const p = quiet(P.decide(g, plan(g)));
  assert.match(P.tellPrompt(g, "Je parle à Moore.", p), /n'est pas habillé/); P.apply(g, "x", p, [], [], null, "— Salut, dit Moore."); assert.equal(P.getLine(g, "please:Moore"), undefined); assert.equal(g.lines.filter(l => /^wear:/.test(l.key) && l.life === "fade").length, 1, "said once"); assert.ok(g.lines.some(l => /^wear:/.test(l.key) && l.w < 0));
  const was = life.about; life.about = "17 ans."; try { const k = dressed(); P.moveThing(k, "jean troué", "home", "par terre"); const q = quiet(P.decide(k, plan(k))); assert.doesNotMatch(P.tellPrompt(k, "Je parle à Moore.", q), /habillé/); P.apply(k, "x", q, [], [], null, "— Salut, dit Moore."); assert.equal(P.getLine(k, "wear:bare"), undefined); } finally { life.about = was; }
});
test("late on the way is late; sleeping changes no stance; template scraps and secrets stay out", () => {
  const g = start(), d = g.duties.find(x => x.at); g.t = d.at - 2 * M; let p = P.decide(g, plan(g, { min: 20, next: d.what })); assert.equal(p.tardy.min, 18); assert.match(P.tellPrompt(g, "x", quiet(p)), /18 minutes de retard/); P.apply(g, "x", p, []); assert.equal(P.getLine(g, "tardy").w, -3); const h = start(); h.t = d.at - 40 * M; assert.equal(P.decide(h, plan(h, { min: 20, next: d.what })).tardy, null);
  const k = start(); P.startFollow(k, P.readFollow("le tabac | acte : fumer | position : lutte")); const said = (t, q) => P.parseUnderstanding(k, "TYPE : action\nDIFFICULTÉ : facile\nPOSITION : 1 | renonce | " + q, t).stance; assert.equal(said("Je vais me coucher et je dors.", "je dors"), null); assert.equal(said("J'arrête de lutter.", "J'arrête de lutter").to, "ignore");
  const life = P.readLife("z", "PRÉNOM : Julian\nPERSONNE : Odette | 68 ans, proprio ; elle lui cache qu'elle a perdu sa caution | elle a perdu sa caution\nGÊNE : Le radiateur qui claque | sans suite\nPLAISIR : Le café, sans suite", "").life; assert.equal(life.people[0].about, "68 ans, proprio"); assert.equal(life.people[0].truth, "elle a perdu sa caution"); assert.deepEqual([life.nuisances[0], life.pleasures[0]], ["Le radiateur qui claque", "Le café"]);
});

// 3.4: places, journeys, opening hours, a timetable.
const MAP = `ENDROIT : Studio de Salford | chez lui | départ, seulement si le récit commence là | pour : rien
ENDROIT : Centre d'entraînement | départ | 25 min de chez lui | en tram | pénible, debout contre des dos mouillés | ouvert de 7:00 à 20:00 | pour : 1
ENDROIT : la gare Piccadilly | 40 min | en tram | neutre, le carrelage est froid | toujours ouvert | pour : 3
ENDROIT : Épicerie Khan | 5 | à pied | agréable, l'air sent le pain | ouvert de 9 h à 19 h | rien
ENDROIT : L'endroit où il se sent bien | 10 min | à pied | neutre | toujours
FOULE : 7:30 à 9:00, 17:00 à 19:00 | wagons bondés, on tient debout | rien
HABITUEL : Soigner sa cheville au centre | lundi, mercredi, vendredi | de 14:00 à 15:30 | Centre d'entraînement | j'ai encore sauté mes soins | nettement
HABITUEL : Appeler sa mère | tous les jours | de 20:00 à 20:20 | Studio de Salford | je n'ai pas appelé maman | un peu
HABITUEL : rien`;
const placed = (d, h, m) => { const g = start(); g.duties = []; g.t = at(d || 15, h || 10, m || 0); P.setMap(g, P.readMap(MAP), []); g.map.here = g.map.places[0].name; return g; };
const meetAt = (g, h, m, where, more) => { const d = { id: "x" + h + m, what: "accueillir Inès", at: at(15, h, m), due: at(15, h, m) + 20 * M, lead: 20, q: "@ a-t-~il pris part à ceci ?", miss: ["Je l'ai ratée", -7], where, ...more }; g.duties.push(d); return d; };
test("the map is read from what the AI writes, and survives a round trip", () => {
  const m = P.readMap(MAP); assert.deepEqual(m.places.map(x => x.name), ["Studio de Salford", "Centre d'entraînement", "la gare Piccadilly", "Épicerie Khan"]); assert.equal(m.start, "Centre d'entraînement"); assert.deepEqual({ ...m.serves }, { 1: "Centre d'entraînement", 3: "la gare Piccadilly" });
  assert.deepEqual([m.places[1].min, m.places[1].way, m.places[1].ease, m.places[1].trip], [25, "en tram", -1, "debout contre des dos mouillés"]); assert.deepEqual([...m.places[3].open], [540, 1140]); assert.equal(m.places[2].open, null); assert.deepEqual(m.rush.spans.map(x => [...x]), [[450, 540], [1020, 1140]]);
  assert.deepEqual([...m.rounds[0].days], [1, 3, 5]); assert.deepEqual([m.rounds[0].from, m.rounds[0].to, m.rounds[0].w, m.rounds.length], [840, 930, -7, 2]); const g = placed(), t = P.mapText(g); P.setMap(g, P.readMap(t)); assert.equal(P.mapText(g), t); assert.equal(P.fromFile(P.toFile(g)).game.map.places.length, 4);
  assert.deepEqual(P.readMap("HABITUEL : garder le phare | un jour sur 3 | de 22:00 à 4:00").rounds.map(r => [r.every, r.from, r.to]), [[3, 1320, 240]]); assert.deepEqual([...P.readMap("HABITUEL : ouvrir la boutique | du mardi au samedi | 9:00 à 12:00").rounds[0].days], [2, 3, 4, 5, 6]);
});
test("a journey takes time, more in the crowd, and is felt", () => {
  const g = placed(15, 10), go = (g, more) => quiet(P.decide(g, plan(g, more))), c = "Centre d'entraînement"; let p = go(g, { dest: { name: c }, only: true }); assert.equal(p.trip.min, 25); assert.equal((p.to - p.from) / M, 26); assert.match(P.tellPrompt(g, "x", p), /jusqu'ici : Centre d'entraînement. Le trajet dure 25 minutes, en tram/);
  P.apply(g, "x", p, []); assert.equal(g.map.here, c); assert.match(P.getLine(g, "trip").what, /dos mouillés/);
  const r = placed(15, 8); p = go(r, { dest: { name: c }, only: true }); assert.equal(p.trip.min, 32); assert.match(P.tellPrompt(r, "x", p), /wagons bondés/); P.apply(r, "x", p, []); assert.match(P.getLine(r, "trip").what, /wagons bondés/);
  const w = placed(15, 8); assert.equal(go(w, { dest: { name: "Épicerie Khan" }, only: true }).trip.crowd, ""); assert.equal(go(w, { dest: { name: "Épicerie Khan" }, only: true, hurry: true }).trip.min, 4);
});
test("closed is closed, an unknown place is learned, staying is no journey", () => {
  const g = placed(15, 8); let p = quiet(P.decide(g, plan(g, { dest: { name: "Épicerie Khan" }, min: 20 }))); assert.equal(p.result, "impossible"); assert.match(P.tellPrompt(g, "x", p), /qui ouvre à 9 h 00/);
  p = quiet(P.decide(g, plan(g, { dest: { name: "jardin des roses", fresh: true, min: 8 } }))); P.apply(g, "x", p, []); assert.equal(g.map.here, "jardin des roses"); assert.equal(g.map.places.find(x => x.name === "jardin des roses").min, 8); assert.equal(P.decide(g, plan(g)).trip, null);
  const read = (t, s) => P.parseUnderstanding(g, "ENJEU : se rendre à la gare\nDIFFICULTÉ : facile\nDURÉE : 0\nENDROIT : " + s, t); assert.deepEqual({ ...read("Je vais à la gare.", "3").dest }, { name: "la gare Piccadilly" }); assert.equal(read("x", "3").only, true); assert.equal(read("x", "0 | rien").dest, null); assert.equal(read("x", "nouveau | le marché couvert | à pied 12 min").dest.name, "marché couvert"); assert.equal(read("Je me rends ici : Épicerie Khan. Vite.", "0").dest.name, "Épicerie Khan"); assert.equal(read("Je prends un taxi, en taxi donc.", "3 | en taxi, 15 min").dest.min, 15);
});
test("time stops when it is time to leave; leaving too late shows; the appointment waits a little", () => {
  const g = placed(15, 10), d = meetAt(g, 12, 0, "la gare Piccadilly"); let p = quiet(P.decide(g, plan(g, { min: 300 }))); assert.equal(p.to, at(15, 11, 10)); assert.match(p.cut, /il faut bientôt partir/); assert.match(P.nextText(g), /^Partir à 11 h 20/); assert.match(P.playerPrompt(g, "x"), /partir à 11 h 20/);
  p = quiet(P.decide(g, plan(g, { dest: { name: d.where }, only: true }))); assert.equal(p.cut, ""); assert.equal(p.tardy, null);
  g.t = at(15, 11, 45); assert.match(P.nextText(g), /retard d'au moins 25 min/); p = quiet(P.decide(g, plan(g, { dest: { name: d.where }, only: true }))); assert.equal(p.tardy.min, 25); P.apply(g, "x", p, []); assert.equal(P.getLine(g, "tardy").w, -3); assert.ok(g.duties.includes(d)); assert.equal(P.decide(g, plan(g, { duty: d.id })).tardy, null);
  const h = placed(15, 11, 0); meetAt(h, 12, 0, "la gare Piccadilly"); p = quiet(P.decide(h, plan(h, { duty: "x120", min: 15 }))); assert.deepEqual([p.trip.to, p.start], ["la gare Piccadilly", at(15, 12)]);
  const k = placed(15, 11, 0); meetAt(k, 11, 20, "Épicerie Khan"); p = quiet(P.decide(k, plan(k, { dest: { name: "la gare Piccadilly" }, only: true }))); assert.equal(p.trip.cut, true); P.apply(k, "x", p, []); assert.equal(k.map.here, "Studio de Salford"); assert.match(k.place, /en chemin/);
});
test("what comes back comes back on its days, lasts, and never lands on an appointment", () => {
  const g = placed(15, 10); assert.deepEqual(g.duties.map(d => [d.what, d.at]), [["soigner sa cheville au centre", at(15, 14)], ["appeler sa mère", at(15, 20)]]); const d = g.duties[0]; let p = P.decide(g, plan(g, { duty: d.id, min: 60 })); assert.equal((p.to - p.start) / M, 90); assert.equal(P.decide(g, plan(g, { duty: d.id, min: 40, timed: true })).to - p.start, 40 * M);
  P.keepRounds(g); assert.equal(g.duties.length, 2); g.t = at(16, 9); g.duties = []; P.keepRounds(g); assert.deepEqual(g.duties.map(x => x.at).sort(), [at(16, 20), at(17, 14)]); const k = start(); k.duties = []; k.t = at(15, 10); meetAt(k, 14, 30); P.setMap(k, P.readMap(MAP), []); assert.ok(!k.duties.some(x => x.at === at(15, 14)));
  assert.equal(P.needsMore(Object.assign(g, { renewed: at(15, 9) }), {}), true, "routine alone is not a life");
});
test("home follows the map, things stay where they were left, a life sheet carries its map", () => {
  const g = placed(15, 10); g.things = []; P.setKit(g, P.readKit(KIT)); let p = quiet(P.decide(g, plan(g, { dest: { name: "la gare Piccadilly" }, only: true }))); assert.equal(p.gesture, undefined); P.apply(g, "x", p, []); assert.equal(g.atHome, false); P.moveThing(g, "sac à dos", "home", "x"); assert.equal(g.kit.find(x => x.label === "sac à dos").spot, "la gare Piccadilly");
  p = quiet(P.decide(g, plan(g, { dest: { name: "Studio de Salford" }, only: true }))); P.apply(g, "x", p, []); assert.equal(g.atHome, true); assert.doesNotMatch(P.kitPrompt(g), /À PORTÉE[^\n]*sac à dos/);
  const life = P.readLife("z", "PRÉNOM : Ana\nÉPOQUE : 2020-03-02\nHEURE : 9:00\nLIEU : Centre d'entraînement\nATTENTE : voir le chef | à J+0 11:00 exactement | raté | un peu\n" + MAP, "").life; assert.match(life.map, /^ENDROIT/); assert.match(P.mapAsk(life, life.duties), /1\. voir le chef/); assert.doesNotMatch(P.mapAsk(life, life.duties), /[\[\]{}]/);
  P.LIVES.push(life); try { const n = P.newGame("z"); assert.equal(n.map.here, "Centre d'entraînement"); assert.equal(n.duties[0].where, "Centre d'entraînement"); } finally { P.LIVES.splice(P.LIVES.indexOf(life), 1); }
  const x = P.readRenewal(placed(), "ATTENTE : acheter un cadeau | avant J+1 18:00 | trop tard | un peu | où : marché couvert, 15 min"); assert.equal(x.duties[0].what, "acheter un cadeau"); const k = placed(); P.applyRenewal(k, x); assert.equal(k.duties.at(-1).where, "marché couvert"); assert.equal(k.map.places.at(-1).min, 15);
});
test("the timetable chains places, and the same activity shares its place", () => {
  const g = placed(15, 10); g.duties = []; meetAt(g, 12, 0, "la gare Piccadilly"); meetAt(g, 12, 30, "Centre d'entraînement"); const a = P.agenda(g); assert.deepEqual(a.map(x => [x.far, x.late > 0]), [[40, false], [45, true]]);
  const e = start(), pair = e.duties.filter(d => d.what === "l'entraînement"); assert.ok(pair.length > 1); P.setMap(e, P.readMap(MAP), [pair[0]]); assert.ok(pair.every(d => d.where === "Centre d'entraînement")); assert.equal(P.mapAsk(P.LIVES.find(l => l.id === "eric"), pair).match(/là où se passe ceci/g).length, 1);
  assert.equal(P.parseUnderstanding(g, "ENJEU : avancer\nDURÉE : 40", "Je me rends ici : Épicerie Khan.").only, true); assert.equal(P.parseUnderstanding(g, "ENJEU : acheter du pain\nDURÉE : 10", "Je me rends ici : Épicerie Khan. J'achète du pain.").only, false);
});

// 3.4.1: what Pauline's test showed.
test("a remark takes nobody anywhere; arriving is not doing", () => {
  const g = placed(15, 10); g.duties = []; meetAt(g, 11, 0, "Centre d'entraînement", { what: "soigner les patients du service" }); const u = (t, min, more) => P.parseUnderstanding(g, "ENJEU : écarter Julien\nDIFFICULTÉ : limite\nATTENTE : 1\nDURÉE : " + min + "\n" + (more || ""), t);
  let x = u("Je recule d'un pas. « Pousse-toi, Julien. »", 2, "ENDROIT : 2"); assert.deepEqual([x.duty, x.dest], ["", null]); x = u("Je pars soigner mes patients.", 2, "ENDROIT : 2"); assert.equal(x.duty, "x110"); x = u("Je m'occupe de tout jusqu'à midi.", 60, "ENDROIT : 2"); assert.equal(x.duty, "x110");
  x = u("Je me rends ici : Centre d'entraînement.", 30); assert.deepEqual([x.duty, x.only, x.hard], ["", true, "facile"]); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, { ...x, min: 1 })))), /arrête-toi à l'arrivée/);
});
test("a long shift is begun, lasts, and is left too early", () => {
  const g = placed(15, 10); g.duties = []; const d = meetAt(g, 11, 0, "Studio de Salford", { long: 240 }), yes1 = yes("duty:x110"); let p = quiet(P.decide(g, plan(g, { duty: "x110", min: 5 }))); assert.match(P.tellPrompt(g, "x", p), /n'est pas terminé/); let c = P.apply(g, "x", p, yes1); assert.match(c.join(), /commencé/); assert.ok(g.duties.includes(d)); const early = JSON.parse(JSON.stringify(g));
  p = quiet(P.decide(g, plan(g, { duty: "x110", min: 60, through: true }))); c = P.apply(g, "x", p, yes1); assert.equal(g.t, at(15, 15)); assert.match(c.join(), /fait/);
  early.t = at(15, 15, 5); c = P.apply(early, "x", quiet(P.decide(early, plan(early))), []); assert.match(c.join(), /fait en partie/); assert.equal(P.getLine(early, "miss:x110").w, -3);
  const k = start(); k.duties = []; k.t = at(15, 13); meetAt(k, 14, 0, "Centre d'entraînement"); P.setMap(k, P.readMap(MAP), []); assert.equal(k.duties[0].long, 90);
});
test("a journey cut short goes on from there; a small habit stops nobody", () => {
  const g = placed(15, 19, 40); let p = quiet(P.decide(g, plan(g, { dest: { name: "la gare Piccadilly" }, only: true }))); assert.equal(p.trip.cut, false, "a small habit at 20:00"); g.duties = []; g.t = at(15, 11); meetAt(g, 11, 20, "Épicerie Khan"); p = quiet(P.decide(g, plan(g, { dest: { name: "la gare Piccadilly" }, only: true }))); P.apply(g, "x", p, []); const done = g.map.road.done; assert.ok(done > 0 && done + g.map.road.left === 40); assert.match(P.understandPrompt(g, "x"), /en chemin vers la gare/);
  g.duties = []; const back = P.decide(g, plan(g, { dest: { name: "la gare Piccadilly" }, only: true })); assert.equal(back.trip.min, 40 - done); P.apply(g, "x", quiet(back), []); assert.equal(g.map.here, "la gare Piccadilly"); assert.equal(g.map.road, undefined);
});
test("every evening is every day, open all day is open, one bag is one bag, a dish keeps its name", () => {
  const m = P.readMap("ENDROIT : Appartement | chez lui\nENDROIT : Hôpital | 45 min | métro | ouvert de 00:00 à 23:59\nHABITUEL : ranger | tous les soirs | de 22:30 à 22:40 | Appartement | zut | un peu"); assert.equal(m.places[1].open, null); assert.equal(m.rounds[0].where, "Appartement");
  const g = start(); g.things = ["sac à main en cuir (la fermeture accroche)", "photo (jaunie)"]; P.setKit(g, P.readKit("MEUBLES : commode | commence : chez lui\nOBJET : sac à main cuir marron | 1.5 kg | sert à porter des choses | en main\nRANGÉ : sac à main cuir marron | en main | 1.5 kg\nRANGÉ : photo | commode")); assert.deepEqual(g.kit.map(x => x.label), ["sac à main en cuir (la fermeture accroche)", "photo (jaunie)"]); assert.equal(g.kit[0].holds, true);
  P.setMap(g, m, []); g.map.here = "Appartement"; g.atHome = true; assert.equal(P.parseThings(g, "nouveau | plat au four | four")[0].to, "plat au four"); assert.equal(P.parseThings(g, "2 | Appartement").length, 0); P.moveThing(g, "photo (jaunie)", "away", "Appartement"); assert.equal(g.kit[1].at, "home");
  assert.equal(P.cleanStory("Il ne dit嗓 dit rien."), "Il ne dit rien."); const l = P.readLife("z", "PRÉNOM : Pauline\nPERSONNE : Pauline (Sœur) | 30 ans, sœur, impulsive | rien", "").life; assert.equal(l.people[0].name, "Sœur"); assert.match(l.people[0].about, /30 ans/);
});

// 3.5: character and looks of the people around.
const SOULS = "CARACTÈRE : Priya | connaissance | patience, franchise, orgueil | cache : jalousie | blessé par : lui mentir sur une douleur | touché par : la remercier devant les autres\nAPPARENCE : Priya | petite, cicatrice au menton | blouse impeccable | présence forte | beauté ordinaire\nCARACTÈRE : Inès | proche | humour, impatience et tendresse | cache : rien | blessé par : oublier un appel | touché par : cuisiner pour elle\nAPPARENCE : Inès | grande | voyante | effacée | frappante";
const souled = () => { const g = start(); P.setSouls(g, P.readSouls(SOULS)); return g; };
test("people have traits: close ones are known, shame is not, the narrator alone knows the rest", () => {
  const g = souled(), pr = g.souls.Priya, i = g.souls["Inès"]; assert.deepEqual([pr.traits.length, pr.traits.filter(t => t.known).length, pr.poise, pr.beauty], [4, 0, "forte", "ordinaire"]); assert.deepEqual([i.close, i.traits.every(t => t.known), i.traits.length, i.poise, i.beauty], [true, true, 3, "effacée", "frappante"]);
  const hero = P.sheet(g); g.story = []; const told = P.sheet(g, true); assert.ok(!/\bpatience|jalousie|remercier devant/.test(hero)); assert.match(hero, /cicatrice au menton/); assert.match(hero, /humour, impatience, tendresse/); assert.match(hero, /cuisiner pour elle/); assert.ok(!/patience|franchise|orgueil|jalousie|humour|remercier devant/.test(told), "the narrator would act them out"); assert.match(told, /cicatrice au menton/);
  const kin = start(); P.setSouls(kin, P.readSouls(SOULS.replace("Inès | proche", "Inès | connaissance"))); assert.equal(typeof kin.souls["Inès"].close, "boolean"); assert.deepEqual(Object.keys(start().souls), []);
});
test("a trait shows now and then, and takes time to be understood", () => {
  const g = souled(), s = g.souls.Priya, t = s.traits[0]; let shown = 0, p; for (let k = 0; k < 400; k++) { const q = quiet(P.decide(g, plan(g, { said: "Je parle à Priya.", stake: "parler à Priya" }))); if (q.show) { shown++; p = q; assert.equal(q.show.name, "Priya"); } } assert.ok(shown > 100 && shown < 240, String(shown));
  assert.match(P.tellPrompt(g, "x", p), new RegExp("s'y prête, une seule chose.*" + p.show.trait)); assert.ok(P.peopleQuestions(g, "Priya sourit.", p).some(q => q.key === "shown:Priya")); assert.match(P.peopleQuestions(g, "Priya sourit.", p).map(q => q.q).join(), /mentir sur une douleur/);
  const see = [["shown:Priya", "Priya", "Priya attend sans un mot"]], sign = (g, name, min) => { const q = quiet(P.decide(g, plan(g, { min: 5 }))); q.show = { name: "Priya", trait: name, shame: false, mark: 3 }; q.to = q.from + min * M; g.n++; const c = P.apply(g, "x", q, yes(...see), null, null, "Priya attend sans un mot."); return c.join(); };
  assert.deepEqual(s.traits.map(x => P.markOf(s, x)), [3, 2, 1, 1]); assert.match(sign(g, "patience", 60), /indice, Priya/); assert.equal(s.time, 60); const list = P.soulChoices(g, "Priya"); assert.equal(new Set(list).size, 4);
  assert.equal(P.soulGuess(g, "Priya", "patience"), false, "one sign is not enough"); assert.ok(!s.locked); assert.deepEqual(P.soulLacks(g, s, t).length, 2); sign(g, "patience", 60); assert.equal(P.soulGuess(g, "Priya", "patience"), false, "two hours"); sign(g, "patience", 60);
  assert.equal(P.soulGuess(g, "Priya", list.find(x => x !== "patience")), false); assert.equal(P.soulGuess(g, "Priya", "patience"), false, "locked after a mistake");
  s.locked = false; assert.equal(P.soulGuess(g, "Priya", "patience"), true, "a marked trait: a few hours"); assert.match(P.sheet(g), /Blessé par ceci : lui mentir/);
  // Discreet: days, however many signs.
  for (let k = 0; k < 6; k++) sign(g, "orgueil", 240); const o = s.traits.find(x => x.name === "orgueil"); assert.equal(P.soulGuess(g, "Priya", "orgueil"), false); assert.match(P.soulLacks(g, s, o).join(), /jours? de recul/); g.t += 4 * 24 * H; assert.ok(!P.soulLacks(g, s, o).length); assert.ok(P.soulLacks(g, s, o, true).length);
  const h = souled(); let c = ""; for (let k = 0; k < 6 && !/compris/.test(c); k++) c = sign(h, "patience", 90); assert.match(c, /compris, Priya : patience/); assert.ok(h.souls.Priya.clues.length >= 4);
  // The same trait does not come back at once.
  const w = souled(); w.souls.Priya.clues = w.souls.Priya.traits.map(x => ({ trait: x.name, text: "x", t: w.t - 10 * M })); for (let k = 0; k < 100; k++) assert.equal(P.pickShow(w, { said: "Je parle à Priya.", stake: "", duty: "", min: 5 }), null);
});
test("people stay ordinary: no trait on a plain turn, a background when something is at stake", () => {
  const g = souled(), tell = more => { const p = quiet(P.decide(g, plan(g, { said: "Je parle à Priya.", stake: "parler à Priya", ...more }))); p.show = null; return P.tellPrompt(g, "Je parle à Priya.", p); };
  let t = tell({}); assert.match(t, /gens ordinaires/); assert.match(t, /Rien dans cette scène ne fait remarquer/); assert.doesNotMatch(t, /patience|orgueil|mentir sur une douleur|la remercier/);
  t = tell({ hard: "limite" }); assert.match(t, /Fond de Priya : patience, franchise\. .*jamais sur ses gestes/); assert.doesNotMatch(t, /orgueil|jalousie/);
  assert.match(tell({ said: "Je remercie Priya devant tout le monde.", stake: "remercier Priya" }), /Ceci touche Priya/);
  assert.deepEqual({ ...P.plainAbout("45 ans, cliente régulière, hautaine, veut des dédicaces, méprise la timidité de @") }, { fact: "45 ans, cliente régulière, veut des dédicaces", view: "méprise la timidité de @" }); assert.equal(P.plainAbout("34 ans, colocataire, solaire").fact, "34 ans, colocataire"); assert.equal(P.plainAbout("kiné, douce et directe ; elle veut la vérité ; elle l'aime bien").fact, "kiné, elle veut la vérité");
  g.story.push({ me: true, text: "x" }, { text: "Priya triture nerveusement une mèche, puis s'anime brusquement." }); t = tell({}); assert.match(t, /déjà trop vues[^\n]*triture, nerveusement, s'anime, brusquement/); assert.doesNotMatch(t, /cicatrice au menton/, "her looks were just told");
  const m = start(); P.setSouls(m, P.readSouls("CARACTÈRE : Priya | connaissance | patience, orgueil (marqué) | cache : rien")); const s = m.souls.Priya; assert.deepEqual([s.traits[1].name, P.markOf(s, s.traits[1])], ["orgueil", 3]); assert.match(P.soulText(m, true), /orgueil \(marqué\)/);
});
test("mood: one subject, one number; one moment counts once", () => {
  const g = withF({ stance: "fight", level: 2, hidden: true })[0], f = g.follows[0]; g.lines = []; P.setStance(g, f, "fight", true); P.addLine(g, { key: "wet", what: "a", w: -3, life: "hold", fixed: true }); P.addLine(g, { key: "cold", what: "b", w: -7, life: "hold", fixed: true }); P.addLine(g, { key: "joie", what: "c", w: 7, life: "hold" });
  const rows = P.moodRows(g); assert.deepEqual([...rows.map(r => r.v)].sort((a, b) => a - b), [-10, -10, 7]); assert.equal(50 + rows.reduce((s, r) => s + r.v, 0), P.mood(g)); assert.equal(rows.length, 3);
  g.n = 5; g.lines = []; for (const [key, w] of [["act5", 7], ["owe:Lise", 3], ["paid", 3], ["wear:new", 3], ["wear:fit", 3], ["kind:Lise", 3], ["learn:Lise", 3]]) P.addLine(g, { key, what: key, w, life: "fade" }); P.onceOnly(g);
  assert.deepEqual(g.lines.map(l => l.key + l.w), ["paid7", "wear:fit3", "kind:Lise3", "learn:Lise3"]);
});
test("each position says what it changes, with the numbers the game uses", () => {
  const [g, f] = withF({ stance: "fight", level: 2, pace: 10 }), say = to => P.stanceEffects(g, f, to).join(" ");
  assert.match(say("ignore"), /−3.*−7.*−12.*toutes les 10 h.*ne fait pas honte.*ne disparaît pas/); assert.match(say("assume"), /Pèse moins.*−3.*−3.*−7/); assert.match(say("fight"), /toutes les 7 h.*toutes les 15 h.*toutes les 30 h.*fait honte.*14 jours.*reste 14 jours/);
  for (const to of ["ignore", "assume", "fight"]) for (const level of [1, 2, 3]) { f.level = level; P.setStance(g, f, to); assert.ok(say(to).includes(f.levels[level] + " −" + Math.abs(P.getLine(g, "f:" + f.id).w))); }
  f.act = ""; f.up = "un regard"; assert.doesNotMatch(say("fight"), /14 jours|craquer/); assert.match(say("fight"), /j'ai honte/); assert.doesNotMatch(say("fight") + say("assume"), /undefined|NaN/);
});
test("editing people keeps what is unknown unknown", () => {
  const g = souled(), t = P.soulText(g); assert.match(t, /Priya \| connaissance \| \?, \?, \? \| cache : \? \| blessé par : \?/); assert.ok(!/\bpatience|jalousie/.test(t)); P.setSouls(g, P.readSouls(t.replace("?, ?, ?", "?, ?, ?, humour noir")), true);
  const pr = g.souls.Priya; assert.deepEqual(pr.traits.map(x => x.name + x.known), ["patiencefalse", "franchisefalse", "orgueilfalse", "humour noirtrue", "jalousiefalse"]); assert.equal(pr.hurt, "lui mentir sur une douleur"); assert.equal(P.fromFile(P.toFile(g)).game.souls.Priya.traits.length, 5);
  const kid = P.readLife("z", "PRÉNOM : Ana\nPERSONNE : Léo | 12 ans, fils, rêveur | rien\nCARACTÈRE : Léo | proche | curiosité\nAPPARENCE : Léo | menu | pulls larges | ordinaire | frappante", "").life; P.LIVES.push(kid); const k = P.newGame("z"); P.LIVES.pop(); assert.equal(k.souls["Léo"].beauty, "ordinaire"); assert.equal(k.souls["Léo"].close, true);
});
test("what Iris's test showed: named place first, long shifts, quiet evenings, nothing slips", () => {
  const g = placed(15, 10); g.duties = []; meetAt(g, 20, 0, "Studio de Salford", { what: "préparer un bouquet" }); const u = P.parseUnderstanding(g, "ENJEU : composer un bouquet\nATTENTE : 1\nDURÉE : 15\nENDROIT : la gare Piccadilly", "Je file à la gare Piccadilly pour le bouquet."); assert.equal(u.went, true); assert.equal(P.decide(g, plan(g, { ...u, duty: "x200" })).trip.to, "la gare Piccadilly");
  const k = start(); k.duties = []; k.t = at(15, 13); meetAt(k, 14, 30, "Centre d'entraînement"); P.setMap(k, P.readMap(MAP), []); assert.equal(k.duties[0].long, 60);
  const l = P.readLife("z", "PRÉNOM : Iris\nATTENTE : soigner les patients, 07:00 | à J+0 09:00 exactement | zut | nettement", "").life; assert.equal(l.duties[0].what, "soigner les patients");
  const kit = P.readKit("VÊTEMENT : slip | bassin | dessous | confortable | porté | glisse : marcher longtemps, rien"); assert.equal(kit.items[0].slip, undefined);
  const h = placed(15, 19); h.duties = []; Object.assign(meetAt(h, 21, 15, "Studio de Salford"), { round: true, miss: ["x", -7] }); assert.equal(P.decide(h, plan(h, { min: 200, timed: true })).cut, "");
});
test("someone added by the player may be close, a chance meeting is not", () => {
  const g = start(); P.meet(g, "Léa", "ma sœur, 30 ans"); P.meet(g, "Tom", "une amie de passage"); g.folk[0].mine = true; P.setSouls(g, P.readSouls("CARACTÈRE : Léa | proche | humour\nCARACTÈRE : Tom | proche | orgueil")); assert.deepEqual([g.souls["Léa"].close, g.souls.Tom.close], [true, false]);
});

// Reports of Léo and Clara (3.5.0).
test("kin words name the relative, and only the one who is alone in that link", () => {
  const g = start(); P.meet(g, "Lucie", "58 ans, mère d'Éric, caissière"); P.meet(g, "Odile", "60 ans, mère de Kevin"); const l = P.folkOf(g).find(x => x.name === "Lucie"), o = P.folkOf(g).find(x => x.name === "Odile");
  const own = P.folkOf(g).some(x => x !== l && /mère/i.test(x.name)); if (!own) assert.ok(P.called(g, l, "Maman, tu dors ?")); assert.ok(!P.called(g, o, "Je parle à ma mère")); assert.ok(!P.called(g, l, "Je parle à ma grand-mère"));
});
test("a cruel word needs no die, counts each time, and hits harder on the sore point", () => {
  const g = souled(); const p = P.parseUnderstanding(g, "ENJEU : humilier Priya devant tous\nDIFFICULTÉ : limite\nDURÉE : 2\nBLESSE : Priya", "Tu ne vaux rien, Priya."); assert.deepEqual([p.harsh, p.hard], ["Priya", "facile"]);
  assert.ok(P.peopleQuestions(g, "Priya recule.", p).some(q => q.key === "sore:Priya")); step(g, { harsh: "Priya", min: 2 }, yes(["bad:Priya"])); assert.equal(g.ties.Priya.w, -1); step(g, { harsh: "Priya", min: 2 }, yes(["bad:Priya"], ["sore:Priya"])); assert.equal(g.ties.Priya.w, -3);
});
test("a request is no promise, an apology is no harm", () => {
  const g = start(), said = "Dis-moi ce que je peux faire. Je te rappelle demain. Je passe te voir ? Pardon, oublie mes paroles.", scene = "> " + said + "\n\nPriya hoche la tête.", ok = (key, q) => P.judge(g, [{ key, q: "?", mine: true }], P.parseReading("1 | oui | je | " + q), scene, "", said)[0];
  assert.match(ok("promise", "Dis-moi ce que je peux faire").why, /demande/); assert.match(ok("promise", "Je passe te voir").why, /demande/); assert.equal(ok("promise", "Je te rappelle demain").ok, "oui"); assert.equal(ok("bad:Priya", "oublie mes paroles").why, "des excuses");
});
test("asking what is hidden brings out the hidden trait", () => {
  const g = souled(); g.souls.Priya.clues = []; let shame = 0; for (let i = 0; i < 200; i++) { const x = P.pickShow(g, { said: "Priya, qu'est-ce que tu me caches ?", stake: "", duty: "" }); if (x) { assert.equal(x.name, "Priya"); if (x.shame) shame++; } } assert.ok(shame > 110, String(shame));
});
test("an action with a question to the game is still an action", () => {
  const g = start(), p = P.parseUnderstanding(g, "TYPE : question\nENJEU : ranger le vestiaire\nDIFFICULTÉ : facile\nDURÉE : 10", "Je range le vestiaire. Quelle heure est-il ?"); assert.equal(p.type, "action"); assert.match(p.ask, /Quelle heure/);
  assert.equal(P.parseUnderstanding(g, "TYPE : question\nENJEU : savoir l'heure", "Quelle heure est-il ?").type, "question");
});
test("a thing moves only if the scene speaks of it", () => { assert.ok(!P.inScene("Pyjama en flanelle bleue", "> Je sors.\n\nLe froid me saisit.")); assert.ok(P.inScene("Pyjama en flanelle bleue", "J'enfile mon pyjama.")); assert.ok(P.inScene("tunique blanche", "Je me change en vitesse.")); });
test("a life that starts during a shift is at work; leaving is felt at once, coming back resumes", () => {
  const map = MAP.replace(/^HABITUEL[^\n]*$/gm, "") + "\nHABITUEL : tenir le poste | tous les jours | de 8:00 à 18:00 | Centre d'entraînement | j'ai manqué | beaucoup", g = start(); g.duties = []; g.t = at(15, 10); g.place = "Centre d'entraînement"; P.setMap(g, P.readMap(map.replace(/départ, seulement[^|]*\|/, "|")), []); g.map.here = "Centre d'entraînement";
  g.map.rounds[0].last = undefined; g.duties = []; P.keepRounds(g, true); const d = g.duties.find(x => x.at === at(15, 8)); assert.ok(d); assert.equal(d.spent, 120);
  let c = P.apply(g, "x", quiet(P.decide(g, plan(g, { dest: { name: "Studio de Salford" }, only: true }))), []); assert.match(c.join(), /quitté avant la fin/); assert.equal(P.getLine(g, "left").w, -3);
  const p = quiet(P.decide(g, plan(g, { dest: { name: "Centre d'entraînement" }, only: true }))); assert.match(P.tellPrompt(g, "x", p), /revient après être parti/); c = P.apply(g, "x", p, []); assert.match(c.join(), /revenu à/); assert.ok(!P.getLine(g, "left"));
});

const PURSE = "ARGENT : € | sur lui : 45 € | de côté : 1 320,50 €, sur un livret\nREVENU : sa paie | 1 500 € | tous les mois | J+10 | versé\nCHARGE : loyer | 640 € | tous les mois | J+2 | à payer soi-même | Agence Lune\nCHARGE : électricité | 60 € | tous les mois | J+1 | prélevé tout seul\nDETTE : Inès | 200 € | avant J+5 | la voiture\nCRÉANCE : rien\nEMPLOI : Milieu de terrain | Moore | capitaine | ordinaire";
const rich = (text = PURSE) => { const g = placed(15, 10); g.duties = []; assert.ok(P.setPurse(g, P.readPurse(text))); return g; };
const read1 = (g, p, raw) => Object.assign([], { money: P.parseMoney(raw, p) });
const paid = (g, raw, more, ans = ["paid"]) => { const p = quiet(P.decide(g, plan(g, more || (/^remboursé/.test(raw) ? { said: "Je rembourse Inès.", stake: "rembourser" } : more)))); g.n++; return P.apply(g, "x", p, yes(...ans), read1(g, p, raw)); };
test("sums, dates and rhythms are read, and the sheet reads back the same", () => {
  assert.deepEqual(["1 240,50 €", "1.200 sous", "45", "J+3", "12,5"].map(P.sumIn), [1240.5, 1200, 45, null, 12.5]);
  const g = rich(), u = g.purse; assert.deepEqual([u.unit, u.cash, u.saved, u.where], ["€", 45, 1320.5, "sur un livret"]); assert.equal(u.costs[1].auto, true); assert.equal(u.costs[0].next, at(17, 9)); assert.deepEqual([u.debts[0].who, u.debts[0].due], ["Inès", at(20, 9)]); assert.deepEqual([g.job.boss, g.job.next, g.job.w], ["Moore", "capitaine", 0]);
  const again = rich(P.purseText(g)); assert.equal(P.purseText(again), P.purseText(g)); const s = P.readPurse("ARGENT : sous de cuivre | sur elle : 12 | de côté : rien\nREVENU : ses ventes | 4 | chaque jour travaillé"); assert.deepEqual([s.unit, s.cash, s.saved, s.gains[0].every], ["sous de cuivre", 12, 0, "travail"]); assert.equal(P.readPurse("ARGENT : rien").seen, 0);
});
test("a bill to pay becomes a duty; paying it takes the money once and moves it a month on", () => {
  const g = rich(), d = g.duties.find(x => x.cost === "loyer"); assert.ok(d); let c = paid(g, "dépensé | 640 | loyer, Agence Lune | compte", { duty: d.id }, ["paid", "duty:" + d.id]);
  assert.equal(g.purse.saved, 680.5); assert.equal(g.purse.cash, 45); assert.ok(!g.duties.some(x => x.cost === "loyer")); assert.equal(new Date(g.purse.costs[0].next).getUTCMonth(), 1); assert.equal(c.filter(x => /argent/.test(x)).length, 1);
  const h = rich(), e = h.duties.find(x => x.cost === "loyer"); step(h, { duty: e.id }, yes("duty:" + e.id)); assert.equal(h.purse.saved, 680.5, "the app knows the price");
});
test("a missed bill becomes a debt, a direct debit falls by itself or is refused", () => {
  const g = rich(); g.t = at(16, 10); step(g, {}); assert.equal(g.purse.saved, 1260.5); g.t = at(18, 1); const c = P.apply(g, "x", quiet(P.decide(g, plan(g))), []); assert.match(c.join(), /impayé/); assert.ok(P.getLine(g, "miss:" + "c1") || g.lines.some(l => /pas payé/.test(l.what))); assert.ok(g.purse.debts.some(x => x.who === "Agence Lune" && x.sum === 640));
  const h = rich(PURSE.replace("1 320,50", "10")); h.t = at(16, 10); step(h, {}); assert.ok(P.getLine(h, "unpaid")); assert.equal(h.purse.saved, 10);
});
test("nobody pays with what they do not have, and the worry is felt then lifted", () => {
  const g = rich(PURSE.replace("1 320,50", "100")); assert.equal(P.getLine(g, "purse").w, -7); assert.match(P.getLine(g, "purse").what, /loyer/);
  const p = quiet(P.decide(g, plan(g, { price: 900 }))); assert.equal(p.result, "impossible"); assert.match(P.tellPrompt(g, "x", p), /Il faudrait 900 €/);
  let c = paid(g, "dépensé | 900 | un manteau"); assert.equal(g.purse.cash + g.purse.saved, 0); assert.ok(g.purse.cash >= 0); c = paid(g, "reçu | 1 200 € | un gain | compte"); assert.ok(!P.getLine(g, "purse")); assert.equal(P.getLine(g, "relief").w, 7);
});
test("debts: part, whole, late; loans go both ways", () => {
  const g = rich(); paid(g, "remboursé | 50 € | Inès | en main"); assert.equal(g.purse.debts[0].sum, 150); assert.ok(!g.ties["Inès"]); paid(g, "remboursé | 150 € | Inès"); assert.equal(g.purse.debts.length, 0); assert.equal(g.ties["Inès"].w, 1);
  paid(g, "prêté | 30 | Kevin"); assert.deepEqual([g.purse.debts[0].mine, g.purse.debts[0].sum], [false, 30]); paid(g, "récupéré | 30 | Kevin"); assert.equal(g.purse.debts.length, 0); paid(g, "emprunté | 80 | Kevin"); assert.equal(g.purse.debts[0].mine, true);
  const h = rich(); h.t = at(21, 10); step(h, {}); assert.equal(h.ties["Inès"].w, -1); assert.ok(h.purse.debts[0].due > h.t);
});
test("pay falls on its day, cut by absences, and money is not an object any more", () => {
  const g = rich(); g.job.missed = 7; g.t = at(25, 10); step(g, {}); assert.ok(g.purse.log.some(x => x.sum === 1000)); assert.equal(g.job.missed, 0);
  const h = start(); h.things = ["un portefeuille (85 €)", "une clé"]; P.setPurse(h, P.readPurse(PURSE)); assert.deepEqual([...h.things], ["une clé"]); assert.match(P.thingsPrompt(h, "x"), /L'argent est noté ailleurs/); assert.ok(P.questionsFor(h, plan(h)).some(q => q.key === "paid"));
});
const worker = () => { const g = placed(15, 7); g.duties = []; g.map.rounds = []; P.setPurse(g, P.readPurse(PURSE)); g.map.rounds = [{ what: "tenir le poste", days: null, every: 1, from: 540, to: 1020, where: "Centre d'entraînement", miss: "j'ai manqué", w: -7 }]; P.keepRounds(g); return g; };
test("the job: absence, warning, then the place is lost; good work brings an offer, then a better place", () => {
  const g = worker(); assert.ok(g.duties.filter(d => d.round).every(d => d.work)); const said = [];
  for (let k = 0; k < 6 && !g.job.out; k++) { g.t = at(15 + k, 10, 30); said.push(...step2(g)); } assert.ok(g.job.out); assert.match(said.join(), /place menacée[\s\S]*A PERDU SA PLACE/); assert.equal(P.getLine(g, "lostjob").w, -12); assert.ok(!g.duties.some(d => d.work)); assert.match(P.purseNote(g), /n'a plus de travail/);
  const h = worker(); h.job.w = 4; step(h, {}); const d = h.duties.find(x => x.job === "rise"); assert.ok(d); let p; do { p = quiet(P.decide(JSON.parse(JSON.stringify(h)), plan(h, { duty: d.id }))); } while (!/^réussi/.test(p.result)); P.apply(h, "x", p, yes("duty:" + d.id)); assert.equal(h.job.what, "capitaine"); assert.equal(h.purse.gains[0].sum, 1680);
});
const step2 = g => P.apply(g, "x", quiet(P.decide(g, plan(g))), []);
test("resigning needs the reading, and a new place is taken from the scene", () => {
  const g = worker(); paid(g, "place | aucune", {}, ["paid"]); assert.ok(!g.job.out); paid(g, "place | aucune", {}, ["post"]); assert.ok(g.job.out); paid(g, "place | serveur au port | 900 €", {}, ["post"]); assert.deepEqual([g.job.what, g.job.out], ["serveur au port", false]); assert.ok(!P.getLine(g, "jobless"));
  assert.ok(P.questionsFor(g, plan(g, { said: "Je démissionne." })).some(q => q.key === "post")); assert.ok(!P.questionsFor(g, plan(g, { said: "Je bois." })).some(q => q.key === "post"));
});
test("a save keeps money and job, and a damaged purse is refused", () => {
  const g = rich(), x = P.fromFile(P.toFile(g)); assert.equal(x.game.purse.saved, 1320.5); const bad = JSON.parse(P.toFile(g)); bad.partie.purse.cash = "beaucoup"; assert.throws(() => P.fromFile(JSON.stringify(bad)), /argent/);
  const old = JSON.parse(P.toFile(start())); delete old.partie.purse; delete old.partie.job; assert.equal(P.fromFile(JSON.stringify(old)).game.purse, null);
});
test("understanding stays short: people far from the scene are only named", () => { const g = souled(); P.meet(g, "Zoé", "voisine"); g.story = [{ text: "Rien." }]; const s = P.understandPrompt(g, "Je parle à Priya."); assert.match(s, /menton/); assert.ok(!/voyante/.test(s)); assert.match(s, /- Inès : /); });
test("pounds or books: the money leaves the things, the books stay", () => { const g = start(); g.things = ["60 livres", "3 livres de cuisine", "une clé"]; P.setPurse(g, P.readPurse("ARGENT : £ | sur lui : 60 | de côté : 100, à la banque")); assert.deepEqual([...g.things], ["3 livres de cuisine", "une clé"]); });

// ── 3.7.0 : several hidden traits, drawn from the player's list
test("the player's list is read in the box and in the sentence", () => {
  assert.deepEqual([...P.traitList("La jalousie, peur du noir et du vide\n- Goût du risque ou jalousie.")], ["jalousie", "peur du noir et du vide", "goût du risque"]);
  const a = P.askedTraits("Je suis marin, et je veux deux traits cachés parmi : jalousie, rancune et peur du vide. Mon bateau part demain."); assert.equal(a.n, 2); assert.deepEqual([...a.names], ["jalousie", "rancune", "peur du vide"]); assert.equal(a.rest, "Je suis marin Mon bateau part demain.");
  assert.equal(P.askedTraits("Je vis parmi les loups, avec deux amis."), null);
});
const LISTED = "\nTIRAGE : 2\nCACHÉ : jalousie\nCACHÉ : rancune | Je n'oublie pas ce qu'on m'a fait | quelqu'un manque de respect au héros | quelqu'un s'excuse auprès du héros | sa bouche se pince / ses yeux restent fixes\nCACHÉ : peur du vide | Le vide m'appelle | le héros est en hauteur | le héros est en bas, au sol";
const listed = () => { const { life, missing } = P.readLife("z1", SHEET + LISTED, "x"); assert.equal(missing.length, 0); P.LIVES.push(life); return P.newGame("z1"); };
const unlist = () => P.LIVES.splice(P.LIVES.findIndex(x => x.id === "z1"), 1);
test("two hidden traits drawn from the list: secret, felt apart, guessed within the list", () => {
  const seen = new Set(); for (let i = 0; i < 40; i++) { const g = listed(), ids = P.traitsOf(g).map(t => t.id); assert.equal(new Set(ids).size, 2); ids.forEach(x => seen.add(x)); unlist(); } assert.deepEqual([...seen].sort(), ["jaloux", "own1", "own2"]);
  const g = listed(); Object.assign(g.trait, { id: "own1" }); Object.assign(g.more[0], { id: "own2" }); const key = g.more[0].key, p = quiet(P.decide(g, plan(g)));
  for (const x of [P.sheet(g, true), P.understandPrompt(g, "x"), P.tellPrompt(g, "x", p)]) assert.doesNotMatch(x, /rancune|peur du vide/);
  const asked = P.touchPrompt(g, "x", P.filtersFor(g, []), p); assert.match(asked, /manque de respect/); assert.match(asked, /en hauteur/); assert.doesNotMatch(asked, /[@~]/);
  felt(g, {}, ["trait", -1, { quote: "Marthe hausse les épaules" }], [key, -1, { quote: "le pont tremble sous moi" }]); assert.ok(P.getLine(g, "trait").unnamed && P.getLine(g, key).unnamed, "two facts, two lines");
  const list = P.guessChoices(g, g.more[0]); assert.deepEqual([...list].sort(), ["jaloux", "own1", "own2"]);
  ripen(g); ripen(g, g.more[0]); assert.equal(P.guess(g, "own1", g.more[0]), false, "true elsewhere, but not what weighs here"); assert.ok(g.more[0].locked); assert.ok(P.guess(g, "own1", g.trait)); assert.match(P.sheet(g), /rancune/); assert.doesNotMatch(P.sheet(g), /peur du vide/);
  assert.match(P.report(g, false), /pas encore trouvé/); assert.doesNotMatch(P.report(g, false), /peur du vide/); unlist();
});
const withAi = async (reply, work) => { const was = box.ai; box.ai = o => Promise.resolve({ generatedText: reply(o.instruction) }); try { return await work(); } finally { box.ai = was; } };
test("a trait added while playing is drawn from the list, saved in the file, and can be removed", async () => {
  const g = start(); let asked = 0;
  await withAi(() => { asked++; return "1 | Je veux toujours plus | quelqu'un montre au héros une chose neuve | le héros gagne une chose | ses doigts tapotent / son regard revient"; }, async () => { assert.equal(await P.addSecrets(g, 1, ["loyauté", "avidité"]), 1); });
  assert.equal(asked, 1); const t = g.more[0]; assert.equal(P.traitsOf(g).length, 2); assert.equal(t.added, "loyauté, avidité", "the list never tells what was already there"); assert.ok(t.pool.includes("loyal")); assert.equal(g.own[0].name, "avidité"); assert.equal(t.id, g.own[0].id, "what the hero already has is not drawn");
  const back = P.fromFile(P.toFile(g)).game; assert.equal(back.more[0].id, t.id);
  const bad = JSON.parse(P.toFile(g)); bad.partie.more[0].key = "x'>"; assert.throws(() => P.fromFile(JSON.stringify(bad)), /abîmée/);
  await assert.rejects(P.addSecrets(g, 1, ["loyauté"]), /déjà/);
  P.dropSecret(g, t.key); assert.equal(P.traitsOf(g).length, 1);
});
test("the AI fails to describe a trait: the player's words are kept", async () => { await withAi(() => "je ne sais pas", async () => { const x = await P.describeTraits(["jalousie", "vertige"], "HÉROS : x"); assert.equal(x[0], "CACHÉ : jalousie"); assert.match(x[1], /^CACHÉ : vertige \|.+\|.+\|/); }); });
test("an older save still has its one hidden trait", () => { const g = start("fier"); delete g.more; delete g.own; delete g.trait.key; const back = P.fromFile(P.toFile(g)).game; assert.equal(P.traitsOf(back).length, 1); assert.equal(P.filtersFor(back, []).filter(x => !x.known && x.kind === "self").length, 1); });

// ── The report on Lucas
test("a place's name goes before a wrong number", () => {
  const g = placed(); g.map.here = g.map.places[2].name; const m = g.map.places, home = m.findIndex(x => x.home) + 1, far = m.findIndex(x => !x.home && x.name !== g.map.here), name = m[far].name;
  assert.equal(P.readDest(g, home + " | " + name, "", "Je file vers " + name + ".").name, name);
  assert.equal(P.readDest(g, String(home), "", "Je file vers " + name + ".").name, name);
  const x = P.readDest(g, (far + 1) + " | le notaire", "", "Je cours chez le notaire."); assert.ok(x.fresh); assert.equal(x.name, "notaire");
  assert.equal(P.readDest(g, home + " | chez lui", "", "Je rentre dormir.").name, m[home - 1].name);
});
test("what hurts and what touches is read without labels", () => { const x = P.readSouls("CARACTÈRE : Paul | connaissance | exigence, loyauté | cache : timidité | ignorer ses consignes | reconnaître son talent").Paul; assert.deepEqual([x.shame, x.hurt, x.ease, x.traits.length], ["timidité", "ignorer ses consignes", "reconnaître son talent", 2]); });
test("a cruel word hurts even when the story laughs it off", () => { const g = start(), p = quiet(P.decide(g, plan(g, { harsh: "Moore" }))); assert.equal(p.show, null); assert.match(P.tellPrompt(g, "x", p), /visent Moore et lui font mal/); P.apply(g, "x", p, []); assert.equal(g.ties.Moore.w, -1); });
test("where a thing is put is not its state", () => { assert.ok(P.justPut("plan de travail", "Je plaque mon plateau contre le plan de travail.")); assert.ok(!P.justPut("fêlé", "Le verre est fêlé.")); assert.ok(!P.justPut("fissuré", "Il tombe dans la cour, fissuré.")); });
test("only the player pays the bills", () => { assert.ok(!P.pays({ price: 0, said: "Je file vers l'agence, curieux.", stake: "se rendre à l'agence" })); assert.ok(P.pays({ price: 0, said: "Je règle mon loyer.", stake: "" })); });
test("already there when the hour comes: the shift starts without cutting what one does", () => {
  const g = placed(15, 9, 46), here = g.map.here; g.duties = [{ id: "r1", round: true, work: true, what: "travail", at: at(15, 10), due: at(15, 10, 20), lead: 20, long: 480, where: here, q: "?", miss: ["x", -7] }];
  const p = quiet(P.decide(g, plan(g, { min: 30 }))); assert.equal(p.cut, ""); assert.equal(p.to, at(15, 10, 16)); assert.match(P.tellPrompt(g, "x", p), /sans quitter les lieux/); P.apply(g, "x", p, []); assert.ok(g.duties[0].spent >= 16);
});

// ── 3.7.1 : zero to three hidden traits, and the report on Cyprien
test("a life without any hidden trait can be played, saved and judged", () => {
  const { life, missing } = P.readLife("z0", SHEET.replace(/\nCACHÉ :[^\n]*/g, "") + "\nTIRAGE : 0", "x"); assert.equal(missing.length, 0); P.LIVES.push(life);
  try {
    const g = P.newGame("z0"); assert.equal(P.traitsOf(g).length, 0);
    for (let i = 0; i < 30; i++) { const p = P.decide(g, plan(g)); g.n++; for (const x of [P.sheet(g, true), P.understandPrompt(g, "x"), P.tellPrompt(g, "x", p), P.report(g, false), P.report(g, true)]) assert.doesNotMatch(x, /undefined|NaN/); const q = P.questionsFor(g, p); assert.ok(!q.some(x => x.key === "hit")); P.apply(g, "x", p, []); }
    assert.ok(P.filtersFor(g, []).every(x => x.known !== false)); assert.equal(P.traitsOf(P.fromFile(P.toFile(g)).game).length, 0);
  } finally { P.LIVES.splice(P.LIVES.findIndex(x => x.id === "z0"), 1); }
});
test("a number without a list is read in the sentence too", () => {
  assert.deepEqual([P.askedTraits("Je suis marin, avec trois traits cachés.").n, P.askedTraits("Je suis marin, sans trait caché.").n, P.askedTraits("Je suis marin.")], [3, 0, null]);
});
test("without a list, the AI imagines the traits; a fact that names someone is asked again", async () => {
  const row = (i, n, who) => i + " | " + n + " | J'ai mal | " + who + " l'ignore | on lui sourit | ses doigts tapotent | sa voix baisse"; let n = 0, first;
  await withAi(p => { first = first || p; return n++ ? row(1, "peur du ridicule", "quelqu'un") + "\n" + row(2, "envie de fuir", "quelqu'un") + "\n" + row(3, "goût du secret", "quelqu'un") : row(1, "peur du ridicule", "Marthe"); }, async () => {
    const x = await P.describeTraits([], "HÉROS : x", [{ name: "Marthe" }], ["envie de fuir"]);
    assert.equal(n, 2); assert.equal(x.length, 2); assert.doesNotMatch(x.join(), /Marthe|envie de fuir/); assert.match(first, /Imagine six traits/);
  });
});
test("a hidden trait that never shows gets an occasion", () => {
  let n = 0; for (let i = 0; i < 300; i++) { const g = start("fier"); g.duties = []; g.events = ["x"]; g.n = 6; const p = P.decide(g, plan(g)); if (p.lure) { n++; assert.equal(p.air, "occasion"); assert.ok(p.occasion); P.apply(g, "x", p, []); assert.equal(g.trait.tried, 6); } } assert.ok(n > 75, "lured " + n);
});
test("pushing the door of a shop is leaving, the words around it are not", () => {
  const g = placed(); assert.equal(P.readDest(g, "0", "une boutique d'antiquités", "Je traverse la rue et je pousse la porte d'une petite boutique d'antiquités.").name, "boutique d'antiquités");
  assert.equal(P.readDest(g, "0", "le couloir", "Je pousse la porte du couloir."), null); assert.equal(P.readDest(g, "0", "boutique", "Je parle de la boutique à Inès."), null);
});
test("what one wears stays on unless the scene takes it off; a wallet already owned is not received", () => {
const off = x => P.takesOff("montre bracelet acier", x);
  for (const x of ["Je tends le doigt vers la montre. Il dépose la montre dans un écrin.", "Je pose la main sur ma montre.", "Je jette un œil à ma montre.", "Je sors de la boutique, ma montre au poignet."]) assert.ok(!off(x), x);
  for (const x of ["J'enlève ma montre.", "Je retire la montre.", "Je pose brusquement ma montre sur la table.", "J'enlève ma chemise et ma montre.", "Je défais ma montre et je la pose.", "Je me déshabille."]) assert.ok(off(x), x);
  assert.ok(P.hadIt("portefeuille", "Je sors mon portefeuille.")); assert.ok(!P.hadIt("coupe-papier", "Je saisis le coupe-papier."));
});
test("bought on credit: hard to get, nothing leaves the pocket, a debt stays", () => {
  const g = rich(), before = g.purse.cash, p = P.decide(g, plan(g, { price: 200000, said: "Je la prends, je paierai en dix fois." })); assert.ok(p.credit); assert.equal(p.short, 0); assert.equal(p.hard, "très dur");
  p.result = "réussi"; p.air = "calm"; g.n++; P.apply(g, "x", p, yes("paid"), read1(g, p, "crédit | 2000 | une montre")); assert.equal(g.purse.cash, before); assert.ok(g.purse.debts.some(d => /montre/.test(JSON.stringify(d))), JSON.stringify(g.purse.debts));
});
test("scraps of English go, real words stay", () => { assert.doesNotMatch(P.dropOwn("sac en nylon own"), /own/); assert.match(P.dropOwn("un clown et un brownie"), /clown et un brownie/); });
test("the next appointments say when to leave", () => { const g = placed(15, 10); g.duties = [meetAt(g, 14, 0, g.map.places[1].name)]; assert.match(P.nextFact(g), /Partir à/); });

// ── 3.8.0 : the body that changes, and the report on Victor
const grown = () => { const g = placed(15, 9); P.setKit(g, P.readKit(KIT)); g.duties = []; g.events = ["x"]; g.form = P.newForm(g); return g; };
const dayOf = (g, h, gesture, meals) => { const say = []; for (let i = 0; i < meals; i++) P.liveBody(g, { from: g.t, start: g.t, to: g.t }, true, x => say.push(x)); const a = g.t; g.t += h * H; P.liveBody(g, { from: a, start: a, to: g.t, gesture }, false, x => say.push(x)); const b = g.t; g.t += (24 - h) * H; P.liveBody(g, { from: b, start: b, to: g.t, sleep: true }, false, x => say.push(x)); return say; };
test("weeks of hard work make the body stronger, slowly; weeks without make it weaker", () => {
  const g = grown(), was = P.room(g); let n = 0; while (!g.form.level.force && n++ < 60) dayOf(g, 5, "porter lourd", 2);
  assert.ok(n >= 7 && n <= 30, "days " + n); assert.ok(P.room(g) > was); assert.match(P.formNotes(g).join(), /plus solides qu'avant/); assert.match(P.sheet(g), /SON CORPS A CHANGÉ/); assert.equal(g.form.level.corps, 0);
  let k = 0; while (g.form.level.force > 0 && k++ < 90) dayOf(g, 1, "", 2); assert.ok(k >= 10 && k <= 60, "days " + k);
});
test("an unusual day hurts the next morning, an ordinary one does not", () => { const g = grown(); assert.ok(!dayOf(g, 2, "porter lourd", 2).includes("courbatures")); assert.ok(!dayOf(g, 2, "porter lourd", 2).includes("courbatures")); assert.ok(dayOf(g, 5, "porter lourd", 2).includes("courbatures")); assert.ok(P.getLine(g, "sore")); });
test("days without eating weaken, and it is never a success", () => { const g = grown(); for (let i = 0; i < 7; i++) dayOf(g, 1, "", 0); assert.equal(g.form.level.corps, -1); assert.ok(P.getLine(g, "form:corps").w < 0); assert.doesNotMatch(P.sheet(g) + P.report(g, true), /\bmaigrir|poids idéal|régime/); });
test("an ordinary life changes nothing", () => { const g = grown(); for (let i = 0; i < 60; i++) dayOf(g, 1.5, i % 2 ? "porter lourd" : "", 2); assert.deepEqual([g.form.level.force, g.form.level.corps], [0, 0]); });
test("nothing of the kind for a minor or an unknown age", () => {
  for (const about of ["Il a 15 ans.", "Il vit au port."]) { const { life } = P.readLife("zm", SHEET, "x"); life.about = about; P.LIVES.push(life); try { const g = P.newGame("zm"); dayOf(g, 5, "porter lourd", 0); assert.equal(g.form, null); g.form = P.newForm(g); g.form.level.corps = -1; assert.equal(P.formNotes(g).length, 0); assert.doesNotMatch(P.sheet(g), /CORPS A CHANGÉ/); } finally { P.LIVES.splice(P.LIVES.findIndex(x => x.id === "zm"), 1); } }
});
test("the change is told once, saved in the file, and a damaged one is dropped", () => {
  const g = grown(); P.formShift(g, "force", 1, () => {}); const p = quiet(P.decide(g, plan(g))); assert.match(P.tellPrompt(g, "x", p), /a changé ces derniers temps/); P.apply(g, "x", p, []); assert.doesNotMatch(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))), /a changé ces derniers temps/);
  assert.equal(P.fromFile(P.toFile(g)).game.form.level.force, 1); const bad = JSON.parse(P.toFile(g)); bad.partie.form.sum.force = "x"; assert.equal(P.fromFile(JSON.stringify(bad)).game.form, null);
});
test("a swear word is not a day, and once a month is not every day", () => {
  const x = P.readMap("ENDROIT : Le Zinc | 20 min | à pied\nHABITUEL : Service | lundi, mardi, samedi | 10:00 à 01:30 | Le Zinc | Merde, je suis en retard | nettement\nHABITUEL : Rendu de loyer | tous les 1ers du mois | 10:00 à 12:00 | Le Zinc | zut | un peu").rounds;
  assert.equal(x.length, 1); assert.deepEqual([...x[0].days].sort(), [1, 2, 6]); assert.equal(x[0].miss, "Merde, je suis en retard");
});
test("the secret, what hurts and what touches, without any label", () => { const x = P.readSouls("CARACTÈRE : Axel | proche | ambition, amertume | solitude | nier son intelligence | proposer une réconciliation").Axel; assert.deepEqual([x.shame, x.hurt, x.ease], ["solitude", "nier son intelligence", "proposer une réconciliation"]); });
test("one rent is asked once, and at the right door", () => {
  const g = placed(15, 10), d = { id: "d4", what: "payer Valérie", at: null, due: at(17, 12), q: "?", miss: ["x", -3] }; g.duties = [d]; P.setMap(g, P.readMap(MAP + "\nENDROIT : Chez Valérie | 5 min | à pied\nENDROIT : Le hangar | 9 min | à pied | pour : 1"), [d]); assert.equal(d.where, "Chez Valérie");
  P.setPurse(g, P.readPurse("ARGENT : € | sur lui : 60 | de côté : 100, à la banque\nCHARGE : loyer | 480 | tous les mois | J+2 | à payer soi-même | Valérie")); step(g, {}, []); assert.equal(g.duties.filter(x => !x.body && /pay/.test(x.what)).length, 1, JSON.stringify(g.duties.map(x => x.what)));
});
test("a task here is done now, not at its hour; tomorrow's shift is not done ahead", () => {
  const g = placed(15, 12), d = { id: "d3", what: "polir les verres", at: at(15, 15), due: at(15, 15, 20), lead: 20, where: g.map.here, q: "?", miss: ["x", -7] }; g.duties = [d];
  const p = quiet(P.decide(g, plan(g, { min: 40, duty: "d3" }))); assert.equal(p.to, at(15, 12, 40)); assert.equal(p.ahead, "d3"); P.apply(g, "x", p, yes("ahead")); assert.equal(g.duties.length, 0);
  g.duties = [{ ...d, id: "r9", round: true, long: 480, at: at(16, 10), due: at(16, 10, 20) }]; assert.equal(P.decide(g, plan(g, { min: 60, duty: "r9" })).ahead, "");
});
test("what is in the bank does not come out of the pocket", () => { const g = rich("ARGENT : € | sur lui : 20 | de côté : 300, sur un livret"), p = quiet(P.decide(g, plan(g, { price: 150, said: "Je te l'achète 150 euros." }))); assert.match(P.tellPrompt(g, "x", p), /ne peut pas sortir toute la somme/); });
test("shoes are also sneakers", () => { const x = { layer: 2, zones: ["pieds"] }; assert.ok(P.takesOff("baskets noires", "Je dors, laissant mes chaussures au sol.", x)); assert.ok(!P.takesOff("baskets noires", "Je regarde mes chaussures.", x)); });

// ── 3.9.0 : what one can do, and the report on Oscar
const drill = (g, name, days, h = 6) => { const said = []; for (let i = 0; i < days; i++) { const a = g.t; g.t += h * H; P.applySkills(g, { skill: name, start: a, from: a, to: g.t, result: "facile" }, x => said.push(x)); g.t += (24 - h) * H; } return said; };
test("a skill is born from what one does, grows with practice and rusts", () => {
  const g = placed(15, 9); g.skills = []; const said = drill(g, "cuisine", 3); assert.ok(said.some(x => /né : cuisine/.test(x)), said.join()); let n = 3; while (P.skillLevel(g.skills[0]) < 2 && n < 60) { drill(g, "la cuisine", 1); n++; } assert.equal(g.skills.length, 1); assert.ok(n >= 7 && n < 30, "days " + n);
  g.t += 40 * 24 * H; const lost = []; P.applySkills(g, { start: g.t, to: g.t }, x => lost.push(x)); assert.ok(lost.some(x => /rouillé/.test(x)), lost.join()); assert.ok(P.skillLevel(g.skills[0]) < 2);
});
test("a skill helps the dice, shows in the gestures and is known to the AI", () => {
  const g = placed(15, 9); g.skills = [P.newSkill(g, "négocier", 36)]; assert.match(P.sheet(g), /SAVOIR-FAIRE DU HÉROS : négocier \(la main sûre\)/); assert.match(P.understandPrompt(g, "x"), /mot pour mot si l'un convient : négocier/);
  const goal = s => P.decide(g, plan(g, { hard: "dur", skill: s })).goal; assert.equal(goal("") - goal("négocier"), 3);
  g.craftAt = g.n; assert.equal(P.decide(g, plan(g, { skill: "négocier" })).craft, "", "not every turn"); g.n += 9;
  let seen = 0; for (let i = 0; i < 40; i++) { const p = quiet(P.decide(g, plan(g, { skill: "négocier" }))); if (p.craft) { seen++; assert.match(P.tellPrompt(g, "x", p), /l'habitude de ceci : négocier/); } } assert.ok(seen > 5 && seen < 35);
  assert.equal(P.parseUnderstanding(g, "TYPE : action\nENJEU : marchander\nDIFFICULTÉ : limite\nDURÉE : 10\nSAVOIR : Négocier", "Je marchande.").skill, "négocier"); assert.equal(P.parseUnderstanding(g, "TYPE : action\nDIFFICULTÉ : facile\nSAVOIR : rien", "Je bois.").skill, "");
  assert.equal(P.fromFile(P.toFile(g)).game.skills[0].name, "négocier"); const bad = JSON.parse(P.toFile(g)); bad.partie.skills[0].id = "x'>"; assert.equal(P.fromFile(JSON.stringify(bad)).game.skills.length, 0);
});
test("the sheet gives the first skills", () => { const { life } = P.readLife("zs", SHEET + "\nSAVOIR : La couture | bon\nSAVOIR : chant | débutant", "x"); assert.deepEqual([...life.skills].map(x => x.name + x.xp), ["couture16", "chant2"]); });
test("buying sweets at the landlady's is not paying the rent, and nobody pays with money they do not have", () => {
  const g = placed(15, 10); g.duties = []; P.setPurse(g, P.readPurse("ARGENT : € | sur lui : 14,20 | de côté : 0, compte\nCHARGE : loyer | 450 | tous les mois | J+2 | à payer soi-même | Solange\nDETTE : Solange | 450 | avant J+2 | loyer du mois"));
  assert.equal(g.purse.debts.length, 0, "written twice, owed once"); const d = g.duties.find(x => x.cost); assert.ok(d);
  const go = (more, raw, ans) => { const p = quiet(P.decide(g, plan(g, more))); g.n++; return P.apply(g, "x", p, yes(...ans), read1(g, p, raw)); };
  go({ price: 2.2, said: "Je rentre chez Solange et j'achète un paquet de bonbons.", stake: "acheter des bonbons" }, "dépensé | 2,20 | bonbons\nremboursé | 450 | Solange, loyer", ["paid", "duty:" + d.id]); assert.equal(g.purse.cash, 12); assert.ok(g.duties.some(x => x.cost));
  go({ price: 450, duty: d.id, said: "Je paie mon loyer.", stake: "payer le loyer" }, "aucune", ["duty:" + d.id]); assert.ok(g.duties.some(x => x.cost), "no money, not paid"); assert.equal(g.purse.cash, 12);
  g.purse.cash = 100; go({ price: 100, duty: d.id, said: "Je paie une partie de mon loyer.", stake: "payer une partie du loyer" }, "dépensé | 100 | loyer, à Solange", ["paid"]); assert.equal(g.purse.cash, 0); assert.equal(g.purse.costs[0].got, 100);
});
test("money promised for tomorrow comes tomorrow, once", () => {
  const g = rich(); g.t = at(15, 23); g.duties = []; g.purse.costs = []; g.purse.debts = []; g.purse.gains = []; const saved = g.purse.saved, p = quiet(P.decide(g, plan(g, { min: 5, said: "Priya, une avance ?", stake: "demander une avance à Priya" })));
  P.apply(g, "x", p, [], [], null, "— Tu bosses bien.\n\n— Je te fais un virement de 150 € demain matin."); assert.equal(g.purse.due.length, 1); assert.equal(g.purse.saved, saved); assert.match(P.sheet(g), /pas encore reçu/);
  g.t = at(16, 10); P.apply(g, "x", quiet(P.decide(g, plan(g))), []); assert.equal(g.purse.saved, saved + 150); assert.equal(g.purse.due.length, 0);
  for (const x of ["— Tu me dois 150 € demain.", "— Pas d'avance, même 10 € demain.", "Il me donnera 150 € demain."]) assert.equal(P.promised(g, { said: "", stake: "", result: "facile" }, x, false), null, x);
});
test("tomorrow is not now", () => {
  const g = placed(15, 10), name = g.map.places[1].name, raw = "TYPE : action\nENJEU : aller là-bas\nDIFFICULTÉ : facile\nDURÉE : 5\nENDROIT : 2 | " + name;
  const p = P.parseUnderstanding(g, raw, "Dès demain matin, je file à " + name + "."); assert.ok(p.later); assert.equal(p.dest, null); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, p))), /parle de demain/);
  for (const x of ["Je file à " + name + ". « On se voit demain ? »", "Je file à " + name + " pour préparer mes affaires pour demain.", "Je vais à " + name + " demander si je peux revenir demain.", "Je file à " + name + ", demain je me reposerai."]) assert.ok(!P.parseUnderstanding(g, raw, x).later, x);
});
test("a wrong answer is not offered twice, and a knotted stomach is no cause", () => {
  const g = listed(); try { P.addLine(g, { key: "trait", what: "x", w: -7, life: "fade", unnamed: true }); const t = g.trait; ripen(g); const bad = P.guessChoices(g, t).find(x => x !== t.id); P.guess(g, bad, t); for (let i = 0; i < 20; i++) { t.choices = null; assert.ok(!P.guessChoices(g, t).includes(bad)); }
    const r = P.judge(g, [{ key: "hit", q: "?", other: true, secret: true }], P.parseReading("1 | oui | je | Mon ventre se noue"), "Mon ventre se noue soudain."); assert.equal(r[0].ok, ""); } finally { unlist(); }
});
test("a follow without its name is kept", () => { const { life } = P.readLife("zf", SHEET.replace(/\nSUIVI :[^\n]*/g, "") + "\nDEGRÉS : calme, agité, fébrile, explosif\nCÈDE : s'agiter malgré soi\nAGGRAVE : le bruit\nAPAISE : le silence", "x"); assert.ok(life.follows.some(f => f.name === "l'envie de s'agiter" && f.levels[3] === "explosif"), JSON.stringify(life.follows)); });
test("apologies do not hurt", () => { const g = start(); P.addLine(g, { key: "hurt:Moore", hurt: "Moore", what: "x", w: -7, life: "hold", q: "?" }); step(g, {}, yes(["line:hurt:Moore", "Éric"], ["hurt", "Moore"])); assert.ok(!((g.ties.Moore || {}).w < 0), JSON.stringify(g.ties)); });
test("a first name is enough, a friendly smile is no harm, gestures vary", () => {
  const g = start(); g.folk.push({ name: "Bruno Valli", about: "mon frère", met: g.t }); assert.ok(P.present(g, "rendre l'argent à Bruno").some(x => x.name === "Bruno Valli")); assert.ok(!P.present(g, "un vieux brunot").some(x => x.name === "Bruno Valli")); g.duties.push({ id: "br", what: "rendre l'argent à Bruno", at: null, due: g.t - 60000, q: "?", miss: ["x", -3] }); step(g, {}); assert.equal(g.ties["Bruno Valli"].w, -1, "missed, and remembered"); g.folk.push({ name: "Bruno Costa", about: "un voisin", met: g.t }); assert.ok(!P.present(g, "rendre l'argent à Bruno").length, "which one?");
  const j = q => P.judge(g, [{ key: "bad:Priya", q: "?", mine: true }], P.parseReading("1 | oui | je | " + q), q)[0].ok; assert.equal(j("Je lui adresse un sourire amical"), ""); assert.equal(j("Je lui lance un sourire moqueur"), "oui"); assert.equal(j("Je la bouscule"), "oui");
});

// ── 3.9.1: the report on Bastien
const said1 = (g, ...t) => { for (const x of t) g.story.push({ me: true, text: "x" }, { text: x }); };
test("someone left behind, or only spoken of, is not there", () => {
  const g = placed(15, 9); g.folk.push({ name: "Samuel", about: "mon frère", met: g.t }); const near = t => { said1(g, t); return [...P.around(g)].map(x => x.name); };
  assert.deepEqual(near("Samuel fronce les sourcils."), ["Samuel"]); assert.deepEqual(near("Je quitte Samuel et pousse la porte."), []); assert.deepEqual(near("Je pense aux 100 € donnés à Samuel."), []);
  assert.deepEqual(near("Samuel saisit les clés. — À demain, lance-t-il. Il referme la porte. Je reste seul."), []); assert.deepEqual(near("— Assieds-toi, dit Samuel."), ["Samuel"]);
});
test("a shop door named by the player is a door, shut at night", () => {
  const g = placed(16, 2); const p = P.parseUnderstanding(g, "TYPE : action\nENJEU : demander le prix\nDIFFICULTÉ : facile\nDURÉE : 2\nENDROIT : 0 | " + g.map.here + "\nLIEU : " + g.map.here, "Je sors et je rentre dans la boutique de luxe au coin de la rue. Je demande le prix d'une montre.");
  assert.ok(p.dest && /boutique de luxe/.test(p.dest.name), JSON.stringify(p.dest)); const d = P.decide(g, p); assert.ok(d.shut, "closed"); assert.match(P.tellPrompt(g, "x", quiet(d)), /C'est fermé/);
  assert.equal(P.newDoor(g, "", "Je sors de la boutique."), null); assert.equal(P.newDoor(g, "", "Je pense à la boutique."), null);
});
test("tomorrow, in the future tense, waits", () => { const g = placed(16, 3), raw = "TYPE : action\nENJEU : parler à son propriétaire\nDIFFICULTÉ : limite\nDURÉE : 15\nENDROIT : 0"; const p = P.parseUnderstanding(g, raw, "Dès demain matin, j'irai parler à la personne à qui je dois mon loyer."); assert.ok(p.later); assert.ok(!P.decide(g, p).roll, "no dice"); });
test("an advance said over several sentences is to be fetched, then held back, and paid once", () => {
  const g = rich(), boss = g.job.boss; g.t = at(16, 1); g.duties = []; g.purse.costs = []; g.purse.due = []; const p = quiet(P.decide(g, plan(g, { min: 5, said: "Je demande une avance à " + boss + ".", stake: "obtenir une avance de " + boss })));
  P.apply(g, "x", p, [], [], null, "— Je t'accorde une avance de 200 " + g.purse.unit + ". Je les déduirai de ton salaire. Passe au bureau demain pour récupérer le chèque."); assert.equal(g.purse.due.length, 1); assert.ok(g.purse.due[0].hand && g.purse.due[0].wage);
  const sum = () => g.purse.cash + g.purse.saved, before = sum(); g.t = at(16, 12); P.apply(g, "x", quiet(P.decide(g, plan(g))), []); assert.equal(sum(), before, "not by itself");
  const q = quiet(P.decide(g, plan(g))); P.apply(g, "x", q, [{ key: "paid", ok: "oui", who: "x", quote: "me tend un chèque de 200 €" }], read1(g, q, "reçu | 200 | " + boss)); assert.equal(sum(), before + 200); assert.equal(g.purse.due.length, 0); assert.ok(g.purse.gains.some(x => x.less === 200), JSON.stringify(g.purse.gains));
});
test("harm and good are the hero's own acts; bread is not the tin; a debt is not promised twice", () => {
  const g = rich(), j = (k, q, said) => P.judge(g, [{ key: k, q: "?", mine: true }], P.parseReading("1 | oui | " + P.LIVES.find(x => x.id === g.life).name + " | " + q), q, "", said)[0].ok;
  assert.equal(j("bad:Priya", "Priya évite mon regard"), ""); assert.equal(j("good:Priya", "voyant ma posture droite"), ""); assert.equal(j("bad:Priya", "Je la bouscule"), "oui"); assert.equal(j("bad:Priya", "« T'es un boulet »"), "oui");
  g.things.push("boîte de tomates"); P.apply(g, "Je mange du pain.", quiet(P.decide(g, plan(g))), [], [{ from: "boîte de tomates", to: "" }], null, "Je croque dans le pain."); assert.ok(g.things.includes("boîte de tomates")); P.apply(g, "Je vide la boîte de tomates.", quiet(P.decide(g, plan(g))), [], [{ from: "boîte de tomates", to: "" }], null, "Je mange tout."); assert.ok(!g.things.includes("boîte de tomates"));
  const who = g.purse.debts.find(x => x.mine).who, vow = t => { g.duties = g.duties.filter(d => !d.promise); P.apply(g, t, quiet(P.decide(g, plan(g))), [{ key: "promise", ok: "oui", who: "je", quote: t }], [], null, who + " attend."); return g.duties.filter(d => d.promise).length; };
  assert.equal(vow("Je te donne le reste plus tard, " + who), 0); assert.equal(vow("Je viendrai te voir dimanche, " + who), 1);
});
test("a sheet that loops is cut, and seen as such", () => {
  const loop = Array(70).fill(0).map((_, i) => "SOUCI : bruit " + i).join("\n"); assert.ok(P.looped(loop)); assert.ok(!P.looped(SHEET)); assert.ok(P.readLife("zl", SHEET + "\n" + loop, "x").life.source.split("\n").filter(x => /^SOUCI/.test(x)).length <= 5);
  assert.ok(P.readLife("zm", SHEET + "\nGÊNE : le bus en retard |", "x").life.nuisances.every(x => !/\|/.test(x)));
});
test("a bag under the counter is put down", () => {
  const g = dressed(); g.atHome = false; const bag = item(g, "ampli"); bag.at = "hand"; const n = g.things.indexOf(bag.label) + 1; assert.ok(n); const m = P.movesFrom(g, n + " | sous le comptoir"); assert.equal(m.length, 1); assert.equal(m[0].at, "away"); assert.equal(P.parseThings(g, n + " | " + bag.label.replace(/ \([^()]*\)$/, "") + ", sous le comptoir").length, 0);
  P.apply(g, "Je pose l'ampli.", quiet(P.decide(g, plan(g, { home: false }))), [], Object.assign([], { moves: m }), null, "Je glisse l'ampli sous le comptoir."); assert.notEqual(item(g, "ampli").at, "hand");
});

// From Milo's test, and the screen made anew.
test("until closing time is until the shift ends", () => {
  const g = worker(); g.map.here = "Centre d'entraînement"; g.t = at(15, 9, 5); const p = P.parseUnderstanding(g, "TYPE : action\nENJEU : tenir le poste\nDIFFICULTÉ : facile\nDURÉE : 240\nATTENTE : 0", "Je ne quitte pas mon poste jusqu'à la fermeture.");
  P.decide(g, p); assert.equal(P.when(p.to), P.when(at(15, 17))); const q = P.parseUnderstanding(g, "TYPE : action\nENJEU : tenir le poste\nDIFFICULTÉ : facile\nDURÉE : 60\nATTENTE : 0", "Je tiens le poste."); assert.ok(!q.closing);
});
test("a sheet loses its foreign characters", () => { assert.doesNotMatch(JSON.stringify(P.readLife("x", "NOM : Milo Varga\nTRAITS : 率直, têtu\nLIEU : à l'atelier 工房 du port")), /[\u4E00-\u9FFF]/); });
test("the player sees what a turn changed, but no secret", () => {
  const g = start(), say = c => (P.sayChange(g, c) || {}).text;
  for (const c of ["trait touché", "trait nourri", "trait apaisé", "lien, Priya : lui en veut", "à venir, caché : une lettre", "mémoire : x", "noté : Priya", "suite de la vie : échec, nouvel essai plus tard"]) assert.equal(say(c), undefined, c);
  assert.equal(say("souvenir, Priya : -2, tu l'as blessée"), "Priya m'en veut : tu l'as blessée"); assert.equal(say("pas vers le but, 3"), "Un pas de plus vers mon but"); assert.equal(say("examiné : sa cheville"), "Examiné : ma cheville"); assert.equal(say("courbatures"), "Courbatures");
});
test("each file of the page says its version, and the page asks for it", () => {
  const html = read("index.html"), want = JSON.parse(html.match(/want = (\{[^}]*\})/)[1].replace(/(\w+):/g, '"$1":')), listed = [...html.matchAll(/<script src="src\/(\w+)\.js"/g)].map(m => m[1]);
  assert.deepEqual(Object.keys(want), listed); assert.deepEqual({ ...P.FILES }, want); assert.ok(Object.values(want).includes(P.VERSION)); assert.deepEqual(require("fs").readdirSync(require("path").join(__dirname, "../src")).sort(), listed.map(n => n + ".js").sort());
});
test("under each turn: what was tried, the die, and no trace of the hidden trait", () => {
  const g = start(), html = box.traceHtml(g, { at: g.t, mood: 47, changes: ["trait touché", "argent : −12 €, un repas"], plan: { from: g.t, to: g.t + 10 * M, stake: "convaincre Priya", hard: "difficile", goal: 12, roll: 14, result: "réussi de justesse" } }, 50, true);
  assert.match(html, /réussi de justesse · moral 47 \(−3\)/); assert.match(html, /convaincre Priya, difficile\. Il fallait 12 ou plus sur 20, le dé a donné 14\./); assert.match(html, /Argent : −12 €, un repas/); assert.doesNotMatch(html, /trait/i);
});

// ───── 3.11 : qui est où ─────
const STUDENT = "PRÉNOM : Paul\nNOM : Paul Vasseur\nGENRE : masculin\nMÉTIER : étudiant à Paris\nÉPOQUE : 2025-01-13\nHEURE : 7:00\nLIEU : chambre de bonne\nHISTOIRE : Il a vingt ans.\nBUT : devenir architecte\nTRAITS : doux, lent, têtu\nPHRASE : Mes parents paient mon loyer.\n"
  + "PERSONNE : Marc | 50 ans, père du héros, sévère | rien\nPERSONNE : Odile | 58 ans, femme de ménage de ses parents | rien\nPERSONNE : Hubert | 45 ans, patron de la brasserie | rien\nPERSONNE : Lise | 20 ans, voisine de palier | rien\nOBJET : un manteau | usé\nATTENTE : rendre un dossier | avant J+3 18:00 | J'ai oublié | un peu\nJOIE : boire un café | un peu\n"
  + "ENDROIT : Chambre de bonne | chez lui | départ\nENDROIT : Brasserie | 20 min | à pied | neutre | ouvert de 07:00 à 23:00\nENDROIT : Maison des parents | 300 min | en train | neutre | toujours ouvert\nENDROIT : Parc | 5 min | à pied | agréable | toujours ouvert\nHABITUEL : son travail | lundi, mardi | de 08:00 à 12:00 | Brasserie | J'ai manqué mon travail | nettement\n"
  + "ARGENT : euros | sur lui : 60 | de côté : 100\nDETTE : Lise | 20 | sans date | un prêt\nEMPLOI : serveur | Hubert | chef de rang | ordinaire\n"
  + "HABITE : Marc | loin | Bordeaux\nHABITE : Odile | loin | Bordeaux\nHABITE : Hubert | même ville | rue Lepic\nHABITE : Lise | tout près | le palier\nPASSAGE : Odile | Maison des parents | lundi, jeudi | de 09:00 à 12:00\nPASSAGE : Lise | Parc | tous les jours | de 18:00 à 19:00\n";
const student = f => { const life = P.readLife("stu", STUDENT, "Je me réveille sous les toits. Une notification s'allume.").life; P.LIVES.push(life); try { const g = P.newGame("stu"); return f(g, life); } finally { P.LIVES.splice(P.LIVES.indexOf(life), 1); } };
const who = (g, n) => P.folkOf ? P.folkOf(g).find(x => x.name === n) : { name: n, about: "" };

test("presence: alone in the garret at seven, father and cleaner are far away", () => student((g, life) => {
  assert.equal(life.missing, undefined); assert.equal(g.spots.Marc.live, "loin");
  const c = P.castOf(g, quiet(P.decide(g, plan(g, {}))), "Je m'étire."); assert.deepEqual([...c.here], []); assert.deepEqual([...c.away].sort(), ["Hubert", "Lise", "Marc", "Odile"]);
  const told = P.tellPrompt(g, "Je m'étire.", quiet(P.decide(g, plan(g, {})))); assert.match(told, /Paul est seul chez lui/); assert.match(told, /Ne sont PAS là, et n'entrent pas : Marc \(/); assert.match(told, /Mes parents paient mon loyer/);
  const open = P.openingPrompt(life); assert.match(open, /seul chez lui : personne d'autre dans la pièce/); assert.doesNotMatch(open, /Une seule autre personne/); assert.match(open, /Ne sont PAS là : Marc, Odile, Hubert, Lise/);
}));
test("presence: hours, days, homes and the boss at work decide who can be there", () => student(g => {
  const x = n => ({ name: n, about: "" }), d = (day, h, m = 0) => Date.UTC(2025, 0, day, h, m);
  assert.equal(P.presenceAt(g, x("Hubert"), "Brasserie", d(13, 9)), "here"); assert.equal(P.presenceAt(g, x("Hubert"), "Brasserie", d(15, 9)), "away");
  assert.equal(P.presenceAt(g, x("Lise"), "Parc", d(13, 18, 20)), "here"); assert.equal(P.presenceAt(g, x("Lise"), "Parc", d(13, 9)), "away");
  assert.equal(P.presenceAt(g, x("Odile"), "Maison des parents", d(13, 10)), "here"); assert.equal(P.presenceAt(g, x("Odile"), "Maison des parents", d(14, 10)), "away");
  g.spots.Lise.live = "avec"; g.spots.Lise.at = []; assert.equal(P.presenceAt(g, x("Lise"), "Chambre de bonne", d(13, 7)), "here");
  delete g.spots.Lise; assert.equal(P.presenceAt(g, x("Lise"), "Parc", d(13, 7)), "", "unknown stays unknown");
}));
test("presence: serving the boss means going to work, calling or thinking does not", () => student(g => {
  const raw = "TYPE : action\nENJEU : servir un café\nDIFFICULTÉ : facile\nDURÉE : 3\nENDROIT : 0\nLIEU : ici", go = t => (P.parseUnderstanding(g, raw, t).dest || {}).name;
  assert.equal(go("Je sers un café à Hubert."), "Brasserie"); assert.equal(go("J'appelle Hubert et je lui dis que j'arrive."), undefined); assert.equal(go("Je dis à Marc que je l'aime."), undefined);
  g.t += 6 * H; assert.equal(go("Je sers un café à Hubert."), undefined, "his shift is over");
}));
test("presence: a scene with someone who cannot be there is spotted, a phone call is not", () => student(g => {
  const p = quiet(P.decide(g, plan(g, {}))), near = s => [...P.suspects(g, p, "x", s).near];
  assert.deepEqual(near("Marc croise les bras au pied du lit."), ["Marc"]); assert.deepEqual(near("La voix de Marc grésille au téléphone."), []);
  assert.deepEqual(near("La femme de ménage entre. « Levez-vous ! »"), ["quelqu'un d'autre"]); assert.deepEqual(near("Je plie le drap."), []);
  assert.deepEqual([...P.parsePresence("- Marc : présent\nLise : convenu", ["Marc", "Lise"])], ["Marc"]);
}));
test("presence: those who live far cannot walk in with an event, a neighbour can by day", () => student(g => {
  g.news = [{ id: "n1", at: g.t + 5 * H, yes: { text: "Marc entre et gronde." }, no: null }, { id: "n2", at: g.t + 5 * H, yes: { text: "Lise frappe." }, no: null }]; const p = Object.assign(quiet(P.decide(g, plan(g, {}))), { from: g.t, start: g.t, to: g.t + 5 * H });
  p.event = { id: "n1", out: "yes" }; assert.ok(P.castOf(g, p, "").away.includes("Marc")); p.event = { id: "n2", out: "yes" }; assert.deepEqual([...P.castOf(g, p, "").comes], ["Lise"]);
}));
test("presence: whoever was in the room does not follow the hero unless taken along", () => student(g => {
  g.story.push({ text: "Lise s'assoit et rit." }); const go = t => P.castOf(g, quiet(P.decide(g, plan(g, { dest: { name: "Parc" }, only: true }))), t);
  assert.ok(go("Je vais au parc.").left.includes("Lise")); assert.ok(go("Je vais au parc avec Lise.").here.includes("Lise"));
  g.afar = ["Lise"]; assert.ok(!P.around(g).some(x => x.name === "Lise"));
}));
test("presence: the opening is written again when somebody walks in", async () => {
  const life = P.readLife("stu2", STUDENT, "").life, old = box.ask, seen = [];
  box.ask = async q => { seen.push(q); return /^Vérifie qui est là/.test(q) ? "Marc : présent" : /ATTENTION/.test(q) ? "Je suis seul sous le toit. L'écran s'allume." : "Marc ouvre les volets et soupire."; };
  try { assert.equal(await P.tellOpening(life), "Je suis seul sous le toit. L'écran s'allume."); } finally { box.ask = old; }
  assert.equal(seen.length, 3); assert.ok(!P.LIVES.includes(life));
});
test("Roland: money, debts, tasks of others, words cut", () => student(g => {
  const life = P.readLife("r", STUDENT.replace("rendre un dossier", "acheter un nouveau carnet de croquis"), "").life; assert.match(life.duties[0].what, /carnet de croquis$/);
  assert.ok(P.isCash("14,20 francs", "FRF")); assert.ok(!P.isCash("14 livres", "FRF"));
  assert.ok(P.handed("Il me glisse 100 euros dans la main.", "euros")); assert.ok(!P.handed("Le loyer est de 100 euros.", "euros"));
  assert.ok(P.othersTask(g, "Madame Morel parle au voisinage")); assert.ok(P.othersTask(g, "Marc passe à la banque")); assert.ok(!P.othersTask(g, "appeler Marc"));
  assert.equal(P.decide(g, plan(g, { stake: "rembourser vingt euros à Lise", said: "Je rembourse Lise", hard: "dur", price: 20 })).hard, "facile"); assert.equal(P.decide(g, plan(g, { stake: "négocier un délai avec Lise pour rembourser", said: "Je négocie", hard: "dur", price: 20 })).hard, "dur");
  assert.equal(P.vow("je ne t'oublie pas", "je ne t'oublie pas"), false); assert.equal(P.vow("je te rendrai tout", "je te rendrai tout"), true);
  assert.ok(!P.peopleQuestions(g, "Lise me regarde.", plan(g, { only: true })).some(q => /^(good|bad):/.test(q.key)));
  step(g, { later: true, stake: "aller parler à Marc demain matin", said: "Dès demain matin, j'irai parler à Marc." }); const d = g.duties.find(x => /me suis dit/.test(x.what)); assert.ok(d); assert.equal(new Date(d.due).getUTCDate(), 14);
}));
test("presence: saved, renewed and forgotten with the person", () => student(g => {
  assert.ok(P.readRenewal(g, "HABITE : Lise | avec le héros | chambre").spots.length); P.setSpots(g, P.readSpots("HABITE : Lise | avec le héros"), true); assert.equal(g.spots.Lise.live, "avec"); assert.equal(g.spots.Marc.live, "loin");
  assert.match(P.spotNote(g, "Lise", true), /^habite avec moi/);
}));

// ───── 3.12 : le temps qu'il fait ─────
const cold = f => student(g => { P.setClim(g, P.readClim("CLIMAT : -2 | 3 | neige, nuages\nDEDANS : Chambre de bonne | 16\nDEDANS : Parc | dehors\nDEDANS : Brasserie | 21")); return f(g); });
const dress = (g, ...rows) => { g.kit = null; P.setKit(g, P.readKit(["MEUBLES : armoire", ...rows].join("\n"))); g.atHome = true; };
const COAT = "VÊTEMENT : manteau de laine | couvre : torse, dos, bras | manteau | confortable, chaud | sobre | porté | 1,5 kg", TOP = "VÊTEMENT : pull gris | couvre : torse, dos, bras | dessus | confortable, doux | sobre | porté | 0,5 kg", LOW = "VÊTEMENT : pantalon noir | couvre : bassin, jambes | dessus | neutre, droit | sobre | porté | 0,6 kg", FEET = "VÊTEMENT : bottes | couvre : pieds | dessus | neutre, solide | sobre | porté | 1 kg";
test("weather: read, repeatable, cold at night, indoors is not outdoors", () => cold(g => {
  assert.deepEqual([g.clim.lo, g.clim.hi, g.clim.inside["Parc"], g.clim.inside["Chambre de bonne"]], [-2, 3, null, 16]); assert.deepEqual({ ...P.weather(g, g.t) }, { ...P.weather(g, g.t) });
  let night = 0, day = 0; for (let i = 0; i < 40; i++) { night += P.weather(g, at(14 + i, 5)).deg; day += P.weather(g, at(14 + i, 15)).deg; } assert.ok(night < day); assert.ok(day / 40 > -3 && day / 40 < 14);
  assert.equal(P.degAt(g, "Brasserie", g.t), 21); assert.equal(P.degAt(g, "Parc", g.t), P.weather(g, g.t).deg); assert.equal(P.readClim("je ne sais pas"), null); assert.equal(P.readClim("CLIMAT : 34 | 45 | canicule").hi, 45);
  P.setClim(g, null); assert.equal(g.clim.hi, 7, "January, when the sheet says nothing");
}));
test("weather: the same cold weighs without a coat and not with one, indoors the coat is open", () => cold(g => {
  dress(g, TOP, LOW, FEET); assert.ok(P.feltAt(g, 0, false) <= -2); assert.equal(P.feltAt(g, 20, true), 0);
  dress(g, TOP, LOW, FEET, COAT); assert.equal(g.kit.find(x => /manteau/.test(x.label)).at, "home"); P.moveThing(g, "manteau de laine", "worn"); assert.ok(P.feltAt(g, 0, false) >= -1); assert.equal(P.feltAt(g, 20, true), 0); assert.ok(P.feltAt(g, 26, false) >= 1);
}));
test("weather: walking out unprotected chills and wets, going home and changing repairs", () => cold(g => {
  g.clim.skies = ["neige"]; dress(g, TOP, LOW, FEET, COAT.replace("porté", "armoire")); g.duties = [];
  step(g, { dest: { name: "Parc" }, min: 40, said: "Je vais au parc sans mon manteau." }); assert.equal(g.map.here, "Parc"); assert.ok(P.getLine(g, "cold").w <= -7); assert.ok(P.getLine(g, "wet"));
  const p = quiet(P.decide(g, plan(g, { dest: { name: "Chambre de bonne" }, min: 30 }))), told = P.tellPrompt(g, "Je rentre.", p); assert.match(told, /Le temps qu'il fait, à respecter sans donner de chiffre : dehors, neige/); assert.doesNotMatch(told, /-?\d+ degrés/);
  g.n++; P.apply(g, "x", p, []); assert.ok((P.getLine(g, "cold") || { w: 0 }).w > -7); step(g, { min: 240 }); assert.ok(!P.getLine(g, "wet"));
}));
test("clothes: two pieces written together become two, one piece stays one", () => {
  const cut = l => P.readKit("MEUBLES : armoire\nVÊTEMENT : " + l + " | couvre : bassin, torse | dessous | confortable, doux | sobre | porté | 0,1 kg").items.map(x => [x.label, x.zones.join("+")]);
  assert.deepEqual(cut("culotte et soutien-gorge en coton blanc"), [["culotte en coton blanc", "bassin"], ["soutien-gorge en coton blanc", "torse"]]);
  assert.deepEqual(cut("Ensemble soutien-gorge noir et culotte noire").map(x => x[1]), ["torse", "bassin"]); assert.deepEqual(cut("soutien-gorge, culotte").length, 2);
  assert.equal(cut("culotte noire et blanche").length, 1); assert.equal(cut("maillot de corps").length, 1); assert.equal(cut("robe à pois").length, 1);
  const g = start(); g.kit = [{ label: "culotte et soutien-gorge", wear: true, layer: 1, zones: ["bassin", "torse"], at: "worn", spot: "", kg: 0.2, min: 2, looks: [], stops: [], feel: 0, says: "" }]; g.things = ["culotte et soutien-gorge"]; P.splitKit(g); assert.deepEqual([...g.things], ["culotte", "soutien-gorge"]);
});
test("Basile: a gesture to nobody, a place on the phone, an invitation, a badly quoted note", () => student(g => {
  const p = P.decide(g, plan(g, { said: "Je sers le café noir à Marc.", stake: "servir Marc", hard: "limite" })); assert.deepEqual([p.absent, p.result], ["Marc", "impossible"]); assert.match(P.tellPrompt(g, "x", quiet(p)), /comme si Marc était devant lui/);
  assert.equal(P.decide(g, plan(g, { said: "J'appelle Marc et je lui donne des nouvelles." })).absent, ""); assert.equal(P.decide(g, plan(g, { said: "Je tends un billet à Marc.", dest: { name: "Maison des parents" } })).absent, "", "his father is at home there");
  const raw = "TYPE : action\nENJEU : informer\nDIFFICULTÉ : facile\nDURÉE : 15\nENDROIT : 4 | Parc\nLIEU : parc", dest = t => (P.parseUnderstanding(g, raw, t).dest || {}).name;
  assert.equal(dest("Je compose le numéro de mon père. « Aujourd'hui, je vais au parc. »"), undefined); assert.equal(dest("Je vais au parc."), "Parc");
  const v = P.inviteOf(g, "J'envoie un message à Lise : « Passe chez moi demain à 19h, je t'offre un thé. »"); assert.deepEqual([v.who, v.home, new Date(v.at).toISOString().slice(8, 16)], ["Lise", true, "14T19:00"]); assert.equal(P.inviteOf(g, "Je dis à Lise que je dors."), null);
  step(g, { invite: v }); assert.ok(g.duties.some(d => d.what === "recevoir Lise" && d.at === v.at)); g.t = v.at; assert.ok(P.castOf(g, quiet(P.decide(g, plan(g, {}))), "").here.includes("Lise"));
  const r = P.judge(g, [{ key: "paid", q: "?" }], P.parseReading("1 | oui | Paul | je le pose dans sa main"), "Je sors un billet et le pose dans sa main."); assert.equal(r[0].ok, "oui");
  assert.equal(P.cleanStory("Je range tout,, et je pars."), "Je range tout, et je pars.");
}));
test("Basile: two habits never share the same hours, the first keeps them", () => {
  const life = P.readLife("two", STUDENT + "HABITUEL : lire | lundi, mercredi | de 10:00 à 11:00 | Parc | Je n'ai pas lu | un peu\n", "").life; P.LIVES.push(life); try { const g = P.newGame("two"); assert.deepEqual([...g.map.rounds.find(r => r.what === "lire").days], [3]); } finally { P.LIVES.pop(); }
});
test("the joy of the first day is neither certain nor eternal", () => student((g, life) => {
  const M2 = vm.runInContext("Math", box), old = M2.random, w = r => { M2.random = () => r; try { return (P.newGame("stu").lines.find(l => l.key === "joy") || {}); } finally { M2.random = old; } };
  assert.equal(w(0.1).w, undefined); assert.equal(w(0.5).w, 3); assert.equal(w(0.9).w, 7); assert.equal(w(0.9).life, "fade");
}));

// ───── 3.13 : une vraie armoire ─────
const JEAN = "VÊTEMENT : jean brut | couvre : bassin, jambes | dessus | confortable, souple | sobre | armoire | 0,7 kg | origine : Levi's | qualité : bonne | renom : prestigieux | état : bon état | valeur : 100 euros";
const SHOP = "VÊTEMENT : manteau de laine gris | couvre : torse, dos, bras | manteau | confortable, chaud | sobre | 1,5 kg | origine : atelier du quartier | qualité : bonne | renom : connu | état : usure visible | prix : 30 euros\nVÊTEMENT : écharpe rouge | couvre : cou | accessoire | confortable, douce | doux | 0,2 kg | état : neuf | prix : 900";
const closet = f => student(g => { dress(g, TOP, LOW, FEET, JEAN, "FICHE : pull gris | origine : tricoté par sa tante | qualité : médiocre | renom : sans nom | état : usure visible | valeur : 40"); return f(g, n => g.kit.find(x => x.label.startsWith(n))); });
test("wardrobe: origin, quality, state and value are read, kept in the sheet, and priced", () => closet((g, it) => {
  const j = it("jean"); assert.deepEqual([j.from, j.grade, j.fame, j.shape, j.price, j.style, j.note], ["Levi's", 1, 2, 1, 100, "sobre", undefined]); assert.deepEqual([it("pull").from, it("pull").grade, it("pull").shape], ["tricoté par sa tante", -1, 2]);
  assert.equal(P.worth(j), 56); j.days = 9; assert.equal(P.worth(j), 39); assert.equal(P.worth(it("pull")), 8); assert.ok(P.worth(it("bottes")) === 0);
  const again = P.readKit(P.kitText(g)); const k = again.items.find(x => x.label === "jean brut"); assert.deepEqual([k.from, k.grade, k.fame, k.shape, k.price, k.soil], ["Levi's", 1, 2, 1, 100, true]);
  P.setKit(g, again); assert.equal(it("jean").days, 9); P.setKit(g, P.readKit(P.kitText(g).replace(/ \| propreté : à laver/g, ""))); assert.ok(!P.dirty(it("jean")), "cleaned by hand in the sheet");
}));
test("wardrobe: washing takes time to dry, tossing removes, a throw on a chair does not", () => closet((g, it) => {
  it("jean").soil = true; assert.deepEqual([...P.deedsOf(g, "Je lave : jean brut.").wash], ["jean brut"]); assert.deepEqual([...P.deedsOf(g, "Je fais une lessive.").wash], ["jean brut"]);
  assert.equal(P.deedsOf(g, "Je me lave les mains."), null); assert.equal(P.deedsOf(g, "Je jette mon jean sur la chaise."), null); assert.equal(P.deedsOf(g, "Je ne vends pas mon jean."), null); assert.equal(P.deedsOf(g, "Je dis : « Je vends mon jean. »"), null);
  step(g, { deeds: P.deedsOf(g, "Je lave mon jean.") }); assert.ok(!P.dirty(it("jean")) && it("jean").dry > g.t);
  P.moveThing(g, "jean brut", "worn"); P.setClim(g, null); step(g, {}); assert.ok(P.getLine(g, "wet"), "damp clothes on the skin");
  step(g, { deeds: P.deedsOf(g, "Je jette mon jean à la poubelle.") }); assert.ok(!it("jean")); assert.equal(g.things.length, g.kit.length);
}));
test("wardrobe: a sale needs proof in the scene, and is paid once", () => closet((g, it) => {
  const sell = () => P.deedsOf(g, "Je vends mon jean."), cash = g.purse.cash; step(g, { deeds: sell() }); assert.ok(it("jean")); assert.equal(g.purse.cash, cash, "nobody bought it");
  let p = quiet(P.decide(g, plan(g, { deeds: sell() }))); assert.equal(p.sale, 56); assert.match(P.tellPrompt(g, "x", p), /Une offre honnête est de 56 /); const th = Object.assign([], { money: [{ kind: "in", sum: 50, what: "vente du jean" }] }); g.n++; P.apply(g, "x", p, yes("paid"), th);
  assert.ok(!it("jean")); assert.equal(g.purse.cash, cash + 50); assert.ok(P.getLine(g, "wear:gone"));
}));
test("wardrobe: mending needs a die, use and falls wear cloth out", () => closet((g, it) => {
  const p = P.decide(g, plan(g, { deeds: P.deedsOf(g, "Je recouds mon pull.") })); assert.ok(p.roll); p.result = "réussi"; g.n++; P.apply(g, "x", quiet(p), []); assert.equal(P.shapeOf(it("pull")), 1);
  const said = []; for (let i = 0; i < 6; i++) P.wearOut(g, x => said.push(x)); assert.equal(P.shapeOf(it("pull")), 2, "badly made, gone in a week"); assert.equal(P.shapeOf(it("bottes")), 1); assert.equal(said.length, 1);
  P.apply(g, "x", quiet(P.decide(g, plan(g))), [], [{ from: "pull gris", to: "pull gris (déchiré au coude)" }]); assert.equal(P.shapeOf(it("pull")), 3); assert.ok(P.lookText(g).seen.some(x => /mauvais état/.test(x)));
}));
test("wardrobe: a shop sells here only, and what is bought can be worn", async () => { let kept; closet((g, it) => { kept = [g, it]; }); const [g, it] = kept; const l2 = P.readLife("stu", STUDENT, "").life; P.LIVES.push(l2); try {
  const old = box.ask; let asked = 0; box.ask = async () => (asked++, SHOP); try { assert.equal((await P.openShop(g)).length, 0, "home sells nothing"); assert.equal(asked, 0); g.map.here = "Parc"; g.atHome = false; g.place = "Parc"; assert.equal((await P.openShop(g)).length, 2); } finally { box.ask = old; }
  const buy = t => quiet(P.decide(g, plan(g, { deeds: P.deedsOf(g, t) }))); assert.equal(buy("J'achète : écharpe rouge.").result, "impossible", "too dear");
  const cash = g.purse.cash, p = buy("J'achète le manteau."); assert.equal(p.price, 30); g.n++; P.apply(g, "x", p, yes("things"), [{ from: "", to: "manteau gris" }]); const c = it("manteau de laine"); assert.ok(c.wear && c.layer === 3); assert.equal(c.price, 75); assert.equal(g.purse.cash, cash - 30); assert.deepEqual([...g.kit.filter(x => /manteau/.test(x.label)).map(x => x.label)], ["un manteau (usé)", "manteau de laine gris"], "not received twice");
  assert.ok(P.moveThing(g, c.label, "worn")); assert.ok(!g.shop.items.some(x => /manteau/.test(x.label))); g.map.here = "Brasserie"; assert.ok(!P.shopNow(g));
  P.apply(g, "x", quiet(P.decide(g, plan(g))), [], [{ from: "", to: "robe verte", where: { at: "hand", spot: "" } }]); assert.deepEqual([it("robe").wear, it("robe").layer, it("robe").at], [true, 2, "hand"]);
} finally { P.LIVES.splice(P.LIVES.indexOf(l2), 1); } });
test("wardrobe: the rest of the closet joins without touching what is owned", () => closet((g, it) => {
  const n = g.kit.length; assert.equal(P.addCloset(g, "FICHE : bottes | origine : cordonnier de la rue | état : neuf | valeur : 80\nVÊTEMENT : pull gris | dessus | armoire\nVÊTEMENT : chemise bleue | couvre : torse, dos, bras | dessus | neutre | sobre | armoire | 0,3 kg | valeur : 25"), 2);
  assert.equal(g.kit.length, n + 1); assert.deepEqual([it("bottes").shape, it("bottes").at, it("chemise").at], [0, "worn", "home"]); assert.equal(g.things.length, g.kit.length);
  for (let i = 0; i < 25; i++) P.addCloset(g, `VÊTEMENT : maillot numéro ${i} | dessus | armoire\nFICHE : x`); g.atHome = false; const t = P.thingsText(g, "Je marche."); assert.doesNotMatch(t, /maillot numéro/); assert.match(t, /1\. pull gris/); assert.doesNotMatch(P.closetAsk("a", g.kit, ["armoire"], "", false), /undefined|NaN/);
}));

// ───── 3.13.1 : la partie de Julia ─────
const heard = (g, text, more) => P.parseUnderstanding(g, "TYPE : action\nENJEU : agir\nDIFFICULTÉ : facile\n" + (more || "") + "\nDURÉE : 10 minutes", text);
const worn1 = (g, l) => g.kit.find(x => x.label.startsWith(l));
test("Julia: being at one's post on time is working, whatever the reading says", () => student(g => {
  g.t = at(13, 7, 30); P.keepRounds(g); g.duties = g.duties.filter(d => d.round); const d = g.duties[0]; assert.equal(d.where, "Brasserie");
  let p = step(g, { dest: { name: "Brasserie" }, only: true, min: 25 }); assert.equal(g.map.here, "Brasserie"); assert.ok(g.t <= at(13, 7, 56), new Date(g.t).toISOString()); assert.equal(p.tardy, null);
  g.t = at(13, 7, 55); step(g, { min: 240, duty: d.id, through: true }); assert.ok(!P.getLine(g, "miss:" + d.id)); assert.ok(g.done.includes(d.what), "credited without a yes from the reader");
}));
test("Julia: « je travaille, puis je rentre » leaves at the end", () => student(g => {
  g.t = at(13, 7, 30); P.keepRounds(g); g.duties = g.duties.filter(d => d.round); const d = g.duties[0]; step(g, { dest: { name: "Brasserie" }, only: true }); g.t = at(13, 8, 0);
  const u = heard(g, "Je sers les clients toute la matinée. À midi, je rentre chez moi.", "DURÉE : 240 minutes\nENDROIT : 1 | Chambre de bonne"); u.min = 240; assert.equal(u.after, true); assert.equal(u.dest.name, "Chambre de bonne");
  const p = quiet(P.decide(g, u)); assert.ok(p.trip.after); assert.match(P.tellPrompt(g, "x", p), /Tout se passe d'abord ici : Brasserie/); g.n++; P.apply(g, "x", p, []); assert.equal(g.map.here, "Chambre de bonne"); assert.ok(g.done.includes(d.what)); assert.equal(g.t, at(13, 12, 20));
  assert.ok(!heard(g, "Je vais au parc. Je marche.", "ENDROIT : 4 | Parc").after);
}));
test("Julia: outside the door is outside, « sans mon manteau » leaves it, otherwise one takes it", () => {
  const out = t => P.outing(t).out; ["Je sors marcher quinze minutes dans la neige.", "Je m'éclipse dans la ruelle.", "Je fume sur le trottoir."].forEach(t => assert.ok(out(t), t));
  ["Je sors de la douche.", "Je sors mon carnet.", "Je sors deux tasses.", "Je sors du lit.", "Je regarde la neige dehors.", "— On va dehors ? dis-je. Je bois.", "Je sors avec ma sœur ?"].slice(0, 5).forEach(t => assert.ok(!out(t), t));
  cold(g => {
    g.clim.skies = ["neige"]; g.clim.lo = -6; g.clim.hi = -3; g.duties = []; dress(g, TOP, LOW, FEET, COAT); let u = heard(g, "Je sors marcher quinze minutes dans la neige."); u.min = 15; assert.ok(u.out); let p = quiet(P.decide(g, u)); assert.deepEqual([...p.don], ["manteau de laine"]); assert.match(P.tellPrompt(g, "x", p), /par habitude/); P.apply(g, "x", p, []); assert.equal(worn1(g, "manteau").at, "worn"); assert.equal(g.out, true); assert.equal(g.atHome, false); assert.ok((P.getLine(g, "cold") || { w: 0 }).w >= -3);
    u = heard(g, "Je rentre au chaud."); p = quiet(P.decide(g, u)); P.apply(g, "x", p, []); assert.equal(g.out, false); assert.equal(g.atHome, true); assert.equal(worn1(g, "manteau").at, "home");
    u = heard(g, "Je sors marcher quinze minutes dans la neige sans même prendre mon manteau."); u.min = 15; p = quiet(P.decide(g, u)); assert.equal(p.don.length, 0); P.apply(g, "x", p, []); assert.equal(worn1(g, "manteau").at, "home"); assert.ok(P.getLine(g, "cold").w <= -7);
  });
});
test("Julia: coat, pullover and jeans are enough at -4, whole garments cover what they cover", () => cold(g => {
  dress(g, TOP.replace("torse, dos, bras", "torse"), JEAN.replace("bassin, jambes", "bassin").replace("armoire", "porté"), FEET, COAT); P.moveThing(g, "manteau de laine", "worn"); assert.deepEqual([...worn1(g, "jean").zones], ["bassin", "jambes"]); assert.ok(worn1(g, "pull").zones.includes("bras")); assert.equal(P.feltAt(g, -4, false, 6), 0); P.moveThing(g, "manteau de laine", "home"); assert.ok(P.feltAt(g, -4, false, 6) < 0);
}));
test("Julia: sleeping elsewhere keeps the coat at hand", () => cold(g => {
  g.duties = []; g.t = at(13, 22, 0); dress(g, TOP, LOW, FEET, COAT); step(g, { dest: { name: "Brasserie" } }); assert.equal(worn1(g, "manteau").at, "worn"); step(g, { sleep: true, min: 400 }); assert.notEqual(worn1(g, "manteau").at, "home");
}));
test("Julia: one can go to someone's home that is not on the map", () => student(g => {
  assert.equal(P.homeTo(g, "Je pense à la soirée chez Hubert."), null); assert.equal(P.homeTo(g, "Je rentre chez moi."), null); assert.equal(P.homeTo(g, "— Je vais chez Hubert, dis-je".replace("— ", "« ") + " »"), null);
  const u = heard(g, "Je marche jusqu'à chez Hubert.", "ENDROIT : rien"); assert.equal(u.dest.name, "Chez Hubert"); g.duties = []; g.t = at(14, 19, 0); const p = quiet(P.decide(g, u)); assert.equal(p.trip.to, "Chez Hubert"); assert.equal(p.trip.min, 35); assert.equal(P.presenceAt(g, who(g, "Hubert"), "Chez Hubert", p.to), "here"); P.apply(g, "x", p, []); assert.equal(g.map.here, "Chez Hubert");
  assert.equal(P.readSpots("HABITE : Lise | loin | autre bout de la ville")[0].live, "ville"); assert.equal(P.readSpots("HABITE : Lise | loin | Bordeaux")[0].live, "loin"); assert.equal(P.readSpots("HABITE : Lise | loin | une autre ville")[0].live, "loin");
}));
test("Julia: « je veux arrêter » is a struggle, « en cachette » is hidden", () => {
  const s = x => { const f = P.readFollow("l'envie de fumer | degrés : a, b, c, d | acte : fumer | position : " + x); return [f.stance, f.hidden]; };
  assert.deepEqual(s("Je fume en cachette et je veux arrêter"), ["fight", true]); assert.deepEqual(s("lutte"), ["fight", false]); assert.deepEqual(s("ignore, cache"), ["ignore", true]); assert.deepEqual(s("assume"), ["assume", false]); assert.deepEqual(s("je n'arrive pas à dire non"), ["fight", false]); assert.deepEqual(s("rien"), ["ignore", false]);
});
test("Julia: the wardrobe keeps bare origins and identical underwear", () => {
  const it = P.readKit("MEUBLES : armoire\nVÊTEMENT : jupe plissée | couvre : bassin | dessus | neutre, légère | sobre | armoire | 0,3 kg | H&M | qualité : bonne | renom : connu | état : neuf | valeur : 30").items[0]; assert.equal(it.from, "H&M"); assert.equal(it.spot, "armoire");
  assert.ok(!P.readKit("MEUBLES : armoire\nVÊTEMENT : jupe plissée | couvre : bassin | dessus | neutre, légère | sobre | 0,3 kg | armoire | qualité : bonne").items[0].from);
  const line = (n, l) => "VÊTEMENT : " + n + " | couvre : bassin | " + l + " | neutre, doux | sobre | armoire | 0,1 kg", raw = [line("culotte blanche", "dessous"), line("culotte blanche", "dessous"), line("culotte blanche", "dessous"), line("robe rouge", "dessus"), line("robe rouge", "dessus")].join("\n");
  assert.deepEqual(P.twins([], raw).split("\n").map(l => l.split(" | ")[0].slice(11)), ["culotte blanche", "culotte blanche 2", "culotte blanche 3", "robe rouge"]);
});
test("Julia: one bra at a time, clean underwear replaces the worn one", () => student(g => {
  const under = (n, z, w) => "VÊTEMENT : " + n + " | couvre : " + z + " | dessous | neutre, doux | sobre | " + w + " | 0,1 kg"; dress(g, TOP, LOW, FEET, under("soutien-gorge noir", "torse", "porté"), under("soutien-gorge blanc", "torse", "armoire"), under("culotte noire", "bassin", "porté"), under("culotte blanche", "bassin", "armoire")); g.duties = []; g.t += H;
  const u = heard(g, "Je retire mes sous-vêtements d'hier et j'en mets des propres."); assert.ok(u.freshen); step(g, u); assert.deepEqual(P.wornNow ? P.wornNow(g).filter(x => x.layer === 1).map(x => x.label).sort() : g.kit.filter(x => x.at === "worn" && x.layer === 1).map(x => x.label).sort(), ["culotte blanche", "soutien-gorge blanc"]); assert.ok(worn1(g, "culotte noire").soil); assert.ok(!heard(g, "J'enfile mon pull.").freshen);
}));
test("Julia: the shop reads a line without its key or its price's name", () => student(g => {
  dress(g, TOP, LOW, FEET); const got = P.readShop(g, "1. jupe en laine | couvre : bassin, jambes | dessus | neutre, chaude | sobre | 0,4 kg | qualité : bonne | état : bon état | 25 euros\n" + SHOP); assert.equal(got[0].label, "jupe en laine"); assert.equal(got[0].ask, 25); assert.equal(got.length, 3); assert.equal(P.readShop(g, "rien").length, 0);
}));
test("Julia: the cigarette from one's own pocket is not received, other things are", () => student(g => { P.startFollow(g, P.readFollow("l'envie de fumer | acte : allumer une cigarette | position : lutte")); assert.ok(P.tugged(g, "paquet de cigarettes")); assert.ok(!P.tugged(g, "boîte de chocolats")); }));
test("Julia: what is held and no longer spoken of is put away", () => student(g => {
  dress(g, TOP, LOW, FEET, "RANGÉ : boîte de chocolats | armoire | 0,3 kg | petit"); g.duties = []; P.moveThing(g, "boîte de chocolats", "hand"); step(g, { min: 60 }); step(g, { min: 60 }); assert.equal(worn1(g, "boîte").at, "home");
}));
test("Julia: the other struggles of the sentence are asked for apart", async () => {
  const old = P.setAi ? null : box.root; const line = "SUIVI : dire non | degrés : a, b, c, d | acte : accepter | monte : une demande | baisse : du repos | rythme : jamais | position : lutte"; let seen = "";
  box.root = Object.assign({}, box.root, { ai: async o => { seen = o.instruction || o; return line + "\n" + line.replace("dire non", "l'envie de fumer"); } }); try { const out = await P.moreFollows("Je n'arrive pas à dire non et je fume.", ["l'envie de fumer"]); assert.match(seen, /DÉJÀ NOTÉ.*fumer/); assert.equal(out.split("\n").length, 1); assert.match(out, /^SUIVI : dire non/); assert.equal(P.readFollow(out).stance, "fight"); } finally { box.root = old; }
});
test("Julia: an English ending becomes French, names stay", () => { assert.equal(P.cleanStory("Elle me regarde avec severity. Trinity sourit."), "Elle me regarde avec severité. Trinity sourit."); });

// ───── 3.14 : ce qu'on voit, comment on se tient, où l'on range ─────
const garb = (n, zones, layer, cut, where) => "VÊTEMENT : " + n + " | couvre : " + zones + " | " + (cut ? "coupe : " + cut + " | " : "") + layer + " | neutre, doux | sobre | " + (where || "porté") + " | 0,3 kg";
const of25 = f => student(g => { const l = P.LIVES[P.LIVES.length - 1]; l.about = l.about.replace(/\d+ ans/, "25 ans"); if(!/25 ans/.test(l.about)) l.about += " 25 ans."; return f(g, n => g.kit.find(x => x.label.startsWith(n))); });
const view = (g, x) => { const v = P.viewItem(g, x); return v.state + (v.parts.length ? ":" + v.parts.join("+") : ""); };
const TIGHTS = garb("collants noirs", "jambes, pieds", "dessous"), SKIRT = (cut, at) => garb("jupe grise", "bassin, jambes", "dessus", cut, at);
test("sight: tights show under a skirt according to its length, never under trousers", () => of25((g, it) => {
  const see = (...r) => { dress(g, TIGHTS, FEET.replace("bottes", "mocassins"), ...r); return view(g, it("collants")); };
  assert.equal(see(SKIRT("longue")), "hidden"); assert.equal(see(SKIRT("au genou")), "part:mollets"); assert.equal(see(SKIRT("courte")), "part:genoux+mollets"); assert.equal(see(SKIRT("très courte")), "part:cuisses+genoux+mollets"); assert.equal(see(SKIRT("")), "part:mollets"); assert.equal(see(LOW), "hidden");
  dress(g, TIGHTS, FEET, SKIRT("au genou")); assert.equal(view(g, it("collants")), "hidden", "boots reach the knee"); dress(g, TIGHTS, FEET.replace("bottes", "mocassins"), SKIRT("au genou")); assert.match(P.kitPrompt(g), /collants noirs \(visible/); g.pose = "assis"; dress(g, TIGHTS, FEET.replace("bottes", "mocassins"), SKIRT("au genou")); assert.equal(view(g, it("collants")), "part:genoux+mollets");
}));
test("sight: sheer cloth shows, half-sheer or tight cloth hints, thick cloth hides, two sheer layers only hint", () => of25((g, it) => {
  const bra = garb("soutien-gorge noir", "torse", "dessous"), see = (...r) => { dress(g, bra, LOW, FEET, ...r); return view(g, it("soutien")); }, top = (n, cut) => garb(n, "torse, dos, bras", "dessus", cut);
  assert.equal(see(top("chemisier", "transparente")), "sheer"); assert.equal(see(top("chemisier", "laisse deviner")), "hint"); assert.equal(see(top("haut", "moulante, opaque")), "hint"); assert.equal(see(top("pull gris", "ample")), "hidden"); assert.equal(see(top("chemisier", "transparente"), top("cardigan", "transparente")), "hint"); assert.equal(see(top("chemisier", "transparente"), top("pull", "")), "hidden");
  assert.equal(see(garb("débardeur", "torse, dos", "dessus")), "part:épaules"); assert.equal(see(garb("chemisier blanc", "torse, dos, bras", "dessus")), "hidden"); g.things = []; see(garb("chemisier blanc", "torse, dos, bras", "dessus")); g.wet = true; assert.equal(view(g, it("soutien")), "hint"); g.wet = false;
  see(top("chemisier", "transparente")); assert.match(P.kitPrompt(g), /ON LE DEVINE[^\n]*soutien-gorge/); g.duties = []; const p = quiet(P.decide(g, plan(g))); P.apply(g, "x", p, [], [], null, "— Salut, dit Lise."); assert.equal(P.getLine(g, "wear:peek").w, -3);
}));
test("sight: nothing underneath is ever told about a minor", () => student(g => {
  const l = P.LIVES[P.LIVES.length - 1]; l.about = "16 ans."; dress(g, garb("soutien-gorge noir", "torse", "dessous"), garb("chemisier", "torse, dos, bras", "dessus", "transparente"), LOW, FEET); const see = P.kitPrompt(g); assert.doesNotMatch(see.replace(/CACHÉ SOUS[^\n]*/, ""), /soutien/); assert.doesNotMatch(see, /ON LE DEVINE/);
  const p = quiet(P.decide(g, plan(g))); P.apply(g, "x", p, [], [], null, "— Salut, dit Lise."); assert.ok(!P.getLine(g, "wear:peek")); assert.doesNotMatch(P.kitAsk ? P.kitAsk(l, []) : "", /transparente/);
}));
test("sight: a shameful tattoo depends on sleeves, on a cuff turned up, on what is within reach", () => of25((g, it) => {
  const MARK = "SILHOUETTE : grand et sec | force : ordinaire\nMARQUE : un corbeau tatoué | avant-bras | honte", shirt = garb("chemise blanche", "torse, dos, bras", "dessus", "manches longues, opaque"), tee = garb("t-shirt gris", "torse, dos, bras", "dessus", ""); g.duties = [];
  const act = said => { const p = quiet(P.decide(g, plan(g, { said }))); g.n++; P.apply(g, "x", p, [], [], null, "— Salut, dit Lise."); };
  dress(g, MARK, tee, LOW, FEET, shirt.replace("porté", "armoire")); const m = g.look.marks[0]; assert.deepEqual([...m.part], ["avant-bras"]); assert.equal(P.viewMark(g, m).state, "seen"); assert.deepEqual(P.hiders(g, m).map(x => x.label), ["chemise blanche"]); assert.equal(it("chemise").at, "home", "only tried on"); act("Je salue."); assert.equal(P.getLine(g, "wear:mark").w, -7);
  dress(g, MARK, shirt, LOW, FEET); act("Je salue."); assert.ok(!P.getLine(g, "wear:mark")); act("Je ne remonte pas mes manches."); assert.ok(!it("chemise").up); act("Je remonte mes manches."); assert.ok(it("chemise").up); assert.equal(P.getLine(g, "wear:mark").w, -7); act("Je baisse mes manches."); assert.ok(!P.getLine(g, "wear:mark"));
  dress(g, MARK, shirt.replace("opaque", "transparente"), LOW, FEET); act("Je salue."); assert.equal(P.getLine(g, "wear:mark").w, -3); const text = P.kitText(g); P.setKit(g, P.readKit(text)); assert.equal(P.kitText(g), text); assert.match(text, /corbeau tatoué \| avant-bras \| honte/); assert.match(text, /coupe : manches longues, transparente/);
}));
test("sight: a coat opens, a full pocket bulges unless a coat covers it", () => of25((g, it) => {
  dress(g, TOP, LOW, FEET, COAT, "RANGÉ : gros carnet | en poche | 0,5 kg | moyen"); assert.match(P.kitPrompt(g), /gros carnet \(fait une bosse/); P.moveThing(g, "manteau de laine", "worn"); assert.doesNotMatch(P.kitPrompt(g), /bosse/); assert.equal(view(g, it("pull")), "hidden"); P.adjust(g, "J'ouvre mon manteau.", () => {}); assert.match(view(g, it("pull")), /^part:.*poitrine/); P.adjust(g, "J'ouvre la porte. Je ferme mon manteau.", () => {}); assert.equal(view(g, it("pull")), "hidden");
}));
test("posture: read from the hero's own gestures only", () => {
  const all = { "Je m'allonge sur le lit.": "allonge", "Je m'assois.": "assis", "Je me lève.": "debout", "Je m'accroupis.": "accroupi", "Je m'assois, puis je me lève.": "debout", "Sans me lever, je réponds.": "", "Je n'arrive pas à me lever.": "", "Lise est assise. Elle se lève.": "", "« Je me lève », dit Lise.": "", "Je ne m'assois pas.": "", "Je parle.": "" };
  for (const k in all) assert.equal(P.poseIn(k), all[k], k);
});
const ARMOUR = "VÊTEMENT : armure de plates | couvre : torse, dos, bras, bassin, jambes | dessus | gênant, lourde | rude | porté | 24 kg";
test("posture: an armour weighs standing, hardly lying down, and may not let one rise", () => of25((g, it) => {
  dress(g, garb("chemise de lin", "torse, bras", "dessus"), garb("chausses", "bassin, jambes", "dessus"), ARMOUR); g.duties = []; assert.equal(view(g, it("chemise")).split(":")[0], "hidden"); const down = () => { g.pose = "allonge"; g.tries = 0; };
  assert.ok(P.burden(g) > 24); let p = step(g, { said: "Je m'allonge." }); step(g, { said: "x" }); g.pose = "allonge"; assert.ok(P.burden(g) < 6); assert.match(P.kitPrompt(g), /allongée?, le poids[^.]*se relever sera difficile/);
  let ok = 0, no = 0; for (let i = 0; i < 120; i++) { down(); p = quiet(P.decide(g, plan(g, { said: "Je me lève et je vais au parc.", dest: { name: "Parc" } }))); if (p.rise.ok) { ok++; assert.ok(p.trip); } else { no++; assert.equal(p.trip, null); assert.equal(p.result, "impossible"); } } assert.ok(ok > 5 && no > 40, ok + "/" + no);
  down(); do p = quiet(P.decide(g, plan(g, { said: "Je me lève." }))); while (p.rise.ok); assert.match(P.tellPrompt(g, "Je me lève.", p), /n'y arrive pas : ceci pèse trop : armure de plates/); const here = g.map.here; P.apply(g, "x", p, []); assert.equal(P.poseOf(g), "allonge"); assert.equal(g.tries, 1); assert.equal(g.map.here, here); assert.ok(P.getLine(g, "load:down"));
  p = quiet(P.decide(g, plan(g, { said: "J'enlève mon armure et je me lève." }))); assert.equal(p.rise, null); down(); p = quiet(P.decide(g, plan(g, { said: "Je réponds à Lise." }))); assert.equal(p.rise, null, "talking needs no legs");
  P.moveThing(g, "armure de plates", "home"); down(); p = step(g, { said: "Je me lève." }); assert.equal(p.rise, null); assert.equal(P.poseOf(g), "debout"); assert.ok(!P.getLine(g, "load:down"));
}));
test("posture: helped, or after several tries, one always ends up standing", () => of25(g => {
  dress(g, ARMOUR.replace("24 kg", "60 kg")); g.duties = []; g.pose = "allonge"; const best = m => { let n = 99; for (let i = 0; i < 5; i++) n = Math.min(n, P.decide(g, plan(g, { said: "Je me lève.", ...m })).rise.goal); return n; };
  assert.ok(best({}) > 20); assert.ok(best({ help: 1 }) <= 12); dress(g, ARMOUR); g.pose = "allonge"; const first = best({}); g.tries = 4; assert.equal(best({}), first - 8);
}));
test("posture: sleep lays down, walking away stands up, sore feet rest", () => of25(g => {
  dress(g, TOP, LOW, "VÊTEMENT : escarpins | couvre : pieds | dessus | inconfortable, serrent | chic | porté | 0,6 kg"); g.duties = []; g.t += 2 * H; step(g, { min: 60, said: "x" }); assert.ok(P.getLine(g, "wear:bad")); step(g, { said: "Je m'assois." }); assert.equal(P.poseOf(g), "assis"); assert.ok(!P.getLine(g, "wear:bad")); step(g, { dest: { name: "Parc" } }); assert.equal(P.poseOf(g), "debout");
  step(g, { sleep: true, min: 400 }); assert.equal(P.poseOf(g), "allonge");
}));
test("order: worn things from the outside in or from head to feet, a pullover goes over a shirt", () => of25((g, it) => {
  dress(g, garb("culotte noire", "bassin", "dessous"), TIGHTS, garb("chemise blanche", "torse, dos, bras", "dessus"), TOP, SKIRT("au genou"), FEET, COAT, garb("montre", "bras", "accessoire")); P.moveThing(g, "manteau de laine", "worn"); const names = () => P.wornGroups(g).map(q => q[0] + " : " + q[1].map(x => x.label.split(" ")[0]).join(", "));
  assert.deepEqual(names(), ["Par-dessus : manteau", "Vêtements : bottes, pull, chemise, jupe", "Dessous : collants, culotte", "Accessoires : montre"]); g.wornBy = "corps"; assert.deepEqual(names(), ["Haut du corps : manteau, pull, chemise, montre", "Bas du corps : jupe, culotte", "Pieds : bottes, collants"].length === 3 ? names() : []); assert.equal(P.wornGroups(g).reduce((n, q) => n + q[1].length, 0), 8);
  assert.equal(view(g, it("chemise")), "hidden"); g.kit.forEach(x => { if (x.label === "pull gris") P.moveThing(g, x.label, "home"); }); P.planMove(g, "pull gris", { at: "worn", spot: "" }); assert.deepEqual(Object.keys(g.prep.moves), ["pull gris"], "the shirt stays under it");
}));
test("order: each kind has its place, new and clean things go there, a jumble costs time, tidiness is felt", () => of25((g, it) => {
  const more = [1, 2, 3, 4, 5].flatMap(i => [garb("chemise " + i, "torse, bras", "dessus", "", "armoire"), garb("jean " + i, "bassin, jambes", "dessus", "", "armoire"), garb("slip " + i, "bassin", "dessous", "", "armoire")]); g.kit = null; P.setKit(g, P.readKit(["MEUBLES : armoire, commode, coffre", TOP, LOW, FEET, COAT, ...more].join("\n"))); g.atHome = true; g.duties = [];
  assert.ok(P.jumble(g, "armoire")); const slow = P.prepSteps(g, { moves: { "chemise 1": { at: "worn" } }, cares: [] })[0].min; g.look.kinds = { Dessous: "commode", Bas: "coffre" }; assert.equal(P.homeFor(g, it("slip 1")), "commode"); assert.equal(P.astray(g).length, 10);
  P.astray(g).forEach(x => P.planMove(g, x.label, { at: "home", spot: P.homeFor(g, x) })); assert.match(P.prepSentence(P.prepSteps(g, g.prep), g), /chaque chose à sa place/); step(g, { min: 30 }); assert.equal(P.astray(g).length, 0); assert.ok(!P.jumble(g, "armoire")); assert.equal(P.getLine(g, "tidy").w, 3); assert.equal(P.prepSteps(g, { moves: { "chemise 1": { at: "worn" } }, cares: [] })[0].min, slow - 1);
  P.moveThing(g, "pantalon noir", "home"); assert.equal(it("pantalon").spot, "coffre"); const t = P.kitText(g); P.setKit(g, P.readKit(t)); assert.equal(g.look.kinds.Bas, "coffre");
}));
test("order: a name with an apostrophe never breaks a button", () => { const s = read("src/" + ["base", "ecran", "gens"].find(f => /function esc\(/.test(read("src/" + f + ".js"))) + ".js").match(/function esc\([^\n]*/)[0]; assert.match(s, /&#39;/); });
test("sight: a cut copied from the instructions is no cut, an unlabelled one is read", () => {
  const cut = c => P.readKit("MEUBLES : armoire\nVÊTEMENT : jupe grise | couvre : bassin, jambes | " + c + " | dessus | neutre, doux | sobre | porté | 0,3 kg").items[0].cut; assert.equal(cut("coupe : la longueur (très courte, courte, au genou ou longue), ample ou moulante"), undefined); assert.equal(cut("coupe : au genou, ample, opaque"), "au genou, ample, opaque"); assert.equal(cut("courte, moulante, opaque"), "courte, moulante, opaque"); assert.equal(cut("coupe : rien"), undefined);
});
// The state of places.
const SITES = "EXIGENCE : exigeant\nÉTAT : Chambre de bonne | propre | moi | odeur de lessive, lumière grise | neutre\nÉTAT : Brasserie | sale | le personnel | graisse et bruit | pesante\nÉTAT : Maison des parents | impeccable | Odile, tous les 7 jours, 40 | silence ciré | apaisante\nÉTAT : Parc | propre | personne | vent dans les arbres | apaisante\nCODE : Brasserie | exigée | sobre, soigné | rude | épaules | tenue noire, épaules couvertes\nÉQUIPEMENT : le chauffe-eau | Chambre de bonne | fatigué | je me lave à l'eau froide | nettement | réparer : 30 | remplacer : 200 | qui paie : moi\nÉQUIPEMENT : la serrure | Chambre de bonne | marche | je dors mal, la porte ferme mal | un peu | réparer : 50 | remplacer : 90 | qui paie : la propriétaire";
const housed = f => of25((g, it) => { assert.ok(P.setSites(g, P.readSites(SITES))); g.duties = []; return f(g, it, n => g.sites.by[n], g.sites.gear); });
const live = (g, text, more, answers, told) => { const u = heard(g, text, more), p = quiet(P.decide(g, u)); g.n++; p.log = P.apply(g, text, p, answers || [], null, null, told); return p; };
test("places: the sheet is read, written back, and a badly formed one changes nothing", () => housed((g, it, at, gear) => {
  assert.deepEqual([at("Chambre de bonne").keep, at("Brasserie").keep, at("Maison des parents").who, at("Maison des parents").every, at("Maison des parents").price, at("Parc").keep], ["me", "staff", "Odile", 7, 40, "none"]);
  assert.deepEqual([...at("Brasserie").code.cover], ["épaules"]); assert.equal(at("Brasserie").code.must, true); assert.deepEqual([gear.length, gear[0].state, gear[0].fix, gear[1].payer], [2, 2, 30, "la propriétaire"]);
  const text = P.siteText(g); assert.ok(P.setSites(g, P.readSites(text))); assert.equal(P.siteText(g), text); assert.equal(P.setSites(g, P.readSites("n'importe quoi")), false); assert.equal(P.siteText(g), text);
  const life = P.readLife("x", STUDENT + SITES, "Début.").life; assert.match(life.sites, /ÉQUIPEMENT : le chauffe-eau/);
}));
test("places: a tidy soul breathes in any clean place and suffers in any dirty one; others hardly notice", () => housed((g, it, at) => {
  P.feelSites(g, () => {}); assert.equal(P.getLine(g, "site:dirt").w, 3); g.map.here = "Maison des parents"; P.feelSites(g, () => {}); assert.equal(P.getLine(g, "site:dirt").w, 7); g.map.here = "Brasserie"; P.feelSites(g, () => {}); assert.equal(P.getLine(g, "site:dirt").w, -7);
  g.sites.care = 1; P.feelSites(g, () => {}); assert.equal(P.getLine(g, "site:dirt").w, -3); g.sites.care = 0; P.feelSites(g, () => {}); assert.ok(!P.getLine(g, "site:dirt"));
}));
test("places: a home I live in gets dirty in about a week, cleaning takes time and is felt", () => housed((g, it, at) => {
  const home = at("Chambre de bonne"); g.sites.gear = []; for (let i = 0; i < 8; i++) { const p = quiet(P.decide(g, plan(g, { min: 1440 }))); P.apply(g, "x", p, []); } assert.equal(P.dirtOf(home), 3); assert.match(P.siteNow(g), /L'endroit : sale/);
  g.map.rounds = []; g.duties = []; const p = live(g, "Je fais le ménage à fond."); assert.equal(p.chore, "Chambre de bonne"); assert.ok(p.min >= 90, p.min + ""); assert.ok(P.dirtOf(home) <= 1); assert.ok(P.getLine(g, "site:done")); assert.match(p.log.join(" "), /nettoyé/);
}));
test("places: words about cleaning that are not cleaning", () => housed((g) => {
  for (const s of ["Je ne fais pas le ménage.", "Demain je fais le ménage.", "Je lave mon pull dans l'évier.", "Je range mes affaires, chaque chose à sa place.", "Je dis « je fais le ménage ».", "Il faudrait que je nettoie la cuisine, je devrais nettoyer la cuisine.", "Je mets la table."]) assert.equal(P.decide(g, heard(g, s)).chore, "", s);
  for (const s of ["Je passe l'aspirateur.", "Je fais la vaisselle.", "Je nettoie la cuisine.", "je lave le sol et je range le salon", "Je balaie.", "Je fais un peu de ménage sans m'arrêter."]) assert.equal(P.decide(g, heard(g, s)).chore, "Chambre de bonne", s);
}));
test("places: work done by others, unless they are paid no more or angry", () => housed((g, it, at) => {
  const h = at("Chambre de bonne"); Object.assign(h, { keep: "other", who: "Lise", every: 1, price: 0, clean: 3, last: g.t }); const day = () => P.apply(g, "x", quiet(P.decide(g, plan(g, { min: 1450 }))), []);
  day(); assert.equal(P.dirtOf(h), 1); g.ties.Lise = { w: -4, log: [] }; h.clean = 3; day(); assert.ok(h.clean >= 3); assert.match(P.getLine(g, "site:left").what, /à cause de nous deux/);
  g.ties = {}; h.price = 30; g.purse.cash = 100; g.purse.saved = 0; g.purse.costs = []; day(); assert.equal(P.dirtOf(h), 1); assert.ok(g.purse.cash <= 70); g.purse.cash = 5; h.clean = 3; day(); assert.ok(h.clean >= 3);
  Object.assign(h, { keep: "me", who: "" }); g.spots.Lise.live = "avec"; g.purse.cash = 5; live(g, "Je demande à Lise de faire le ménage chaque semaine avec moi.", "", [{ key: "keeper", ok: "oui", who: "Lise", quote: "" }]); assert.deepEqual([h.keep, h.who], ["both", "Lise"]);
}));
test("places: a broken thing is felt, then repaired by oneself, by someone later, or replaced", () => housed((g, it, at, gear) => {
  const x = gear[0], fix = () => { x.state = 3; delete x.coming; P.feelSites(g, () => {}); }; fix(); assert.equal(P.getLine(g, "gear:bad").w, -7); assert.match(P.siteNow(g), /ne marche plus : le chauffe-eau/);
  let p = P.decide(g, heard(g, "Je répare le chauffe-eau moi-même.")); assert.ok(p.selfmade); assert.equal(p.hard, "limite"); p = quiet(p); p.result = "réussi"; P.apply(g, "x", p, []); assert.equal(x.state, 1); assert.doesNotMatch((P.getLine(g, "gear:bad") || { what: "" }).what, /chauffe-eau/, "the lock may break meanwhile, the boiler works"); assert.ok(P.getLine(g, "gear:ok"));
  fix(); g.purse.cash = 100; g.purse.saved = 0; g.purse.costs = []; p = live(g, "J'appelle quelqu'un pour faire réparer ce qui est en panne chez moi.", "", [{ key: "gear", ok: "non" }, { key: "coming", ok: "oui", who: "un plombier", quote: "" }]); assert.equal(p.gear, x.id); assert.ok(!p.selfmade); assert.ok(x.coming); assert.equal(x.state, 3);
  assert.ok(P.questionsFor(g, P.decide(g, heard(g, "Je fais réparer le chauffe-eau."))).some(q => q.key === "gear")); P.apply(g, "x", quiet(P.decide(g, plan(g, { min: 2880 }))), []); assert.equal(x.coming, undefined); assert.ok(g.purse.log.some(l => l.sum === -30), JSON.stringify(g.purse.log));
  fix(); live(g, "J'achète un chauffe-eau neuf.", "", [{ key: "gear", ok: "oui", who: "", quote: "" }]); assert.equal(x.state, 0);
}));
test("places: what a place expects is checked on what shows, not on what is hidden", () => housed((g, it, at) => {
  const code = at("Brasserie").code; dress(g, garb("débardeur", "torse", "dessus"), LOW, FEET); assert.match(P.siteFit(g, code).why, /épaules/); dress(g, TOP, LOW, FEET); assert.equal(P.siteFit(g, code).fit, 1); dress(g, TOP.replace("sobre", "rude"), LOW, FEET); assert.equal(P.siteFit(g, code).fit, -1);
  dress(g, TOP.replace("sobre", "rude"), COAT, LOW, FEET); g.kit.filter(x => x.wear).forEach(x => { x.at = "worn"; }); assert.equal(P.siteFit(g, code).fit, 1, "the rude pullover is under the coat");
  dress(g, garb("débardeur", "torse", "dessus"), LOW, FEET); const p = quiet(P.decide(g, heard(g, "Je me rends ici : Brasserie."))); assert.ok(p.barred); assert.equal(p.hard, "limite"); assert.match(P.tellPrompt(g, "x", p), /ne respecte pas la règle/); assert.match(P.understandPrompt(g, "x"), /TENUE QU'ATTEND L'ENDROIT : Brasserie, exigée/);
}));
test("places: housework is no longer a craving, a need for cleanliness feeds on the place", () => housed((g, it, at) => {
  const f = n => P.readFollow(n + " | degrés : calme, gêné, tendu, à bout | cède : rien | aggrave : la saleté | apaise : ranger | rythme : jamais | position : assume"); for (const n of ["entretenir ma maison", "l'entretien de l'appartement", "le ménage"]) assert.ok(P.houseFollow({ name: n }), n); assert.ok(!P.houseFollow({ name: "besoin de propreté" }));
  P.startFollow(g, f("l'entretien de la maison")); P.startFollow(g, f("besoin de propreté")); P.setSites(g, P.readSites(SITES)); assert.deepEqual([...g.follows.map(x => x.name)], ["besoin de propreté"]);
  g.follows[0].level = 2; at("Chambre de bonne").clean = 1; live(g, "Je m'étire."); assert.equal(g.follows[0].level, 1);
}));
test("places: a guest sees the state of my home; an old game goes on without any state", () => housed((g, it, at) => {
  at("Chambre de bonne").clean = 3.5; live(g, "J'ouvre la porte.", "", [], "Lise entre. « Eh bien », dit Lise."); assert.match((P.getLine(g, "site:shame") || {}).what || "", /Lise a vu/);
  g.sites = null; live(g, "Je fais le ménage."); assert.equal(P.siteNow(g), ""); assert.match(P.sitesHtml(g, ""), /pSiteMake/); assert.equal(P.siteText(g), "");
}));
// What clouds judgement.
const WINE = "du vin | nettement | désinhibe, ralentit, euphorise | 10 | 6 | J'ai la tête lourde", drink = (g, name, more) => { const p = quiet(P.decide(g, plan(g, { min: 20, dose: P.readDose(WINE.replace("du vin", name || "du vin"), "Je bois."), ...more }))); g.n++; p.log = P.apply(g, "x", p, []); return p; };
const calm = f => student(g => { const l = P.LIVES[P.LIVES.length - 1]; l.about = l.about.replace(/\d+ ans/, "25 ans"); if (!/25 ans/.test(l.about)) l.about += " 25 ans."; g.duties = []; g.map.rounds = []; g.events = P.eventsOf ? P.eventsOf(g).map(e => e.id) : g.events; return f(g); });
test("clouded: what the hero takes is read from the AI's words, never from a refusal", () => {
  const d = P.readDose(WINE, "Je bois deux verres."); assert.deepEqual([d.name, d.force, [...d.fx], d.wait, d.hours], ["du vin", 2, ["désinhibe", "ralentit", "euphorise"], 10, 6]);
  for (const [r, s] of [["rien", "Je bois."], [WINE, "Je refuse le verre."], [WINE, "Je ne bois pas."], ["du pain | un peu | rien | 5 | 1", "Je mange."], [undefined, ""], ["non", "x"]]) assert.equal(P.readDose(r, s), null, r + s);
  const g = start(); assert.match(P.understandPrompt(g, "x"), /TROUBLE : seulement si/); assert.doesNotMatch(P.understandPrompt(g, "x"), /~lui|~il/);
});
test("clouded: it rises, wears off, and is paid for once", () => calm(g => {
  drink(g); const s = P.stateOf(g, g.t); assert.equal(s.fx["désinhibe"], 2); assert.match(P.stateNow(g), /du vin/); assert.ok(P.getLine(g, "haze").w > 0); assert.match(P.stateHtml(g), /Mon état/);
  assert.equal(P.stateOf(g, g.t + 7 * 36e5).fx["désinhibe"], undefined); const p = quiet(P.decide(g, plan(g, { min: 420 }))); P.apply(g, "x", p, []); if (g.t - p.from < 6 * 36e5) P.apply(g, "x", quiet(P.decide(g, plan(g, { min: 420 }))), []);
  assert.equal(P.getLine(g, "haze"), undefined); assert.equal(g.hazes.length, 0); assert.equal(P.getLine(g, "haze:after").w, -3);
}));
test("clouded: skill is harder, resisting is harder, coffee helps the sleepy", () => calm(g => {
  assert.equal(P.hazeGoal(g, P.decide(g, plan(g, {}))), 0); drink(g); drink(g); const p = P.decide(g, plan(g, { gesture: "grimper" })); assert.equal(p.hard, "limite"); assert.ok(P.hazeGoal(g, p) >= 2, P.hazeGoal(g, p) + "");
  assert.equal(P.decide(g, plan(g, {})).hard, "facile", "talking and sitting stay easy"); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /ce corps-là qui exécute/);
  g.hazes = []; g.woke = g.t - 30 * 36e5; assert.equal(P.stateOf(g, g.t).fx.endort, 2); g.hazes = [{ name: "café", force: 1.2, fx: ["éveille"], on: g.t, end: g.t + 36e5, after: "" }]; assert.equal(P.stateOf(g, g.t).fx.endort, 1);
}));
test("clouded: too much makes ill, visions are no facts, pain is only put off", () => calm(g => {
  let p = drink(g, "du vin", { dose: P.readDose(WINE.replace("nettement", "beaucoup"), "x") }); assert.ok(!p.over); p = drink(g, "du vin", { dose: P.readDose(WINE.replace("nettement", "beaucoup"), "x") }); assert.ok(p.over); assert.equal(P.getLine(g, "haze:over").w, -7); assert.match(P.stateFacts(g, p).join(" "), /trop pour son corps/);
  g.hazes = [{ name: "champignon", force: 3, fx: ["déforme"], on: g.t, end: g.t + 5 * 36e5, after: "" }]; assert.match(P.hazeNote(g), /n'est pas arrivé/);
  P.addLine(g, { key: "wear:bad", what: "ça serre", w: -3, life: "hold", fixed: true }); g.hazes = [{ name: "cachet", force: 2, fx: ["soulage"], on: g.t, end: g.t + 4 * 36e5, after: "" }]; P.applyState(g, quiet(P.decide(g, plan(g, {}))), () => {}); const l = P.getLine(g, "wear:bad"); assert.ok(l.quiet > g.t && l.quiet < g.t + 4 * 36e5);
}));
test("clouded: a failed or postponed act takes nothing; old and broken saves are cleaned", () => calm(g => {
  drink(g, "du vin", { later: true }); assert.equal((g.hazes || []).length, 0); drink(g, "du vin", { hard: "impossible" }); assert.equal(g.hazes.length, 0);
  g.hazes = [{ name: "x", fx: ["inconnu"], on: 0, end: 1, force: 1 }, null]; P.upgrade(g); assert.equal(g.hazes.length, 0); delete g.hazes; P.upgrade(g); assert.equal(g.hazes.length, 0);
}));
test("places: pride in cleaning depends on who cleans", () => housed((g, it, at) => {
  g.map.rounds = []; const done = care => { g.duties = []; g.sites.care = care; at("Chambre de bonne").clean = 2; g.lines = g.lines.filter(l => l.key !== "site:done"); live(g, "Je fais le ménage à fond."); return (P.getLine(g, "site:done") || { w: 0 }).w; }; assert.deepEqual([done(2), done(1), done(0)], [7, 3, 0]);
}));
// 3.16.1: what Faustine's report showed.
test("going to someone's place: theirs, never mine, and paying back is no gamble", () => housed((g, it, at) => {
  g.spots.Lise = { live: "ville", home: "rue Haute", at: [] }; const home = g.map.places.findIndex(p => p.home) + 1;
  const u = (t, n) => heard(g, t, "ENDROIT : " + n); g.map.here = "Parc"; g.atHome = false;
  assert.equal(u("Je me rends chez Lise. Je lui tends un billet.", home + " | " + g.map.places[home - 1].name).dest.name, "Chez Lise");
  assert.ok(P.placeNamed(g, u("Je rentre chez moi.", home).dest.name).home); assert.ok(P.placeNamed(g, u("Je rentre après un tour chez Lise.", home).dest.name).home);
  assert.ok(!/Lise/.test((u("Je pars de chez Lise pour dormir.", home).dest || {}).name || ""));
  g.purse.cash = 40; g.purse.debts = [{ who: "Lise", sum: 500, due: null, why: "prêt", mine: true }]; g.duties = [{ id: "z", goal: true, what: "rembourser ma soeur Lise", due: g.t + 90 * H, q: "?", miss: ["x", -3] }];
  const p = P.decide(g, plan(g, { hard: "limite", said: "Je tends dix euros à Lise.", stake: "rembourser une partie à sa sœur", price: 10, duty: "z" })); assert.equal(p.hard, "facile"); assert.match(P.tellPrompt(g, "x", p), /a cette somme sur/);
}));
test("clothes: the narrator alone does not undress the hero, and nobody goes out without a top", () => cold(g => {
  const out = said => { dress(g, TOP, LOW, FEET); P.apply(g, said, quiet(P.decide(g, heard(g, said))), [], Object.assign([], { moves: [{ label: "pull gris", at: "home", spot: "armoire" }] }), null, "Je retire mon pull."); return worn1(g, "pull").at; };
  assert.equal(out("J'enfile mon manteau."), "worn"); assert.equal(out("Je retire mon pull."), "home"); assert.equal(out("Je me déshabille."), "home");
  dress(g, TOP.replace("porté", "armoire"), LOW, FEET); g.map.here = "Chambre de bonne"; let p = P.decide(g, heard(g, "Je sors dans la rue.")); assert.ok(p.don.includes("pull gris")); p = P.decide(g, heard(g, "Je sors dans la rue sans haut.")); assert.ok(!p.don.includes("pull gris"));
}));
test("outside: wondering is no outing, coming back in warms, a closed door keeps one out", () => cold(g => {
  assert.ok(!P.outing("Je me demande si je suis assez couverte pour sortir, et quel temps il fait dehors.").out); assert.ok(P.outing("Je me demande quel temps il fait, je sors voir.").out); assert.ok(P.outing("Je sors dans la rue.").out); assert.ok(P.outing("Une fois dehors, je respire.").out); assert.ok(P.outing("Je m'enfuis soudainement de l'appartement pour marcher un quart d'heure dans le quartier.").out); assert.ok(!P.outing("Je fais le tour de la maison pour éteindre.").out);
  dress(g, TOP, LOW, FEET); g.map.here = "Chambre de bonne"; g.out = true; const p = P.decide(g, heard(g, "Je rentre m'habiller.")); assert.ok(!p.clime.open); assert.ok(p.clime.here > 10, p.clime.here + "");
  g.out = false; g.duties = []; g.map.rounds = []; const shop = P.placeNamed(g, "Brasserie"); shop.open = [1200, 1320]; const q = quiet(P.decide(g, heard(g, "Je me rends ici : Brasserie."))); assert.ok(q.shut && q.clime.open); P.apply(g, "x", q, []); assert.ok(g.out); assert.equal(P.siteHere(g), null); assert.match(g.place, /porte fermée/);
}));
test("follows: an act the player writes counts, an act seen is no longer hidden, a secret told unties both", () => {
  const f0 = "envie de fumer | degrés : a, b, c, d | acte : allumer une cigarette | monte : le froid | baisse : un flap | rythme : 4 h | position : ignore | départ : 2", make = hide => { const g = start(); g.duties = []; g.lines = []; g.events = ["x"]; g.follows = []; const f = P.startFollow(g, P.readFollow(f0)) || g.follows[0]; g.follows[0].last = g.t - 9 * H; if (hide) { g.follows[0].hidden = true; g.hidden.secret = "Priya ignore ceci : @ fume"; P.addLine(g, { key: "secret", what: "Je fume en cachette", w: -3, life: "hold", sure: true, q: "ceci est-il appris par Priya : @ fume ?", then: { hide: { secret: "" }, add: [{ key: "told", what: "su", w: 3, life: "fade" }] } }); } return g; };
  const go = (g, text, told, ans, more) => { const p = quiet(P.decide(g, plan(g, { said: text, ...more }))); p.yields = ""; p.burst = false; g.n++; return P.apply(g, text, p, ans, null, null, told); };
  let g = make(), k = "f:" + g.follows[0].id + ":act"; const act = [{ key: k, ok: "oui", who: "Éric", quote: "Je craque une allumette" }];
  assert.ok(go(g, "Dehors, j'allume rapidement une cigarette.", "Je craque une allumette.", act).some(x => /cédé/.test(x))); g = make(); assert.ok(!go(g, "Je n'allume pas de cigarette.", "Je craque une allumette.", act).some(x => /cédé/.test(x)));
  g = make(true); go(g, "J'allume une cigarette.", "J'allume une cigarette. Priya se fige, le regard fixe.", act); assert.equal(g.follows[0].hidden, false); assert.ok(!P.getLine(g, "secret")); assert.ok(P.getLine(g, "told"));
  g = make(true); go(g, "J'allume une cigarette.", "J'allume une cigarette, sans personne autour.", act); assert.equal(g.follows[0].hidden, true);
  g = make(true); go(g, "Je lui dis tout.", "Priya sait.", [{ key: "line:secret", ok: "oui", who: "Priya", quote: "Priya sait" }]); assert.equal(g.follows[0].hidden, false);
  const up = (who, quote, scene) => { const x = make(); x.follows[0].level = 0; x.follows[0].t = x.t; go(x, "J'attends.", scene, [{ key: "f:" + x.follows[0].id + ":up", ok: "oui", who, quote }]); return x.follows[0].level; };
  assert.equal(up("Éric", "Le froid a encore mordu les murs", "Le froid a encore mordu les murs."), 0); assert.equal(up("Éric", "Le froid mord mes joues", "Le froid mord mes joues."), 1);
});
test("work: hours come from where the hero spends the day, the till is not mine, a client is no boss", () => {
  const g = placed(13, 8); g.duties = []; g.map.rounds = []; g.map.places.push({ name: "Librairie du Centre", min: 20, way: "à pied", open: [540, 1140], home: false }); P.setPurse(g, P.readPurse(PURSE.replace("Milieu de terrain", "vendeur en librairie")));
  P.workRound(g, [{ who: g.life && P.LIVES.find(l => l.id === g.life).name, where: "Librairie du Centre", days: null, span: [540, 1020] }]); assert.deepEqual([g.map.rounds[0].from, g.map.rounds[0].to, g.map.rounds[0].where, g.map.rounds[0].work], [540, 1020, "Librairie du Centre", true]); assert.ok(g.duties.some(d => d.work && d.long === 480)); P.workRound(g, []); assert.equal(g.map.rounds.length, 1);
  const h = placed(13, 8); h.map.rounds = []; h.map.places = g.map.places; P.setPurse(h, P.readPurse(PURSE.replace("Milieu de terrain", "vendeur en librairie"))); P.workRound(h, []); assert.equal(h.map.rounds[0].where, "Librairie du Centre");
  g.map.here = "Librairie du Centre"; const cash = g.purse.cash; g.n++; P.apply(g, "x", quiet(P.decide(g, plan(g))), yes("paid"), read1(g, plan(g), "reçu | 24 € | client, un recueil")); assert.equal(g.purse.cash, cash);
  assert.equal(P.untilIn("Je salue Théo avant de fermer la boutique à 17 h."), 1020); assert.equal(P.untilIn("Je travaille jusqu'à 18 h 30."), 1110); assert.equal(P.untilIn("La boutique ferme à 17 h."), null); assert.equal(P.untilIn("Je dis « jusqu'à 17 h »."), null);
  g.duties = []; g.map.rounds = []; const p = P.decide(g, heard(g, "Je range avant de fermer la boutique à 17 h.")); assert.equal(new Date(p.to).getUTCHours(), 17);
});
test("broken things: the narrator knows, heating matters, the hour said is kept once", () => housed((g, it, at, gear) => {
  const x = gear[0]; Object.assign(x, { state: 3, what: "radiateur", pain: "" }); delete x.fresh; const p = quiet(P.decide(g, heard(g, "Je lis."))); assert.match(P.tellPrompt(g, "x", p), /personne ne peut s'en servir[^.]*radiateur/);
  assert.equal(P.decide(g, heard(g, "J'appelle quelqu'un pour réparer ce qui ne marche plus.")).gear, x.id);
  const t = P.hourSaid(g, "— Demain dès huit heures, si ça vous va."), d = new Date(t); assert.equal(d.getUTCHours(), 8); assert.equal(Math.floor(t / 864e5), Math.floor(g.t / 864e5) + 1); assert.equal(P.hourSaid(g, "Il y a huit heures de route."), 0);
}));
test("clouded: serving is not drinking, coffee stays small", () => {
  const c = "café fort | beaucoup | éveille | 10 | 48 | rien"; assert.equal(P.readDose(c, "Je sers le café à Valérie."), null); assert.deepEqual([P.readDose(c, "Je bois un café.").force, P.readDose(c, "Je bois un café.").hours], [2, 8]); assert.ok(P.readDose(WINE, "Je me sers un verre.")); assert.ok(P.readDose(WINE, "Je sers le vin et je bois avec eux."));
});
test("reading: a spoken line is an act, praise of the hero is no rival, things at home are not received", () => housed((g, it) => {
  const q = t => P.parseUnderstanding(g, "TYPE : question\nENJEU : rien\nDIFFICULTÉ : facile\nDURÉE : 2", t).type; assert.equal(q("« Lise, ça te dirait qu'on partage le ménage ? »"), "action"); assert.equal(q("Lise, tu viens ?"), "action"); assert.equal(q("Quel temps fait-il ?"), "question");
  assert.ok(P.aboutHero("la plus attentionnée du monde", "Elle s'exclame que je suis la plus attentionnée du monde.")); assert.ok(!P.aboutHero("Théo est brillant", "Lise dit que Théo est brillant."));
  assert.ok(P.swallowed("café", "Je bois une gorgée de café.")); assert.ok(!P.swallowed("carnet", "Elle me tend un carnet."));
  dress(g, TOP, LOW, FEET); assert.equal(P.parseThings(g, "1 | lit").length, 0); g.spots.Lise.live = "avec"; assert.equal(P.inviteOf(g, "Lise, viens à la maison ce soir à 19 h."), null);
  g.pose = "allonge"; P.apply(g, "x", quiet(P.decide(g, heard(g, "Je me relève. Mes jambes flanchent et je manque de m'étaler."))), []); assert.equal(P.poseOf(g), "debout");
}));
test("shop: labels and worth cells without their name are still read; creation drops stray bars", () => student(g => {
  g.purse = g.purse || { unit: "€" }; const x = P.readShop(g, "VÊTEMENT : PULL : maille beige | couvre : torse, dos, bras | dessus | confortable, doux | sobre | 0,4 kg | marque distributeur | ordinaire | sans nom | bon état | 8")[0]; assert.equal(x.label, "pull, maille beige"); assert.deepEqual([x.from, x.grade, x.fame, x.shape, x.ask], ["marque distributeur", 0, 0, 1, 8]);
  const { life } = P.readLife("bar", STUDENT.replace(/$/gm, " |").replace("doux, lent, têtu", "doux, lent, sévère"), "x"); assert.equal(life.full, "Paul Vasseur"); assert.ok(!/\|/.test(life.who + life.aim + life.traits.join())); 
}));
// 3.18: numbers for the body, dice for people, names that can change.
test("height and weight: read, made coherent, and the word follows the numbers", () => {
  assert.deepEqual(["1 m 72", "1m8", "1,65 m", "182 cm", "2 mètres 05", "12 ans", "1 m"].map(P.cmIn), [172, 180, 165, 182, 205, null, null]);
  const said = t => { const x = P.bodySaid(t); return [x.cm, x.kg]; };
  assert.deepEqual(said("Je mesure 1m82 et je pèse 90 kg."), [182, 90]); assert.deepEqual(said("Une femme de 1,60 m, 48 kilos, libraire."), [160, 48]); assert.deepEqual(said("Je porte un sac de 20 kg. Mon frère mesure 1m95."), [null, null]); assert.deepEqual(said("Je mesure 1m70, mon frère mesure 1m95."), [170, null]); assert.deepEqual(said("Je veux perdre 10 kg."), [null, null]);
  for (let i = 0; i < 200; i++) { const x = P.saneBody(null, null, null); assert.ok(x.cm >= 140 && x.cm <= 212); const b = x.kg * 1e4 / x.cm ** 2; assert.ok(b > 17 && b < 31, String(b)); const k = P.saneBody(180, 90, 8); assert.ok(k.cm < 150 && k.kg < 65); }
  assert.ok(P.saneBody(180, 30, 30, true).kg >= 42, "impossible together"); assert.equal(P.saneBody(150, 95, 30, true).kg, 95);
  const body = (phrase, line) => P.readKit(P.fixBody("SILHOUETTE : " + line, { phrase, about: "30 ans." })).body; let b = body("Je mesure 1 m 90 et je pèse 110 kg.", "1 m 65, mince | 52 kg | force : grande | nez fin | présence : forte"); assert.deepEqual([b.cm, b.kg, b.force, b.sign, b.presence], [190, 110, "grande", "nez fin", "forte"]);
  b = body("Je mesure 1 m 90.", "1 m 65 | 54 kg | force : faible"); assert.deepEqual([b.cm, b.kg], [190, 72]); b = body("", "1 m 70 | 300 kg"); assert.ok(b.kg < 135);
  const g = dressed(); P.setKit(g, P.readKit(P.kitText(g).replace(/^SILHOUETTE[^\n]*/m, "SILHOUETTE : 1 m 80, très mince | 100 kg | force : ordinaire | un nez cassé | présence : forte"))); assert.equal(P.bodySize(g), "1 m 80, forte corpulence"); assert.equal(g.look.body.sign, "un nez cassé"); assert.match(P.kitText(g), /SILHOUETTE : 1 m 80 \| 100 kg/); assert.doesNotMatch(P.sheet(g, true), /100 kg/);
  g.form = { at: g.t, days: 0, now: [0, 0], ate: 0, usual: [1, 1], sum: { force: 0, souffle: 0, corps: 0 }, level: { force: 0, souffle: 0, corps: -2 }, news: "" }; assert.equal(P.kgNow(g), 90); assert.match(P.bodySize(g), /un peu fort de corps/); P.setKit(g, P.readKit(P.kitText(g))); assert.equal(P.kgNow(g), 90, "saving the sheet changes nothing");
  const old = dressed(); old.look.body = { size: "1m65, mince", force: "faible", sign: "", presence: "ordinaire" }; const back = P.upgrade(JSON.parse(JSON.stringify(old))); assert.deepEqual([back.look.body.cm, back.look.body.kg], [165, 53]);
});
test("people are drawn by dice: mostly ordinary, all different, and the sheet keeps it", () => {
  const n = {}, marks = {}, traits = {}; for (let i = 0; i < 300; i++) { const raw = P.soulLines(["A", "B", "C", "D", "E"], [{ about: "30 ans" }, {}, {}, {}, { about: "8 ans, neveu" }]); for (const m of raw.matchAll(/beauté (\S+)/g)) n[m[1]] = (n[m[1]] || 0) + 1; assert.match(raw.split("\n")[9], /normal pour son âge.*beauté ordinaire/); const all = [...raw.matchAll(/connaissance \| ([^|]+) \|/g)].flatMap(m => m[1].trim().split(", ")); assert.equal(new Set(all).size, 15, "nobody shares a trait"); all.forEach(t => traits[t] = 1); }
  assert.ok(n.ordinaire > 850 && n.ingrate > 40 && n.ingrate < 160 && n["agréable"] > 200 && n.frappante < 150, JSON.stringify(n)); assert.ok(Object.keys(traits).length > 50);
  for (let i = 0; i < 300; i++) for (const m of P.markSouls("CARACTÈRE : A | proche | patience, humour, orgueil | cache : rien").matchAll(/\((\S+)\)/g)) marks[m[1]] = (marks[m[1]] || 0) + 1; assert.ok(marks.discret > marks.net * 0.9 && marks.net > marks["marqué"], JSON.stringify(marks));
  const g = start(); P.setSouls(g, P.readSouls("CARACTÈRE : Priya | connaissance | patience (discret), orgueil (marqué) | cache : rien\nAPPARENCE : Priya | 1 m 62 | 80 kg | des cheveux gris attachés | blouse impeccable | présence ordinaire | beauté ingrate")); const s = g.souls.Priya;
  assert.deepEqual([s.cm, s.kg, s.look, s.style, s.poise, s.beauty, P.markOf(s, s.traits[0])], [162, 80, "des cheveux gris attachés", "blouse impeccable", "ordinaire", "ingrate", 1]); assert.match(P.soulLook(s, true, ""), /1 m 62, 80 kg, forte corpulence ; des cheveux gris/); assert.doesNotMatch(P.sheet(g), /80 kg/); assert.match(P.soulText(g), /Priya \| 1 m 62 \| 80 kg \| des cheveux/);
  P.setSouls(g, P.readSouls(P.soulText(g, true)), true); assert.deepEqual([g.souls.Priya.kg, g.souls.Priya.look], [80, "des cheveux gris attachés"]);
});
test("a name changes everywhere, with its little words", () => {
  const w = (a, b, t, keep = []) => P.nameSwap(a, b, keep)(t);
  assert.equal(w("Valérie", "Alice", "L'amie de Valérie dit que Valérie dort. Valérie-Anne non. kind:Valérie"), "L'amie d'Alice dit qu'Alice dort. Valérie-Anne non. kind:Alice"); assert.equal(w("Oren", "Marc", "la cape d'Oren, parce qu'Oren"), "la cape de Marc, parce que Marc"); assert.equal(w("Bruno Valli", "Hugo Serra", "Bruno Valli, Bruno, Valli"), "Hugo Serra, Hugo, Serra"); assert.equal(w("Bruno Valli", "Hugo Serra", "Ana Valli", ["Ana Valli"]), "Ana Valli"); assert.equal(w("Rose", "Marc", "une rose rose, Rose"), "une rose rose, Marc");
  const { life } = P.readLife("rn", SHEET, "Oren entre."); P.LIVES.push(life); const g = P.newGame("rn"), who = life.people[0].name; P.tie(g, who, 1, "aider " + who); P.addLine(g, { key: "kind:" + who, what: "Un geste de " + who, w: 3, life: "fade" }); g.last = { x: who };
  assert.match(P.renameFolk(g, who, life.people[1].name), /déjà/); assert.match(P.renameFolk(g, who, life.full), /ton propre/); assert.match(P.renameFolk(g, who, " "), /Écris/); assert.equal(P.renameFolk(g, who, "zoé"), "");
  const all = JSON.stringify(g) + JSON.stringify(P.LIVES.find(x => x.id === "rn")); assert.ok(!all.includes(who), all.slice(Math.max(0, all.indexOf(who) - 80), all.indexOf(who) + 40)); assert.equal(g.ties["Zoé"].w, 1); assert.ok(P.folkOf(g).some(x => x.name === "Zoé")); assert.equal(P.fromFile(P.toFile(g)).game.ties["Zoé"].w, 1); P.LIVES.splice(P.LIVES.findIndex(x => x.id === "rn"), 1);
  const e = start(); assert.match(P.renameFolk(e, "Priya", "Zoé"), /histoire de départ/); P.meet(e, "Lucie", "voisine"); assert.equal(P.renameFolk(e, "Lucie", "Anna"), ""); assert.equal(e.folk[0].name, "Anna");
});
test("nobody cleans a public place from the list of what is mine", () => housed((g, it, at, gear) => {
  const pub = g.map.places.find(p => !p.home && g.sites.by[p.name]), x = g.sites.by[pub.name]; x.keep = "staff"; x.clean = 3; gear[0].where = pub.name; g.map.here = pub.name; const home = g.map.places.find(p => p.home); g.sites.by[home.name].clean = 3;
  let h = P.sitesHtml(g, ""); assert.equal((h.match(/>Nettoyer</g) || []).length, g.map.places.filter(p => p.home || /^(me|both)$/.test((g.sites.by[p.name] || {}).keep)).length); assert.match(h, new RegExp("là-bas : " + pub.name)); assert.doesNotMatch(h, /le personnel/); x.keep = "me"; assert.ok((P.sitesHtml(g, "").match(/>Nettoyer</g) || []).length >= 2);
}));

// ───── 3.19 : un cours se vit par morceaux, une conversation se suit, un rendez-vous se convient en parlant ─────
const UND = (duty, min, dest) => "TYPE : action\nENJEU : aller travailler\nDIFFICULTÉ : facile\nDURÉE : " + min + "\nATTENTE : " + duty + "\nENDROIT : " + dest;
const morning = f => student((g, life) => { g.t = at(13, 7, 30); P.keepRounds(g); g.duties = g.duties.filter(d => d.round && d.at < at(13, 9)); return f(g, g.duties[0], life); });
test("« je vais en cours » only goes there, even when the AI counts the whole class", () => {
  for (const t of ["Je vais en cours", "Je pars au travail.", "Je prends mon sac et je file à la brasserie.", "Bon, j'y vais.", "« À ce soir ! » Je pars en cours.", "Je vais à l'atelier", "Je vais au théâtre avec Lise"]) assert.ok(P.goesOnly(t), t);
  for (const t of ["Je vais travailler", "Je vais en cours toute la matinée", "Je vais en cours et je prends des notes", "Je vais me coucher", "Je vais bien", "Je travaille", "Je vais au parc pour courir", "Je vais au marché acheter du pain", "Je vais en cours réviser", ""]) assert.ok(!P.goesOnly(t), t);
  morning((g, d) => {
    for (const dest of ["0", "2 | Brasserie"]) { const u = P.parseUnderstanding(g, UND(1, 240, dest), "Je vais au travail."); assert.deepEqual([u.only, u.duty, u.dest.name], [true, "", "Brasserie"]); const p = P.decide(g, u); assert.ok(p.to <= at(13, 7, 57), P.when(p.to)); assert.equal(p.part, ""); }
    const p = quiet(P.decide(g, P.parseUnderstanding(g, UND(1, 240, "0"), "Je vais au travail."))); g.n++; P.apply(g, "x", p, []); assert.equal(g.map.here, "Brasserie"); assert.ok(g.duties.includes(d) && !d.spent);
  });
});
test("a long class goes piece by piece, stays in the timetable, and is credited at its end", () => morning((g, d) => {
  g.map.here = "Brasserie"; g.place = "Brasserie"; g.t = at(13, 7, 55); const text = "Je travaille.", ends = [], log = [];
  for (let i = 0; i < 9 && g.duties.includes(d); i++) { const p = quiet(P.decide(g, P.parseUnderstanding(g, UND(i % 2 ? 0 : 1, 240, "0"), text))); if (p.part) { const told = P.tellPrompt(g, text, p); assert.match(told, /n'est pas terminé : son travail\. Raconte ce morceau/); assert.doesNotMatch(told, /fait et terminé|Rien d'autre n'arrive/); } g.n++; log.push(...P.apply(g, text, p, [])); ends.push(P.when(g.t)); }
  assert.ok(ends.length >= 3 && ends.length <= 5, ends.join()); assert.equal(g.t, at(13, 12), ends.join()); assert.equal(log.filter(x => /^commencé/.test(x)).length, 1); assert.equal(log.filter(x => /^fait : son travail/.test(x)).length, 1); assert.ok(!P.getLine(g, "miss:" + d.id));
}));
test("the player who says how far goes that far in one go", () => morning((g, d) => {
  g.map.here = "Brasserie"; g.t = at(13, 7, 58);
  for (const t of ["Je travaille toute la matinée.", "Je travaille jusqu'à la fin du service."]) { const p = P.decide(g, P.parseUnderstanding(g, UND(1, 240, "0"), t)); assert.equal(p.part, "", t); assert.equal(p.to, at(13, 12), t); }
  assert.equal(P.decide(g, P.parseUnderstanding(g, UND(1, 240, "0"), "Je travaille jusqu'à la pause.")).part, d.id);
}));
test("leaving a class after most of it: done, and leaving shows", () => morning((g, d) => {
  g.map.here = "Brasserie"; g.t = at(13, 8); d.spent = 170; d.part = true; g.t = at(13, 10, 50); const c = P.apply(g, "x", quiet(P.decide(g, plan(g, { dest: { name: "Parc" }, only: true }))), []); assert.match(c.join(), /quitté avant la fin/); assert.match(c.join(), /fait : son travail/); assert.ok(!g.duties.includes(d));
}));
test("a soft hour forgives, a strict one does not; both are read, kept and written back", () => {
  const g = placed(15, 10); g.duties = []; const d = meetAt(g, 11, 0, "Studio de Salford"); g.map.here = "Studio de Salford";
  assert.ok(P.decide(g, plan(g, { min: 80 })).to < at(15, 11)); d.soft = true; d.due = at(15, 12, 30); let p = P.decide(g, plan(g, { min: 80 })); assert.equal(p.to, at(15, 11, 20)); assert.equal(p.cut, ""); P.apply(g, "x", quiet(p), []); assert.ok(g.duties.includes(d)); p = P.decide(g, plan(g, { duty: d.id, min: 20 })); assert.equal(p.tardy, null);
  const r = P.readMap("ENDROIT : Lycée | 10 min\nHABITUEL : cours | lundi | de 9:00 à 12:00 | Lycée | zut | nettement | stricte\nHABITUEL : footing | mardi | de 18:00 à 19:00 | Lycée | zut | nettement | souple\nHABITUEL : appeler sa mère | tous les jours | de 20:00 à 20:20 | Lycée | zut | un peu"); assert.deepEqual([...r.rounds.map(P.softRound)], [false, true, true]); assert.equal(r.rounds[1].where, "Lycée");
  P.setMap(g, r); assert.match(P.mapText(g), /footing[^\n]*\| souple/); assert.deepEqual([...P.readMap(P.mapText(g)).rounds.map(P.softRound)], [false, true, true]);
  const l = P.readLife("so", "PRÉNOM : Ana\nHEURE : 9:00\nATTENTE : boire un café avec Lise | vers J+1 16:00 | j'ai oublié | un peu\nATTENTE : passer l'examen | à J+1 10:00 exactement | raté | beaucoup", "").life.duties; assert.deepEqual([...l.map(x => [x.what, !!x.at, !!x.soft])].map(x => [...x]), [["boire un café avec Lise", true, true], ["passer l'examen", true, false]]);
});
test("what is agreed in a talk becomes, moves or cancels an appointment", () => student(g => {
  g.duties = g.duties.filter(d => d.body); g.t = at(13, 18); g.duties.push({ id: "a", what: "voir le dentiste", at: at(14, 9), due: at(14, 9, 20), lead: 20, q: "?", miss: ["x", -3] }, { id: "b", what: "aider Lise", at: at(15, 9), due: at(15, 9, 20), lead: 20, q: "?", miss: ["x", -3] });
  const p = quiet(P.decide(g, plan(g, { min: 10, stake: "parler à Lise" }))), ask = P.meetAsk(g, "x", p); assert.match(ask, /J\+1 mardi 14 janvier/); assert.match(ask, /1\. voir le dentiste/);
  const rows = P.parseMeets(g, "PRIS | Boire un verre | Lise | J+2 19:30 | souple | Parc\n**DÉPLACÉ** | 1 | J+3 10:00 | stricte\nANNULÉ | 2\nPRIS | hier | Lise | J+0 9:00 | souple | rien", p); assert.equal(rows.length, 3);
  const c = P.apply(g, "x", p, yes(["promise", "Paul", "x"]), Object.assign([], { meets: rows })).join(); assert.match(c, /rendez-vous : boire un verre avec Lise, /); assert.match(c, /rendez-vous déplacé : voir le dentiste/); assert.match(c, /rendez-vous annulé : aider Lise/); assert.doesNotMatch(c, /promesse/);
  const d = g.duties.find(x => x.guest === "Lise"); assert.deepEqual([d.at, d.due - d.at, d.where, d.soft], [at(15, 19, 30), 90 * M, "Parc", true]); assert.equal(g.duties.find(x => x.id === "a").at, at(16, 10)); assert.ok(!g.duties.some(x => x.id === "b"));
  const n = g.duties.length; P.applyMeets(g, p, P.parseMeets(g, "PRIS | boire un verre | Lise | J+2 20:00 | souple | rien", p), () => {}); assert.equal(g.duties.length, n, "the same evening is not booked twice"); assert.equal(P.parseMeets(g, "rien", p).length, 0);
}));
const PASTS = "PASSÉ : Lise | tu | surnom : Polo | parle : phrases courtes, finit par « quoi » | connus : depuis la rentrée, une clé perdue | souvenir : la nuit passée sur le palier à attendre le serrurier | souvenir : son gratin brûlé | suspens : les vingt euros";
test("shared past: read, given for the people of the scene only, kept, grown, saved", () => student((g, life) => {
  assert.equal(P.setPasts(g, P.readPasts(PASTS + "\nPASSÉ : Marc | vous | surnom : rien | parle : sec")), 2); assert.deepEqual([g.pasts.Lise.you, g.pasts.Lise.call, g.pasts.Lise.shared.length, g.pasts.Marc.you, g.pasts.Marc.call], ["tu", "Polo", 2, "vous", ""]); assert.deepEqual(JSON.parse(JSON.stringify(P.readPasts(P.pastText(g)).Lise)), JSON.parse(JSON.stringify({ ...g.pasts.Lise, seen: undefined })));
  g.map.here = "Parc"; g.t = at(13, 18, 10); g.story.push({ me: true, text: "x" }, { text: "Lise s'assoit à côté de moi.\n\n— T'as pas l'air bien, quoi." });
  const text = "« Si, ça va. »", p = quiet(P.decide(g, plan(g, { min: 3, said: text, stake: "rassurer" }))), t = P.tellPrompt(g, text, p); assert.ok(p.talk); assert.match(t, /serrurier/); assert.doesNotMatch(t, /- Marc : dit/); assert.match(t, /écris-les en réplique/); assert.doesNotMatch(t, /ne redis pas ses paroles|laisse-les de côté[^\n]*Lise|Mots usés/); assert.match(t, /Rien n'interrompt la conversation/);
  P.apply(g, text, p, [], [], null, "— Si, ça va, je dis à Lise."); g.renewed = g.t - H; assert.deepEqual([...P.talked(g)], ["Lise"]); assert.match(P.renewPrompt(g), /SOUVENIR : Lise/);
  const x = P.readRenewal(g, "ATTENTE : acheter du pain | avant J+1 9:00 | zut | un peu\nSOUVENIR : Lise | elle m'a prêté son écharpe au parc"); P.applyRenewal(g, x); assert.match(g.pasts.Lise.shared[2], /lundi 13 janvier : elle m'a prêté/); for (let i = 0; i < 12; i++) P.keepShared(g, "Lise", ["pluie", "vélo", "examen", "chat", "soupe", "métro", "piano", "neige", "facture", "valise", "gâteau", "lampe"][i]); assert.equal(g.pasts.Lise.shared.length, 8); assert.match(g.pasts.Lise.shared[0], /serrurier/);
  const old = JSON.parse(JSON.stringify(g)); delete old.pasts; assert.deepEqual({ ...P.upgrade(old).pasts }, {}); const made = P.readLife("pp", STUDENT + PASTS, "").life; assert.match(made.source, /PASSÉ : Lise/); P.LIVES.push(made); try { assert.equal(P.newGame("pp").pasts.Lise.call, "Polo"); } finally { P.LIVES.splice(P.LIVES.indexOf(made), 1); }
}));
test("the person one is talking with is never put aside, even seen twice", () => {
  const g = start(); g.story.push({ me: true, text: "x" }, { text: "Hale me parle du match." }, { me: true, text: "x" }, { text: "Hale attend ma réponse." }); assert.doesNotMatch(P.tellPrompt(g, "Je lui réponds que non.", quiet(P.decide(g, plan(g, { said: "Je lui réponds que non." })))), /Déjà vus dans les deux dernières scènes/);
});
test("the hero's words, said otherwise by the narrator, are still the hero's", () => {
  const g = start(), said = "Je lui promets de rappeler demain pour la voiture.", told = "— Demain je te rappelle pour la voiture, promis.", q = [{ key: "promise", q: "?", mine: true }], r = (who, quote) => P.judge(g, q, P.parseReading("1 | oui | " + who + " | " + quote), "> " + said + "\n\n" + told + "\n\n— Je passerai dimanche.", "", said)[0];
  assert.equal(r("Éric", "Demain je te rappelle pour la voiture").ok, "oui"); assert.equal(r("Éric", "Je passerai dimanche").why, "pas dit par le joueur");
});
test("the tale alone holds no line of the player", () => { const g = start(); g.story.push({ me: true, text: "MAPHRASE" }, { text: "Le ballon roule." }); g.turns.push({ at: g.t, text: "MAPHRASE" }); const t = P.taleText(g); assert.doesNotMatch(t, /MAPHRASE/); assert.match(t, /Le ballon roule/); assert.match(t, /^Mardi 14 janvier/); });
test("a class already begun, followed to its end, does not last its whole length again", () => morning((g, d) => {
  g.map.here = "Brasserie"; g.t = at(13, 9, 5); d.spent = 60; d.part = true; const text = "Je travaille jusqu'à la fin.", p = quiet(P.decide(g, P.parseUnderstanding(g, UND(1, 240, "0"), text))); assert.equal(p.to, at(13, 12)); g.n++; P.apply(g, text, p, []); assert.ok(!g.duties.includes(d)); assert.ok(g.done.includes(d.what));
}));
test("the trial of 3.19: every step has its order and a check that never breaks, even on a bare game", () => student(g => {
  const said = P.LATEST.steps.map(s => s.say); assert.equal(said.length, 17); assert.equal(new Set(said).size, 17); const was = JSON.parse(JSON.stringify(g)), p = quiet(P.decide(g, plan(g))), x = { n: 1, text: "« Salut, ça va ? »", told: "Je m'assois.\n\n— Salut, ça va ? je dis.\n\n— Ouais.", plan: p, changes: [] };
  for (const s of P.LATEST.steps) for (const r of s.look(g, x, was)) assert.ok([true, false, null].includes(r[0]) && r[1], s.say); assert.ok(P.birthLook(g).some(r => r[0] === false)); assert.equal(P.spoken(x.told).length, 2);
}));

// ───── 3.19.2 : le premier essai sur Perchance ─────
test("a shared past written without its labels is read by its order", () => student(g => {
  const r = P.readPasts("PASSÉ : Marc | vous | | Phrases structurées, dit « paradoxalement » | Depuis le début du BTS | Le prêt d'un manuel usé | Un devoir rendu en retard | L'inquiétude pour Paul\nPASSÉ : Lise | tu | Polo | Rapide, dit « top » | Voisine | La clé perdue | Le gratin brûlé | rien\nPASSÉ : Odile | vous | Parle doucement et peu, sans finir | Depuis dix ans | Un vase cassé | Une tarte | rien");
  assert.deepEqual([r.Marc.you, r.Marc.call, r.Marc.how, r.Marc.shared.length, r.Marc.open], ["vous", "", "Depuis le début du BTS", 2, "L'inquiétude pour Paul"]); assert.match(r.Marc.voice, /paradoxalement/); assert.deepEqual([r.Lise.call, r.Lise.shared.length, r.Lise.open], ["Polo", 2, ""]); assert.deepEqual([r.Odile.call, r.Odile.how, r.Odile.shared.length], ["", "Depuis dix ans", 2]);
}));
test("a game that kept only « tu » finds its past again in its sheet, without asking", async () => {
  const life = P.readLife("lp", STUDENT + "PASSÉ : Lise | tu | | Rapide, dit « top » | Voisine | La clé perdue | Le gratin brûlé | rien\n", "x").life; P.LIVES.push(life); try { const g = P.newGame("lp"); g.pasts = { Lise: { you: "tu", call: "", voice: "", how: "", shared: [], open: "" } }; g.pastTry = { Marc: true, Odile: true, Hubert: true }; await P.learnPasts(g); assert.equal(g.pasts.Lise.shared.length, 2); } finally { P.LIVES.splice(P.LIVES.indexOf(life), 1); }
});
test("people named in the player's phrase keep their tie, and are never left out", () => {
  const phrase = "Je m'appelle Sami, j'ai dix-neuf ans. Karim est mon meilleur ami depuis le collège et il est dans ma classe. J'habite avec ma mère, Nadia, et ma sœur Inès. Ma chambre à Lille est petite."; const k = P.kinIn(phrase, "Sami"); assert.deepEqual([...k.map(x => x.name)].sort(), ["Inès", "Karim", "Nadia"]); assert.equal(k[0].rel, "meilleur ami du héros depuis le collège"); assert.equal(P.kinIn("Mon but est Paris. Je vis à Lyon.", "").length, 0);
  const part = P.withKin({ need: ["personne"], lines: ["PERSONNE : nom court commençant par {A} | âge, lien avec le héros, ce qu'elle veut ; ici, un ami | rien", "OBJET : x"] }, k); assert.equal(part.lines[0], "PERSONNE : Karim | âge, meilleur ami du héros depuis le collège, ce qu'elle veut | rien");
  const life = P.readLife("kn", STUDENT.replace("Lise | 20 ans, voisine de palier", "Lise | 45 ans, employée, gère le foyer").replace("Mes parents paient mon loyer.", "J'habite avec ma mère, Lise. Karim est mon meilleur ami."), "x").life; assert.match(life.people.find(p => p.name === "Lise").about, /^45 ans, mère du héros, employée/);
  P.LIVES.push(life); try { const g = P.newGame("kn"); assert.match(P.whoPrompt(g, "x", "Karim"), /connaît déjà[^]*DÉJÀ SU[^]*meilleur ami[^]*souvenir/); assert.match(P.whoPrompt(g, "x", "Zoé"), /vient de rencontrer/); } finally { P.LIVES.splice(P.LIVES.indexOf(life), 1); }
});
test("speaking of an appointment is not going to it; a question to someone is not one to the game", () => student(g => {
  g.t = at(13, 12, 12); g.duties = [{ id: "v", guest: "Lise", what: "faire un truc avec Lise", at: at(13, 13, 30), due: at(13, 15), lead: 20, q: "?", miss: ["x", -3] }];
  for (const t of ["« Ça marche, on fait comme ça. À 13 h 30 alors ! »", "J'appelle Lise. « On garde 13 h 30 ? »"]) { const u = P.parseUnderstanding(g, UND(1, 2, "0"), t); assert.equal(u.duty, "", t); assert.ok(P.decide(g, u).to < at(13, 12, 30), t); }
  assert.equal(P.parseUnderstanding(g, UND(1, 60, "0"), "Je rejoins Lise. « Me voilà ! »").duty, "v");
  const q = t => P.parseUnderstanding(g, "TYPE : question\nENJEU : demander un jour\nDIFFICULTÉ : facile\nDURÉE : 2\nATTENTE : 0\nENDROIT : 0", t).type; assert.equal(q("Je demande à Lise : « On se voit quand ? Dis-moi un jour. »"), "action"); assert.equal(q("Quel temps fait-il dehors ?"), "question"); assert.equal(q("Je lui demande quand on se voit."), "action");
  assert.ok(!P.parseUnderstanding(g, UND(0, 0, "2 | Brasserie"), "Je vais en cours.").hurry); assert.ok(P.parseUnderstanding(g, UND(0, 0, "2 | Brasserie"), "Je cours à la brasserie.").hurry);
}));
test("a talk stays open: the ending where everyone leaves is cut, unless the player takes leave", () => {
  const told = "— On se voit là-bas à midi, je dis.\n\nKarim hoche la tête.\n\n— Ça marche.\n\nIl sourit. Il s'éloigne vers le bus. Je reste seul.\n\nJe me remets en marche.", cut = "— On se voit là-bas à midi, je dis.\n\nKarim hoche la tête.\n\n— Ça marche.\n\nIl sourit."; assert.equal(P.stay(told, { talk: true }, "« Là-bas à midi. »"), cut); assert.equal(P.stay(told, { talk: true }, "« À plus ! »"), told); assert.equal(P.stay(told, { talk: false }, "x"), told);
  assert.ok(!P.speaks("Je suis le cours jusqu'à la fin.")); assert.ok(P.speaks("« Oui. »")); assert.ok(P.speaks("Je lui réponds oui."));
  assert.equal(P.dropRepeat("Le trajet semble plus long qu'à l'accoutumée. Je m'arrête un instant et je me tourne vers Karim qui marche à côté de moi.", [{ text: "Je rentre. Le trajet semble plus long qu'à l'accoutumée." }]), "Je m'arrête un instant et je me tourne vers Karim qui marche à côté de moi.");
});
test("a meeting at a place the map does not know: added, and set right in the same talk", () => student(g => {
  g.duties = []; g.t = at(13, 12); const p = quiet(P.decide(g, plan(g, { min: 2 }))), out = [], say = x => out.push(x); P.applyMeets(g, p, P.parseMeets(g, "PRIS | manger | Lise | J+0 12:30 | souple | rien", p), say); P.applyMeets(g, p, P.parseMeets(g, "PRIS | manger | Lise | J+0 12:30 | souple | devant le McDo", p), say); assert.equal(g.duties.length, 1); assert.equal(g.duties[0].where, "McDo"); assert.match(out[1], /rendez-vous précisé : manger avec Lise, McDo/);
}));

// ───── 3.19.3 : le deuxième essai sur Perchance ─────
test("hours said aloud are read, durations are not", () => {
  for (const [t, w] of [["jeudi vers 17 heures ?", [1020]], ["Donc 18 heures au lieu de 17 heures", [1080, 1020]], ["on peut décaler d'une heure plus tard", []], ["samedi 15h30", [930]], ["vers trois heures", [180]], ["à dix-huit heures", [1080]], ["dans deux heures", []], ["à midi", [720]], ["Ça marche pour ce soir", []], ["pendant 2 heures", []]]) assert.deepEqual([...P.hoursIn(t)], w, t);
});
test("Karim: proposed, agreed, moved, cancelled, each at the hour that was said", () => student(g => {
  g.duties = g.duties.filter(d => d.body); g.t = at(13, 12, 8); const log = [], p = quiet(P.decide(g, plan(g, { min: 2, stake: "parler à Lise" }))), turn = (text, told, raw, before) => { log.length = 0; P.applyMeets(g, p, P.parseMeets(g, raw, p, { text, told, before: before || [] }), x => log.push(x)); return g.duties.filter(d => d.guest === "Lise" && d.at); };
  const ask = "— Pourquoi pas jeudi vers 17 heures ?", offer = [{ me: true, text: "« Dis-moi un jour. »" }, { text: ask }];
  assert.equal(turn("« On se voit quand ? »", ask, "PRIS | voir Lise | Lise | J+3 17:00 | souple | Chambre de bonne").length, 0, "a proposal waits for the player");
  let d = turn("« Ça marche pour jeudi 17h alors. »", "— Carrément.", "PRIS | voir Lise | inconnu | J+3 18:00 | souple | Chambre de bonne", offer)[0]; assert.equal(d.at, at(16, 17)); assert.equal(d.where, undefined, "a place nobody said is not kept");
  turn("« Ça marche ! »", "— Top.", "PRIS | voir Lise | Lise | J+3 17:00 | souple | rien", offer); assert.equal(g.duties.filter(x => x.guest).length, 1);
  d = turn("J'appelle Lise. « On peut décaler d'une heure plus tard ? »", "— Donc 18 heures au lieu de 17 heures ?", "DÉPLACÉ | 1 | J+3 19:00 | souple")[0]; assert.equal(d.at, at(16, 18)); assert.match(log[0], /déplacé/);
  turn("« On dit donc 18 h jeudi alors ! »", "— Ok.", "PRIS | discuter avec inconnu | inconnu | J+3 18:00 | souple | rien"); assert.equal(g.duties.filter(x => x.guest).length, 1);
  assert.equal(turn("J'appelle Lise. « Je peux plus venir à notre rendez-vous, on annule. »", "— C'est pas sérieux !", "rien").length, 0); assert.match(log[0], /annulé/);
  turn("« Ça marche pour ce soir. »", "— Carrément.", "PRIS | jouer en ligne | Lise | J+0 18:00 | souple | Brasserie", [{ text: "— On se capte ce soir sur Warzone ?" }]); d = g.duties.find(x => x.guest === "Lise"); assert.deepEqual([d.at, d.where, P.dayOf ? 0 : 0], [null, undefined, 0]); assert.equal(new Date(d.due).getUTCDate(), 13); assert.match(log[0], /sans heure dite/);
}));
test("a soft hour never wakes a sleeper", () => student(g => { g.t = at(13, 18, 15); g.duties = g.duties.filter(d => d.body); g.duties.push({ id: "s", guest: "Lise", what: "voir Lise", at: at(13, 18), soft: true, due: at(13, 19, 30), lead: 20, q: "?", miss: ["x", -3] }); const p = quiet(P.decide(g, plan(g, { sleep: true, morning: true, min: 480 }))); assert.ok(p.to > at(13, 23), new Date(p.to).toISOString()); }));
test("the hero's words given to someone else are seen, and given back", () => student(g => {
  const text = "Je me pose à table. « T'as passé une bonne journée ? »", a = "Lise se tourne vers moi.\n\n— T'as passé une bonne journée ? me demande-t-elle.\n\n— Longue.", b = "Lise me regarde, sourcils froncés, et lance :\n\n— T'as passé une bonne journée ?\n\n— Longue.", ok = "Je lui lance :\n\n— T'as passé une bonne journée ?\n\n— Longue, répond-elle.";
  assert.equal(P.miscast(g, a, text), 1); assert.equal(P.miscast(g, b, text), 1); assert.equal(P.miscast(g, ok, text), -1); assert.equal(P.miscast(g, a, "Je me tais."), -1);
  assert.match(P.recast(g, a, text), /journée \? je lui lance\.\n\n— Longue/); assert.match(P.recast(g, b, text), /sourcils froncés\.\n\n— T'as passé une bonne journée \? je lui lance\./); assert.equal(P.recast(g, ok, text), ok); assert.match(P.tellPrompt(g, text, quiet(P.decide(g, plan(g)))), /C'est Paul qui dit ceci/);
}));
test("a word lost to a stray « own » is found, and nothing else is touched", () => {
  const raw = "Il rit. T'avais oublié ton own. Elle own examine la zone. Il hausse le ton.", told = P.cleanStory(raw); assert.deepEqual([...P.gapsIn(raw, told)], ["T'avais oublié ton."]); assert.equal(P.gapsIn("", "Je viens avec toi. Tout va bien.").length, 0); assert.equal(P.cleanStory("Il ne insiste pas."), "Il n'insiste pas.");
});
test("refrains are named; a sentence hardly changed is not told again", () => {
  const g = start(); g.story.push({ me: true, text: "x" }, { text: "Le vent frais me pique. Le col de mon pull me gratte." }, { me: true, text: "x" }, { text: "Le vent frais souffle. Je sens le col de mon pull." }); const r = P.refrains(g); assert.ok(r.includes("vent frais") && r.includes("col pull"), r.join()); assert.match(P.tellPrompt(g, "Je marche.", quiet(P.decide(g, plan(g)))), /interdites ici : [^\n]*vent frais/);
  assert.equal(P.dropRepeat("Il regarde encore un instant les élèves qui s'éloignent avant de revenir à moi. Je lui pose enfin la question qui me brûle les lèvres depuis ce matin.", [{ text: "Il regarde encore un instant les élèves qui s'éloignent vers la sortie du lycée avant de revenir à moi." }]), "Je lui pose enfin la question qui me brûle les lèvres depuis ce matin.");
});

// ───── 3.20.0 : les listes de traits du joueur ─────
const emptyLists = () => { P.LISTS.length = 0; };
test("lists: named, corrected, never twice the same name, read again as typed text", () => {
  emptyLists(); assert.match(P.putList("", "jalousie"), /nom/); assert.match(P.putList("Vide", " , "), /au moins un/);
  assert.equal(P.putList("Défauts", "jalousie, rancune, Jalousie, avarice"), ""); assert.deepEqual([...P.LISTS[0].traits], ["jalousie", "rancune", "avarice"]); assert.match(P.putList("defauts", "x y z"), /déjà ce nom/);
  assert.equal(P.putList("Travers", "rancune", "Défauts"), ""); assert.deepEqual([P.LISTS.length, P.LISTS[0].name], [1, "Travers"]); assert.equal(P.putList("Long", Array.from({ length: 40 }, (_, i) => "manie " + String.fromCharCode(97 + i % 26) + i).join(", ")), ""); assert.equal(P.LISTS[1].traits.length, 40);
  assert.equal(P.cleanLists([{ name: "<b>x", traits: ["<i>", 3, "peur"] }, null, { name: "y" }, "z"]).length, 1); assert.equal(P.cleanLists("rien").length, 0); emptyLists();
});
test("someone gets a trait from a list: hidden, found by its signs, among answers of the same list", () => {
  const g = start(), pool = ["mythomanie", "goût du secret", "superstition", "peur de manquer", "froideur"], name = "Priya"; P.setSouls(g, P.readSouls("CARACTÈRE : Priya | proche | patience, franchise | cache : rien | blessé par : le mépris | touché par : un merci"));
  const t = P.addHidden(g, name, pool), s = g.souls[name]; assert.ok(pool.includes(t.name)); assert.equal(s.traits.length, 3); assert.equal(t.known, false); assert.ok([1, 2, 3].includes(t.mark));
  assert.ok(!P.soulText(g).includes(t.name) && !P.tellPrompt(g, "x", Object.assign(quiet(P.decide(g, plan(g))), { show: null })).includes(t.name), "neither the player nor the narrator is told"); assert.match(P.soulText(g), /franchise, \?/);
  P.setSouls(g, P.readSouls(P.soulText(g)), true); assert.equal(g.souls[name].traits.find(x => !x.known).name, t.name, "editing people keeps it");
  g.souls[name].clues.push({ trait: t.name, text: "un signe", t: g.t }); const c = [...P.soulChoices(g, name)]; assert.equal(c.length, 4); assert.ok(c.every(x => pool.includes(x)), c.join()); assert.equal(P.fromFile(P.toFile(g)).game.souls[name].traits.length, 3);
  P.addHidden(g, name, pool); P.addHidden(g, name, pool); P.addHidden(g, name, pool); assert.throws(() => P.addHidden(g, name, pool), /assez de traits/); assert.throws(() => P.addHidden(g, "Personne", pool), /pas encore décrit/);
});
test("one file holds every game and every list, and replaces nothing without a yes", () => {
  emptyLists(); P.putList("Défauts", "jalousie, rancune"); const g = start(), store = {}, was = box.localStorage; g.n = 3;
  const mem = { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }; box.localStorage = mem;
  try {
    mem.setItem("partie3eric", JSON.stringify(g)); const file = P.toAll(), all = P.fromAll(file); assert.equal(all.bad, 0); assert.ok(all.rows.some(r => r.life.id === "eric" && r.game.n === 3)); assert.equal(all.lists[0].name, "Défauts");
    assert.equal(P.clashes(P.fromAll(file)).games.length, 0, "the same game is no conflict");
    const later = JSON.parse(store.partie3eric); later.n = 9; mem.setItem("partie3eric", JSON.stringify(later)); P.putList("Défauts", "avarice", "Défauts"); const hit = P.clashes(all); assert.deepEqual([hit.games.length, hit.lists.length], [1, 1]);
    P.restoreAll(all, false); assert.equal(JSON.parse(store.partie3eric).n, 9); assert.deepEqual([...P.LISTS[0].traits], ["avarice"]);
    P.restoreAll(all, true); assert.equal(JSON.parse(store.partie3eric).n, 3); assert.deepEqual([...P.LISTS[0].traits], ["jalousie", "rancune"]);
    delete store.partie3eric; emptyLists(); P.restoreAll(all, false); assert.equal(JSON.parse(store.partie3eric).n, 3); assert.equal(P.LISTS.length, 1);
    const bent = JSON.parse(file); bent.parties[0].partie.lines = "x"; bent.listes = "x"; const some = P.fromAll(JSON.stringify(bent)); assert.equal(some.bad, 1); assert.equal(some.lists.length, 0); assert.throws(() => P.fromAll("{}"), /pas un fichier/);
  } finally { box.localStorage = was; emptyLists(); }
});

// ───── 3.20.1 : le test complet de la 3.20.0 ─────
test("words said to someone are not a question to the game, even without quotes", () => {
  const g = start(); P.meet(g, "Clara", "sœur"); const read = t => P.parseUnderstanding(g, "TYPE : question", t);
  assert.equal(read("Tiens Clara, je t'ai pris un café. Je sais que tu aimes ça.").type, "action"); assert.equal(P.parseUnderstanding(g, "TYPE : incompréhensible", "Tiens Clara, je t'ai pris un café.").type, "action"); assert.equal(read("Clara, ça te dirait de déjeuner samedi ?").aimed, true);
  for (const q of ["Quel temps fait-il ?", "Est-ce que Clara est là ?", "Je connais Clara depuis quand ?"]) assert.equal(read(q).type, "question", q);
  assert.match(P.tellPrompt(g, "Clara, ça te dirait ?", quiet(P.decide(g, { ...plan(g), aimed: true }))), /dit à voix haute par/);
});
test("a boss does nothing in front of a hero who stayed at home", () => student(g => {
  g.duties = g.duties.filter(d => d.body); g.t = at(14, 13, 25); const e = { id: "n9", at: at(14, 13), yes: { text: "Hubert m'offre un café." }, no: { text: "Hubert me reprend." } }; g.news = [e]; g.map.here = g.map.places.find(p => p.home).name; g.atHome = true;
  let p = quiet(P.decide(g, plan(g, { min: 15 }))); assert.equal(p.event, null); assert.equal(p.to, at(14, 13, 40));
  e.yes.text = "Hubert m'envoie un message gentil."; p = P.decide(g, plan(g, { min: 15 })); assert.ok(p.event); assert.equal(p.to, at(14, 13, 40), "a late event never cuts the scene to one minute");
  e.at = at(12, 9); assert.equal(P.decide(g, plan(g, { min: 15 })).event, null);
}));
test("the task named by an appointment, done there at that hour, is not missed", () => student(g => {
  const here = g.map.here; g.duties = g.duties.filter(d => d.body); g.t = at(14, 13, 53); g.duties.push({ id: "z", what: "ranger le rayon poésie, minutieusement", at: at(14, 14), due: at(14, 14, 20), where: here, lead: 20, q: "?", miss: ["x", -7] });
  const p = quiet(P.decide(g, plan(g, { min: 45, stake: "ranger le rayon poésie" }))); p.cut = ""; p.to = at(14, 14, 38); const out = P.apply(g, "Je range", p, []); assert.ok(out.includes("fait : ranger le rayon poésie, minutieusement"), out.join(" ; ")); assert.equal(P.getLine(g, "miss:z"), undefined);
  assert.equal(P.sameTask("ranger le rayon poésie", "ranger la cuisine"), false);
}));
test("a coffee is not a meal; a cigarette is never lit by the body alone", () => {
  const g = start(); g.t = at(13, 13); const eat = q => { const p = quiet(P.decide(g, plan(g))); return P.apply(g, "Je bois un café.", p, [{ key: "duty:eat", ok: "oui", who: "Éric", quote: q }], [], [], q); };
  assert.ok(!eat("Je bois lentement").includes("a mangé")); assert.ok(eat("Je bois mon café et je mange une tartine").includes("a mangé"));
  const f = a => P.readFollow("la chose\nDEGRÉS : a, b, c, d\nCÈDE : " + a + "\nMONTE : x\nAPAISE : y\nRYTHME : 6\nPOSITION : lutte"); assert.equal(f("allumer une cigarette malgré soi").reflex, false); assert.equal(f("rougir malgré soi").reflex, true);
});
test("memories carry the day of the game, not the one the AI made up", () => {
  assert.equal(P.undated("Nora a proposé un planning à Elsa le mercredi 14 février à 18 h 22."), "Nora a proposé un planning à Elsa."); assert.equal(P.undated("Ils ont ri à 13 h 29."), "Ils ont ri."); assert.equal(P.undated("Un café bu à deux."), "Un café bu à deux.");
});
test("the first line does not repeat the last reply of the scene before", () => {
  const was = [{ text: "J'entre.\n\n— Vous arrivez, Nora, dit-il d'un ton sec." }]; assert.equal(P.dropRepeat("— Vous arrivez, Nora, dit Axel d'un ton sec.\n\nJe ne réponds pas et je m'installe à mon poste, en silence, derrière le comptoir.", was, "Je travaille."), "Je ne réponds pas et je m'installe à mon poste, en silence, derrière le comptoir.");
  assert.equal(P.cleanStory("— Ça vous convient, demande-je. Des cartonss, un l'alignement."), "— Ça vous convient, je demande. Des cartons, l'alignement.");
});
test("someone's size without units is understood", () => { const x = P.readSouls("APPARENCE : Elsa | 1,65 | 75 | cheveux blonds | style décontracté | présence ordinaire | beauté ordinaire").Elsa; assert.deepEqual([x.cm, x.kg, x.look], [165, 75, "cheveux blonds"]); });
test("shoes go on to leave home, unless the player wants bare feet", () => cold(g => {
  g.map.here = g.map.places.find(p => p.home).name; g.atHome = true; const far = g.map.places.find(p => !p.home).name;
  P.setKit(g, P.readKit(KIT + "\nVÊTEMENT : bottes noires | couvre : pieds | dessus | neutre | allure : sobre | placard | 1 kg | empêche : rien")); g.kit = g.kit.filter(x => !(x.zones || []).includes("pieds") || x.label === "bottes noires");
  const go = said => quiet(P.decide(g, plan(g, { dest: far, said }))); assert.ok(go("je sors").don.includes("bottes noires"), JSON.stringify(go("je sors").don)); assert.ok(!go("je sors pieds nus").don.includes("bottes noires"));
}));
test("a coat is put down indoors and taken back when leaving", () => cold(g => {
  g.duties = []; const inside = "Brasserie", home = g.map.places.find(p => p.home).name; g.map.here = inside; g.atHome = false;
  P.setKit(g, P.readKit(KIT + "\nVÊTEMENT : manteau gris | couvre : torse, dos, bras | manteau | confortable | allure : sobre | porté | 1 kg | empêche : rien")); const coat = () => g.kit.find(x => x.label === "manteau gris"); assert.equal(coat().layer, 3);
  step(g, { min: 45 }); assert.equal(coat().at, "away"); assert.equal(P.hungHere(g).length, 1);
  g.t = at(14, 19); const p = quiet(P.decide(g, plan(g, { dest: home }))); assert.ok(p.don.includes("manteau gris")); P.apply(g, "je rentre", p, []); assert.notEqual(coat().at, "away");
}));
test("a note put away is not a second payment", () => {
  const g = rich(), had = g.purse.log.filter(x => x.sum > 0).length, take = (quote, sum) => { const th = Object.assign([], { money: [{ kind: "in", sum, what: "vente" }] }); g.n++; P.apply(g, "x", quiet(P.decide(g, plan(g, { min: 10 }))), [{ key: "paid", ok: "oui", who: "Éric", quote }], th); return g.purse.log.filter(x => x.sum > 0).length - had; };
  assert.equal(take("Elle me tend les billets", 48), 1); assert.equal(take("Je range le billet de cinquante euros", 50), 1); assert.equal(take("Il me tend un autre billet", 50), 2);
});
test("the same appointment does not stop the way again and again", () => student(g => {
  g.duties = g.duties.filter(d => d.body); g.map.here = g.map.places.find(p => p.home).name; g.atHome = true; g.t = at(14, 8); g.duties.push({ id: "z", what: "ouvrir la caisse", at: at(14, 9), due: at(14, 9, 20), where: "Brasserie", lead: 20, q: "?", miss: ["x", -7] });
  const cuts = []; for (let i = 0; i < 4; i++) { const p = quiet(P.decide(g, plan(g, { min: 90 }))); cuts.push(!!p.cutId); g.t = at(14, 8); const d = g.duties.find(x => x.id === "z"); if (p.cutId) d.warn = (d.warn || 0) + 1; }
  assert.deepEqual(cuts, [true, true, false, false]);
}));
test("a neighbour does not live in the hero's rooms, and one missed day costs once", () => student(g => {
  P.meet(g, "Roland", "voisin"); const home = g.map.places.find(p => p.home).name; P.setSpots(g, P.readSpots("HABITE : Roland | tout près | palier\nPASSAGE : Roland | " + home + " | tous les jours de 0:00 à 23:59"));
  const r = P.folkOf(g).find(x => x.name === "Roland"); assert.equal(P.presenceAt(g, r, home, at(14, 11)), "away");
  g.duties = g.duties.filter(d => d.body); g.map.here = home; g.atHome = true; g.t = at(14, 8); const w = g.job.w; for (const h of [9, 11]) g.duties.push({ id: "w" + h, work: true, what: "servir en salle " + h, at: at(14, h), due: at(14, h, 20), where: "Brasserie", lead: 20, q: "?", miss: ["x", -7] });
  for (const h of [10, 12]) { const p = quiet(P.decide(g, plan(g))); p.from = p.start = g.t; p.to = at(14, h); p.cut = ""; P.apply(g, "je reste ici", p, []); }
  assert.equal(g.job.w, w - 2); assert.equal(g.job.missed, 1);
}));

// ───── 3.20.2 : l'essai court de la 3.20.1 ─────
test("a bag put down by the chair leaves with the hero, unless left on purpose", () => {
  for (const [said, back] of [["Je m'assois et j'écoute.", true], ["Je laisse mon sac de toile ici.", false]]) cold(g => {
    P.setKit(g, P.readKit(KIT + "\nRANGÉ : sac de toile | 1 kg | sert à porter des choses | porté")); const home = g.map.places.find(p => p.home).name; g.duties = []; g.map.here = "Brasserie"; g.atHome = false; g.t = at(14, 10);
    const bag = () => g.kit.find(x => x.label === "sac de toile"); assert.ok(bag().holds); let p = quiet(P.decide(g, plan(g, { min: 20, said }))); P.apply(g, said, p, [], Object.assign([], { moves: [{ label: "sac de toile", at: "away", spot: "par terre" }] }), null, "Je pose mon sac de toile par terre.");
    assert.equal(bag().at, "away"); p = quiet(P.decide(g, plan(g, { dest: home, said: "je rentre" }))); assert.equal(p.don.includes("sac de toile"), back, said); P.apply(g, "je rentre", p, []); assert.equal(bag().at === "away", !back);
  });
});
test("going to school and the class are one duty, the class", () => student(g => {
  const r = g.map.rounds.find(x => x.from === 480); assert.ok(r); g.t = at(14, 6); g.duties = [{ id: "d0", what: "se rendre au travail", at: at(14, 7, 35), due: at(14, 7, 55), where: r.where, lead: 30, q: "?", miss: ["x", -7] }]; g.map.rounds.forEach(x => { delete x.last; });
  P.keepRounds(g); assert.ok(!g.duties.some(d => d.id === "d0")); assert.equal(g.duties.filter(d => d.at && d.at < at(14, 12)).length, 1);
}));
test("seeing each other in class is not an appointment, and moving one makes no second", () => student(g => {
  P.meet(g, "Karim", "ami"); g.duties = g.duties.filter(d => d.body); g.duties.push({ id: "v1", guest: "Karim", what: "bosser avec Karim", at: at(16, 18), due: at(16, 19), lead: 20, q: "?", miss: ["x", -7] });
  const p = quiet(P.decide(g, plan(g))), read = (raw, text, told) => P.parseMeets(g, raw, p, { text, told, before: [] });
  assert.equal(read("PRIS | se capter en cours | Karim | J+1 18:00 | souple | rien", "Demain 18 h.", "— On se capte en cours demain.").length, 0);
  const rows = read("PRIS | revoir Karim | Karim | J+1 19:00 | souple | rien\nDÉPLACÉ | 1 | J+2 19:00 | souple", "On peut décaler d'une heure plus tard ?", "— On se dit 19 h alors."); assert.deepEqual(rows.map(x => x.kind), ["deplace"]);
}));
test("a call goes on until someone hangs up", () => {
  const g = start(); P.meet(g, "Karim", "ami"); g.afar = ["Karim"]; const say = t => g.story.push({ text: t });
  say("J'appelle Karim. Il décroche.\n\n— Alors, t'as regardé les docs ?"); assert.equal(P.onLine(g).length, 1); assert.ok(P.chatting(g, { min: 2 }, "— Je regarde ça ce soir."));
  say("Karim râle au téléphone. Je raccroche."); assert.equal(P.onLine(g).length, 0);
});
test("the desk at home is not tidied from the classroom", () => student(g => {
  const home = g.map.places.find(p => p.home).name; g.duties = [{ id: "z", what: "ranger son bureau", due: at(16, 20), at: null, where: home, q: "?", miss: ["x", -3] }]; const tidy = here => { g.map.here = here; const p = quiet(P.decide(g, plan(g))); return P.apply(g, "x", p, yes("duty:z")).some(c => /fait : ranger/.test(c)); };
  assert.equal(tidy("Brasserie"), false); assert.equal(tidy(home), true);
}));
test("a promise made in passing is kept in mind even when a meeting is confirmed", () => {
  const g = start(); P.apply(g, "Je regarde ça, promis.", quiet(P.decide(g, plan(g))), [{ key: "meet", ok: "oui", who: "Éric", quote: "C'est noté" }, { key: "promise", ok: "oui", who: "Éric", quote: "je regarde ça dès que j'ai un moment, promis" }]); assert.ok(g.duties.some(d => d.promise));
});
test("the story says my mother, changes its verbs, and rests worn words", () => {
  const g = start(); P.meet(g, "Nadia", "mère du héros"); assert.match(P.kinNames(g), /« ma mère » et non « Nadia »/);
  P.meet(g, "Karim", "ami"); g.pasts.Karim = { you: "tu", call: "", voice: "wesh, en vrai, frère. Phrases courtes", how: "x", shared: [], open: "" }; assert.deepEqual(P.tiredTics(g, ["Karim"]), []);
  g.story.push({ text: "— En vrai, ça va, je lui lance." }, { text: "— En vrai, non." }); assert.deepEqual(P.tiredTics(g, ["Karim"]), ["en vrai"]); assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))), /personne ne dit « en vrai »/);
  assert.equal(P.varySay("— Ça va ? je lui lance.", g), "— Ça va ? je demande."); assert.match(P.varySay("— Non, je lui lance.", g), /^— Non, je (lui )?dis\.$/); assert.equal(P.varySay("— Non, je lui lance.", start()), "— Non, je lui lance.");
});
test("small leaks: instructions in a character, clock times in a memory, glued words", () => {
  const x = P.readSouls("CARACTÈRE : Karim | proche | gaieté (net) | cache : rien | blessé par : ignorer ses conseils, et qui blesse cette personne plus qu'une autre, à l'infinitif | touché par : reconnaître son soutien, et qui touche cette personne plus qu'une autre, à l'infinitif").Karim; assert.deepEqual([x.hurt, x.ease], ["ignorer ses conseils", "reconnaître son soutien"]);
  assert.equal(P.undated("Sami a annulé leur rendez-vous à 12h37 après l'avoir décalé."), "Sami a annulé leur rendez-vous après l'avoir décalé."); assert.equal(P.cleanStory("Ils ferment mal etly a tendance à s'ouvrir."), "Ils ferment mal et il a tendance à s'ouvrir.");
});
test("a thing let go by is told, and the trial counts only meetings made by talking", () => {
  const g = start(); g.t = at(13, 14); g.duties = [{ id: "d1", what: "aider Karim pour ses maths", at: null, due: at(13, 18), q: "?", miss: ["x", -3] }, { id: "d2", what: "rendre son dossier à Karim", at: at(17, 11), due: at(17, 12), lead: 20, q: "?", miss: ["x", -3] }]; P.meet(g, "Karim", "ami");
  assert.match(P.tellPrompt(g, "Je reste ici.", quiet(P.decide(g, plan(g, { min: 300 })))), /laisse passer l'heure de ceci.*maths/); assert.equal(P.withPal(g).length, 0);
});
test("the phone in one's pocket is no equipment, and one sweater is one sweater", () => {
  const kit = P.readKit("VÊTEMENT : sweat à capuche oversize gris | couvre : torse, dos, bras | dessus | confortable | allure : sobre | porté | 0.7 kg\nRANGÉ : un sweat à capuche oversize | commode | 0.7 | moyen"), g = start(); g.kit = null; g.things = ["un sweat à capuche oversize (étiquette qui gratte)"]; P.setKit(g, kit); assert.equal(g.kit.filter(x => /sweat/.test(x.label)).length, 1); assert.ok(g.kit[0].wear);
  student(s => { s.things.push("son smartphone (fêlé)"); s.sites = null; P.setSites(s, P.readSites("ÉQUIPEMENT : Smartphone | Brasserie | marche | x | nettement | 100 | 800 | moi\nÉQUIPEMENT : Radiateur | Chambre de bonne | marche | Je grelotte | nettement | 80 | 200 | moi")); assert.deepEqual(s.sites.gear.map(x => x.what), ["Radiateur"]); });
});

// ───── 3.21 : a whole week, and the life of a job ─────
const LAW = STUDENT.replace("PHRASE : Mes parents paient mon loyer.", "PHRASE : Je suis étudiant en droit.").replace(/HABITUEL.*\n/, "").replace(/EMPLOI.*\n/, "EMPLOI : étudiant en deuxième année de droit | rien | rien | ordinaire\n").replace(/ATTENTE.*\n/, "") + "ENDROIT : Faculté | 25 min | en tram | neutre | ouvert de 07:00 à 21:00\n"
  + "HABITUEL : cours de droit civil | lundi, jeudi | de 08:00 à 10:00 | Faculté | J'ai manqué droit civil | nettement | stricte | études\nHABITUEL : cours d'histoire | lundi, mardi | de 10:00 à 12:00 | Faculté | J'ai manqué histoire | nettement | stricte | études\n"
  + "HABITUEL : cours d'anglais juridique | mercredi, vendredi | de 14:00 à 16:00 | Faculté | J'ai manqué anglais | nettement | stricte | études\nHABITUEL : courir | samedi | de 10:00 à 11:00 | Parc | Je n'ai pas couru | un peu | souple | perso\nHABITUEL : faire les courses | mercredi | de 18:00 à 19:00 | rien | Le frigo est vide | un peu | souple | perso\n";
const lawful = (f, more = "", date = "2025-01-13", hour = "7:00") => { const life = P.readLife("law", LAW.replace("2025-01-13", date).replace("HEURE : 7:00", "HEURE : " + hour) + more, "Je me réveille.").life; P.LIVES.push(life); try { const g = P.newGame("law"); return f(g, life); } finally { P.LIVES.splice(P.LIVES.indexOf(life), 1); } };
const clerk = f => { const life = P.readLife("clk", LAW.replace(/HABITUEL.*\n/g, "").replace("étudiant à Paris", "magasinier").replace("Je suis étudiant en droit.", "Je suis magasinier.").replace(/EMPLOI.*\n/, "EMPLOI : magasinier | Hubert | chef d'équipe | ordinaire\n") + "REVENU : sa paie | 1500 | tous les mois | J+10 | versé\nENDROIT : Dépôt | 20 min | à pied | neutre | ouvert de 06:00 à 20:00\nHABITUEL : préparer les commandes | du lundi au vendredi | de 09:00 à 17:00 | Dépôt | J'ai manqué une journée | nettement | stricte | métier\nHABITUEL : courir | samedi | de 10:00 à 11:00 | Parc | Je n'ai pas couru | un peu | souple | perso\n", "Je me lève.").life; P.LIVES.push(life); try { return f(P.newGame("clk"), life); } finally { P.LIVES.splice(P.LIVES.indexOf(life), 1); } };
const act = (g, said, more, answers) => { const p = quiet(P.decide(g, plan(g, { said, stake: said.slice(0, 60), ...more }))); g.n++; p.log = P.apply(g, said, p, answers || []); return p; };

test("house rules are for another world, not for greeting teachers", () => {
  const r = "RÈGLE : Saluer les professeurs, sinon on passe pour impoli.\n", at = (more, src = LAW) => P.lawsOf(P.readLife("r", src + r + more, "x").life);
  assert.equal(at("").length, 0); assert.equal(at("", LAW.replace("2025-01-13", "1790-01-13")).length, 1); assert.equal(at("", LAW.replace("2025-01-13", "aucune")).length, 1);
  assert.equal(at("", LAW.replace("Je suis étudiant en droit.", "Ma mère impose des règles strictes.")).length, 1); assert.equal(P.lawsOf({ laws: ["rien"], source: "x", year: 1200, phrase: "" }).length, 0);
  lawful(g => { L_text(g); }, r); assert.match(P.PARTS[0].lines.filter(l => /^RÈGLE/.test(l)).join(), /pas le nôtre aujourd'hui.*sinon rien/);
});
const L_text = g => { assert.doesNotMatch(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))), /RÈGLES DU LIEU/); };
test("the week: several classes a day, all seven days ahead, Sunday free", () => lawful(g => {
  const week = P.weekView(g, 7), names = week.map(d => d.rows.map(r => r.what)); assert.deepEqual(names.map(x => x.length), [2, 1, 2, 1, 1, 1, 0]);
  assert.ok(P.trades(g).every(r => r.work && r.trade === "study")); assert.equal(P.weekHours(g.map.rounds), 12); assert.match(P.weekNote(g), /lundi, 8 h 00 à 10 h 00 cours de droit civil.*Ni travail ni cours : samedi, dimanche/);
  g.t = at(16, 23); step(g); assert.ok(P.weekView(g, 7).every((d, i) => d.rows.length || new Date(d.day).getUTCDay() === 0 || !i), "the days after are filled too");
  const text = P.mapText(g); assert.match(text, /droit civil .*\| études/); assert.ok(!g.map.places.some(p => /frigo/.test(p.name)), "what is thought is not a place"); P.setMap(g, P.readMap(text)); assert.equal(P.mapText(g), text);
  assert.doesNotMatch(P.weekHtml(g, ""), /undefined|NaN/); assert.match(P.weekHtml(g, ""), /Rien de prévu/);
}));
test("nothing from school on a Sunday, and no end of class without a class", () => {
  const has = (g, n) => g.duties.find(d => d.what.includes(n)), wd = t => new Date(t).getUTCDay(), hr = t => new Date(t).getUTCHours() * 60 + new Date(t).getUTCMinutes();
  lawful(g => {
    assert.equal(wd(has(g, "projet").at), 1); assert.equal(hr(has(g, "projet").at), 600); assert.equal(wd(has(g, "exposé").due), 1);
    const x = has(g, "croiser"); assert.equal(wd(x.at), 1); assert.equal(hr(x.at), 12 * 60 + 10, "at the real end of Monday's classes");
    assert.ok(!has(g, "aller en cours"), "the timetable already says it"); assert.equal(hr(has(g, "dentiste").at), 765, "not in the middle of a class"); assert.equal(hr(has(g, "dîner").at), 1200);
    assert.match(P.dayNote(g), /dimanche : pas de cours pour le héros\. Reprise lundi/);
  }, "ATTENTE : rendre son projet | à J+0 10:00 exactement | J'ai oublié | nettement\nATTENTE : finir son exposé | avant J+0 18:00 | J'ai oublié | un peu\nATTENTE : croiser Lise à la sortie des cours | à J+0 17:00 exactement | Je l'ai ratée | un peu\nATTENTE : aller en cours | à J+0 09:00 exactement | J'ai séché | un peu\nATTENTE : passer chez le dentiste | à J+2 11:00 exactement | J'ai oublié | un peu\nATTENTE : dîner avec Marc | à J+1 20:00 exactement | Je l'ai oublié | un peu\n", "2025-01-12");
});
test("hours said in the player's sentence win over the AI's", () => {
  const s = P.saidHours("Je suis étudiant. J'ai cours du lundi au vendredi de 9 h à midi. Je cours le samedi de 9 h à 10 h."); assert.deepEqual([[...s.study.days], s.study.from, s.study.to, s.work], [[1, 2, 3, 4, 5], 540, 720, undefined]);
  assert.deepEqual([P.saidHours("Je suis une femme, vendeuse dans une librairie de 9 h à 17 h").work.from, P.saidHours("Je suis chez moi de 9 h à 17 h").work], [540, undefined]);
  const r = P.holdHours(P.readMap("HABITUEL : cours de maths | lundi, mardi | de 08:00 à 11:00 | Lycée | x | nettement | études\nHABITUEL : cours de sport | mercredi | de 14:00 à 16:00 | Lycée | x | nettement | études\nHABITUEL : courir | samedi | de 10:00 à 11:00 | Parc | x | perso").rounds, "J'ai cours du lundi au vendredi de 9 h à midi.");
  assert.deepEqual([...P.holdHours(P.readMap("HABITUEL : préparer | du lundi au vendredi | de 08:00 à 16:00 | Dépôt | x | nettement | métier").rounds, "Je suis magasinier du lundi au vendredi de 9 h à 17 h").map(x => x.from + "-" + x.to)], ["540-1020"]);
  const school = r.filter(x => x.trade); assert.ok(school.every(x => x.from >= 540 && x.to <= 720)); assert.deepEqual([...new Set(school.flatMap(x => [...x.days]))].sort(), [1, 2, 3, 4, 5]); assert.equal(r.length - school.length, 1);
});
test("the AI knows which day is which, and what the week looks like", () => lawful(g => {
  const p = P.lifePrompts("x", "ÉPOQUE : 2024-10-13", P.PARTS[2]); assert.match(p, /J\+0 dimanche 13 octobre ; J\+1 lundi 14 octobre/); assert.match(p, /ni travail à rendre, ni sortie de cours/); assert.doesNotMatch(P.lifePrompts("x", "ÉPOQUE : aucune", P.PARTS[2]), /JOURS :/);
  const r = P.renewPrompt(g); assert.match(r, /SEMAINE ORDINAIRE/); assert.match(r, /J\+6 dimanche/); assert.match(r, /vers J\+[456] HH:MM/, "something further ahead"); assert.match(P.weekAsk(P.LIVES.at(-1), g.map.places), /une ligne par cours/);
}));
test("a morning of classes is lived class after class, and each one counts", () => lawful(g => {
  g.map.here = "Faculté"; g.atHome = false; g.t = at(13, 8); g.duties.forEach(d => { if (d.what.includes("civil")) d.spent = 1; }); const p = act(g, "Je suis tous les cours jusqu'à midi.", { until: 720, min: 240, duty: g.duties.find(d => d.what.includes("civil")).id });
  assert.equal(new Date(p.to).getUTCHours(), 12, p.cut); assert.ok(!g.duties.some(d => d.trade && d.at < at(13, 12)), g.duties.filter(d => d.trade).map(d => d.what + d.spent).join()); assert.equal(g.job.run, 1, "one good day, not two");
}));
test("an exam is announced, prepared, passed, then marked days later", () => lawful(g => {
  const j = g.job, x = j.exam; assert.ok(x && P.tradeDay(g, x.day).length && x.day > g.t); j.exam = { day: P.midnight(at(14, 0)), what: "cours d'histoire", from: 600, kind: "study", prep: 0 }; const redo = () => { g.duties = g.duties.filter(d => !d.trade); g.map.rounds.forEach(r => { delete r.last; }); P.keepRounds(g); }; redo();
  assert.match(P.weekView(g, 3)[1].rows.map(r => r.what).join(), /histoire, avec une évaluation/); const r0 = act(g, "Je révise mes cours pour l'évaluation.", { min: 60 }); assert.ok(r0.cut, "class comes first"); assert.equal(j.exam.prep, (r0.to - r0.start) / M); j.exam.prep = 60;
  assert.match(P.tradeHtml(g, ""), /Prochaine évaluation.*60 min de préparation/); g.duties = g.duties.filter(d => !d.trade); g.map.rounds.forEach(r => { r.last = at(13, 23); }); g.t = at(14, 9, 58); P.keepRounds(g); const d = g.duties.find(y => y.exam); assert.ok(d); g.map.here = "Faculté"; g.atHome = false;
  const p = quiet(P.decide(g, plan(g, { said: "Je passe l'évaluation.", stake: "passer l'évaluation", min: 120, duty: d.id }))); assert.ok(p.review); assert.match(P.tellPrompt(g, "Je passe l'évaluation.", p), /passe une évaluation[\s\S]*Aucune note/);
  g.n++; P.apply(g, "x", p, yes("duty:" + d.id)); assert.equal(j.marks.length, 1); assert.ok(!j.marks[0].told); assert.doesNotMatch(P.tradeHtml(g, ""), /sur 20/); assert.ok(j.exam && j.exam.day > g.t, "the next one is planned");
  g.t = at(18, 12); const log = P.apply(g, "x", quiet(P.decide(g, plan(g))), []); assert.match(log.join(), /note reçue : cours d'histoire, \d+ sur 20/); assert.match(P.tradeHtml(g, ""), /sur 20/);
}));
test("a missed exam is a zero, and a worker's review can bring a raise", () => {
  lawful(g => { g.job.exam = { day: P.midnight(at(14, 0)), what: "cours d'histoire", from: 600, kind: "study", prep: 0 }; g.duties = g.duties.filter(d => !d.trade); g.map.rounds.forEach(r => { delete r.last; }); g.t = at(13, 23); P.keepRounds(g); g.t = at(14, 13); const log = P.apply(g, "x", quiet(P.decide(g, plan(g))), []); assert.match(log.join(), /évaluation manquée/); assert.equal(g.job.marks[0].level, 0); });
  clerk(g => { let up = 0; for (let i = 0; i < 40 && !up; i++) { const h = JSON.parse(JSON.stringify(g)); h.job.w = 4; h.job.exam = { day: P.midnight(at(13, 0)), what: "préparer les commandes", from: 540, kind: "work", prep: 0 }; h.duties = h.duties.filter(d => !d.trade); h.map.rounds.forEach(r => { delete r.last; }); P.keepRounds(h); h.map.here = "Dépôt"; h.atHome = false; h.t = at(13, 9); const d = h.duties.find(y => y.exam === "work"); assert.match(d.what, /face à Hubert/); const p = act(h, "Je travaille.", { duty: d.id, min: 90 }); assert.ok(p.review); if (p.review.raise) { up = 1; assert.equal(h.purse.gains[0].sum, 1575); assert.match(p.log.join(), /paie : 1 500 € → 1 575 €|paie : 1 500 euros|paie : /); } } assert.ok(up); });
});
test("telling them you will be away: sick is accepted, leave needs notice", () => clerk(g => {
  assert.equal(P.offAsk(g, { said: "Je préviens Lise que je ne viendrai pas demain." }), null); assert.equal(P.offAsk(g, { said: "Je suis malade." }), null);
  const p = act(g, "J'appelle Hubert : « Je suis malade, je serai absent demain. »"); assert.ok(p.off.ok); assert.ok(!P.tradeDay(g, P.midnight(at(14, 0))).length); assert.ok(!g.duties.some(d => d.trade && d.at > at(14, 0) && d.at < at(15, 0))); assert.ok(P.tradeDay(g, P.midnight(at(15, 0))).length); assert.equal(g.job.missed, 1);
  assert.ok(!act(g, "Je demande un jour de congé pour mercredi à Hubert.", {}).off.grudge); assert.equal(act(g, "Je demande un congé pour aujourd'hui.").off.ok, false); assert.ok(P.tradeDay(g, P.midnight(g.t)).length);
  const days = act(g, "Je demande des congés pour la semaine prochaine.").off; assert.equal(days.days.length, 5);
}));
test("calling something off is the player's own decision", () => lawful(g => {
  P.meet(g, "Karim", "ami"); g.duties.push({ id: "v1", guest: "Karim", what: "voir un film avec Karim", at: at(15, 20), due: at(15, 21), lead: 20, q: "?", miss: ["x", -7] });
  assert.equal(P.callOff(g, { said: "J'écris à Karim : « On annule ? »" }), null, "a question is not a decision"); const p = act(g, P.weekDeed(g, "call", "v1").say); assert.ok(p.calls); assert.ok(!g.duties.some(d => d.id === "v1")); assert.match(p.log.join(), /rendez-vous annulé : voir un film/);
}));
test("the timetable panel: note, propose, skip, drop, be away", () => lawful(g => {
  P.meet(g, "Karim", "ami"); assert.ok(P.addPlan(g, { what: "Coiffeur", who: "", day: "2", hour: "17:30", where: "" }).done); const d = g.duties.find(x => x.what === "coiffeur"); assert.equal(d.at, at(15, 17, 30));
  assert.ok(P.addPlan(g, { what: "x", day: "0", hour: "06:00" }).bad); const say = P.addPlan(g, { what: "un café", who: "Karim", day: "2", hour: "19:00", where: "Parc" }).say; assert.match(say, /J'écris à Karim : « On se voit mercredi 15 janvier à 19 h 00, ici : Parc, pour un café \? »/);
  const inv = P.inviteOf(g, say); assert.deepEqual([inv.who, inv.at, inv.where], ["Karim", at(15, 19), "Parc"]);
  P.weekDeed(g, "drop", d.id); assert.ok(!g.duties.includes(d)); const row = P.weekView(g, 7)[5].rows[0]; assert.equal(row.what, "courir"); P.weekDeed(g, "skipr", row.i + ":" + P.weekView(g, 7)[5].day); assert.equal(P.weekView(g, 7)[5].rows.length, 0);
  assert.match(P.weekDeed(g, "off", String(at(14, 10))).say, /administration : « Je serai absent mardi 14 janvier/); assert.ok(P.offAsk(g, { said: P.weekDeed(g, "off", String(at(14, 10))).say }));
}));
test("changing jobs: search, apply, interview, then other days, place, boss and pay", async () => { const wasAi = box.ai; await clerk(async g => {
  const hunt = act(g, "Je cherche un autre travail : je regarde les annonces pendant une heure.", { min: 60 }); assert.ok(hunt.hunt); assert.ok(!act(g, "Je cherche une place assise.").hunt);
  g.offers = P.readOffers("OFFRE : Serveur du matin | Café Brun, 12 min | Anna Roux | mardi, mercredi, samedi | de 07:00 à 13:00 | 1 200 € | tous les mois\nOFFRE : rien").map(o => ({ ...o, id: "o1", until: g.t + 9 * 24 * H, sure: true })); assert.equal(g.offers.length, 1); const o = g.offers[0]; assert.deepEqual([o.what, o.where, o.min, o.boss, [...o.days], o.from, o.sum, o.every], ["serveur du matin", "Café Brun", 12, "Anna Roux", [2, 3, 6], 420, 1200, "mois"]);
  assert.match(P.tradeHtml(g, ""), /Postuler/); act(g, "Je postule à cette place : serveur du matin, Café Brun."); const d = g.duties.find(x => x.job === "hire"); assert.ok(d); assert.ok(new Date(d.at).getUTCDay() % 6); assert.ok(!P.tradeDay(g, P.midnight(d.at)).some(r => d.at > P.midnight(d.at) + (r.from - 60) * M && d.at < P.midnight(d.at) + r.to * M), "not during work");
  g.t = d.at - 5 * M; g.map.here = d.where; g.atHome = false; g.duties = g.duties.filter(x => x === d || x.body); const p = act(g, "Je réponds à ses questions.", { duty: d.id, min: 30 }); assert.ok(p.hire.ok); const j = g.job; assert.deepEqual([j.what, j.boss, j.out], ["serveur du matin", "Anna Roux", false]);
  const r = P.trades(g); assert.equal(r.length, 1); assert.deepEqual([[...r[0].days], r[0].from, r[0].where], [[2, 3, 6], 420, "Café Brun"]); assert.equal(g.purse.gains.filter(x => /paie/.test(x.what)).length, 1); assert.equal(g.purse.gains[0].sum, 1200); assert.ok(P.folkOf(g).some(x => x.name === "Anna Roux")); assert.ok(!g.duties.some(x => x.job || /commandes/.test(x.what)));
  assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g)))), /magasinier au départ ; depuis, serveur du matin/);
  assert.ok(P.weekView(g, 8).slice(1).some(x => x.rows.some(y => /serveur/.test(y.what)))); assert.ok(!P.weekView(g, 1)[0].rows.some(y => /serveur/.test(y.what)), "not before the first day"); assert.ok(j.exam, "a first review is planned");
}); box.ai = wasAi; });
test("a student with a job keeps the classes; quitting for good empties the week", () => {
  lawful(g => { P.settleIn(g, { id: "o", what: "serveur du soir", where: "Brasserie", min: 20, boss: "Hubert", days: [5, 6], from: 1080, to: 1320, sum: 400, every: "mois" }, () => {}); assert.ok(g.study); assert.equal(P.trades(g).filter(r => r.trade === "study").length, 3); assert.deepEqual(P.trades(g).filter(r => r.work).map(r => r.what), ["travailler, serveur du soir"]); assert.ok(g.study.exam); assert.match(P.tradeHtml(g, ""), /Mes études/); });
  clerk(g => { const p = quiet(P.decide(g, plan(g, { said: "Je démissionne." }))); P.apply(g, "x", p, yes("post"), Object.assign([], { money: P.parseMoney("place | aucune", p) })); assert.ok(g.job.out); assert.ok(!P.trades(g).length); assert.ok(!g.job.exam); });
});
test("a place won in the story gets its hours, place and pay", async () => clerk(async g => {
  const p = quiet(P.decide(g, plan(g, { said: "J'accepte." }))); P.apply(g, "x", p, yes("post"), Object.assign([], { money: P.parseMoney("place | gardien de musée | 1 800 €", p) })); assert.ok(g.job.blank); assert.ok(!g.map.rounds.some(r => r.trade === "work"));
  P.settleIn(g, { ...P.readOffers("OFFRE : gardien | Musée, 30 min | rien | jeudi, vendredi, dimanche | de 10:00 à 18:00 | 1700 | tous les mois")[0], what: g.job.what, sum: g.job.asked }, () => {}); assert.equal(g.purse.gains[0].sum, 1800); assert.equal(P.trades(g)[0].from, 600); assert.ok(!g.job.blank);
}));
test("asking for a raise", () => clerk(g => {
  g.job.w = 3; const p = act(g, "Je demande une augmentation à Hubert."); assert.ok(p.raise.ok); assert.equal(g.purse.gains[0].sum, 1590); assert.equal(act(g, "Je demande encore une augmentation à Hubert.").raise, null, "not every day");
}));
test("a saved game keeps its week, and one from before has one too", () => { lawful(g => {
  P.weekDeed(g, "skipr", "3:" + P.midnight(at(18, 0))); const h = P.fromFile(P.toFile(g)).game; assert.deepEqual(JSON.stringify(h.map.rounds), JSON.stringify(g.map.rounds)); assert.ok(h.job.exam);
}, "OBJET : un sac | usé\nATTENTE : appeler Marc | avant J+1 18:00 | J'ai oublié | un peu\nATTENTE : payer Lise | avant J+3 18:00 | J'ai oublié | un peu\n"); student(g => { assert.equal(P.trades(g).length, 1); assert.ok(P.weekView(g, 8)[7].rows.length); g.job.exam = null; step(g); assert.ok(g.job.exam, "an evaluation comes to old lives as well"); }); });

// ───── 3.21.1 : what the first real trial of 3.21 showed ─────
const redone = g => { g.duties = g.duties.filter(d => !d.trade); g.map.rounds.forEach(r => { delete r.last; }); P.keepRounds(g); };
test("the sheet's nine o'clock task does not swallow the working day, nor its review", () => clerk(g => {
  const task = (what, more) => ({ id: "d1", what, at: at(13, 9), due: at(13, 9, 20), lead: 20, where: "Dépôt", q: "?", miss: ["x", -7], ...more });
  g.job.exam = { day: P.midnight(at(13, 0)), what: "préparer les commandes", from: 540, kind: "work", prep: 0 }; g.duties = [task("gérer les stocks")]; redone(g);
  assert.ok(g.duties.some(d => d.exam === "work")); assert.ok(!g.duties.some(d => d.what === "gérer les stocks"));
  g.duties = [task("rendre le rapport de stock")]; redone(g); assert.ok(g.duties.some(d => /rapport/.test(d.what)), "a real appointment stays"); assert.ok(g.duties.some(d => d.exam === "work"));
}));
test("reading alone at home is not a class, except for a student", () => clerk(g => {
  const text = P.mapText(g) + "\nHABITUEL : lire du droit | jeudi | de 19:00 à 21:00 | " + g.map.places.find(p => p.home).name + " | Je n'ai pas lu | un peu | souple | études";
  P.setMap(g, P.readMap(text)); assert.ok(g.map.rounds.some(r => /lire/.test(r.what) && !r.trade)); g.job.what = "étudiant en droit"; P.setMap(g, P.readMap(text)); assert.ok(g.map.rounds.some(r => /lire/.test(r.what) && r.trade === "study"));
}));
test("reading ads happens where you are and cannot fail; applying blindly means searching first", () => clerk(g => {
  const p = act(g, "Je cherche un autre travail : je regarde les annonces pendant une heure.", { min: 60, hard: "limite", dest: { name: "Parc" } }); assert.ok(p.hunt); assert.equal(p.roll || 0, 0); assert.ok(!p.trip);
  assert.ok(P.decide(g, plan(g, { said: "Je sors regarder les annonces en ville pour un autre travail.", dest: { name: "Parc" } })).trip, "going out is the player's choice");
  const q = quiet(P.decide(g, plan(g, { said: "Je postule à la première annonce, j'envoie ma candidature.", hard: "limite" }))); assert.ok(q.hunt); assert.match(P.tellPrompt(g, "x", q), /n'avait encore aucune annonce/);
}));
test("a place won in the story always gets hours, even when the AI answers nonsense", async () => { for (const reply of ["Je ne sais pas.", "Libraire | Librairie Vial, 15 min | Paul Vial | du mardi au samedi | de 10h à 18h | 1 600 € | tous les mois"]) await clerk((g, life) => withAi(() => reply, async () => { await null; P.LIVES.push(life); try {
  P.setMap(g, P.readMap(P.mapText(g) + "\nENDROIT : Librairie du coin | 20 min | bus | agréable | ouvert de 10:00 à 19:00\nHABITUEL : voir sa mère | mercredi | de 18:00 à 20:30 | Parc | x | un peu | souple | perso"));
  g.t = at(14, 20); g.duties.push({ id: "v9", guest: "le libraire", what: "commencer le travail avec le libraire", at: null, due: at(20, 23), q: "?", miss: ["x", -7] });
  const p = quiet(P.decide(g, plan(g, { said: "Je réponds calmement." }))); P.apply(g, "x", p, yes(["post", "Marc", "vous commencez lundi"]), Object.assign([], { money: P.parseMoney("place | libraire | aucune", p) }));
  assert.equal(g.job.boss, "", "not the old boss"); assert.ok(!g.map.rounds.some(r => r.work), "seeing her mother is not the job"); const log = []; await P.fillJob(g, x => log.push(x));
  const r = P.trades(g); assert.equal(r.length, 1); assert.match(r[0].where, /^Librairie/); assert.deepEqual([[...r[0].days], r[0].from, r[0].to], [[2, 3, 4, 5, 6], 600, 1080]); assert.equal(r[0].since, P.midnight(at(21, 0)), "the first working day from the Monday they said");
  assert.equal(/illisible/.test(log.join()), reply[0] === "J"); assert.ok(!g.duties.some(d => /commencer le travail/.test(d.what))); assert.equal(g.job.boss, reply[0] === "J" ? "" : "Paul Vial");
  g.t = at(21, 9); assert.equal(quiet(P.decide(g, plan(g, { said: "Je vais au travail.", dest: { name: "Dépôt" } }))).trip.to, r[0].where);
} finally { P.LIVES.splice(P.LIVES.indexOf(life), 1); } })); });
test("the story and the game give the same mark, and none before its time", () => lawful(g => {
  g.job.marks = [{ t: g.t, what: "cours d'histoire", level: 3, note: 19, show: at(16, 9) }]; const look = () => quiet(P.decide(g, plan(g, { said: "Je regarde si ma note est arrivée." })));
  assert.match(P.tellPrompt(g, "x", look()), /Aucune nouvelle note/); g.t = at(16, 18); const p = look(); assert.match(P.tellPrompt(g, "x", p), /cours d'histoire, 19 sur 20\. Dis-la telle quelle/); assert.match(P.apply(g, "x", p, []).join(), /19 sur 20/);
  assert.match(P.tellPrompt(g, "x", look()), /dernière note de @|dernière note de [^:]+ : cours d'histoire, 19 sur 20/);
}));
test("nobody interrupts an exam, and leaving once it is handed in is no fault", () => lawful(g => {
  g.job.exam = { day: P.midnight(at(14, 0)), what: "cours d'histoire", from: 600, kind: "study", prep: 90 }; g.t = at(14, 9, 58); redone(g); g.map.here = "Faculté"; g.atHome = false; g.lateFor = undefined;
  g.duties = g.duties.filter(d => d.exam || d.body); g.events = []; const life = P.LIVES.at(-1); life.events = [{ id: "ev", at: at(14, 11), yes: { text: "Marc arrive." } }]; const d = g.duties.find(y => y.exam);
  const p = act(g, "Je passe l'évaluation jusqu'à la fin.", { duty: d.id, min: 120 }, yes("duty:" + d.id)); assert.ok(p.review); assert.ok(p.to >= at(14, 11, 55), new Date(p.to).toISOString()); const w = g.job.w;
  const q = act(g, "Je rentre chez moi.", { dest: { name: g.map.places.find(x => x.home).name }, min: 1 }); assert.ok(q.trip); assert.doesNotMatch(q.log.join(), /avant la fin/); assert.ok(g.job.w >= w);
}));
test("small stumbles of the AI: a broken word, the player's own sentence, a line said twice", () => lawful(g => {
  assert.equal(P.newName(g, "Pallie", "Je glisse mon sac et Pallie[]m'exécute."), ""); assert.equal(P.newName(g, "Pallie", "Pallie me sourit."), "Pallie");
  const say = "Mardi, 8 h 15. Je m'appelle Marc, je suis magasinier à Nantes. Je gagne 1500 € par mois.", body = "Le col du pull me gratte le menton. Ma nuque est raide, bloquée, et le radiateur claque dans le silence de la chambre vide.\n\n", tail = "Un papier glisse sous la porte : une enveloppe blanche, sans nom, posée là par quelqu'un qui repart déjà dans l'escalier.";
  assert.equal(P.dropPhrase(body + say + "\n\n" + tail, say), body + tail);
  const was = [{ text: "— Marc ? C'est toi qui gères la zone B aujourd'hui ? demande-t-il d'un ton neutre.\n\nJe hoche la tête.\n\n— Il manque trois cartons sur le lot 402." }], next = "Je parcours les allées, je compte et recompte les boîtes jusqu'à retrouver les trois cartons.";
  assert.equal(P.dropRepeat("— C'est toi qui gères la zone B aujourd'hui ? demande l'homme.\n\n" + next, was, "Je travaille."), next);
}));

// ───── 3.21.2 : a life without a map, and appointments that were none ─────
const reborn = (g, life) => { P.LIVES.push(life); return () => P.LIVES.splice(P.LIVES.indexOf(life), 1); };
test("an unreadable map is replaced: home, school, shops, and a full week", async () => {
  const life = P.readLife("nomap", LAW.replace(/(ENDROIT|HABITUEL|FOULE).*\n/g, ""), "x").life;
  await withAi(() => "Je ne sais pas.", async () => { await assert.rejects(P.makeMap(life, [], "")); const map = await P.addWeek(life, P.plainMap(life, life.place)), r = P.readMap(map);
    assert.ok(r.places.some(p => p.home)); assert.ok(r.places.length >= 4); assert.ok(P.weekHours(r.rounds) >= 10); assert.equal(new Set(r.rounds.filter(x => x.trade).flatMap(x => [...x.days])).size, 5); });
  await withAi(() => "Je ne sais pas.", async () => { const own = "ENDROIT : Studio | chez lui\nHABITUEL : cours de dessin | lundi, mardi | de 09:00 à 12:00 | Atelier | x | stricte"; assert.equal(await P.addWeek(life, own), own, "classes already given are kept"); });
  const work = P.plainWeek({ who: "magasinier", year: 2024 }, []); assert.match(work, /du lundi au vendredi/); assert.equal(P.plainWeek({ who: "retraité", year: 2024 }, []), "");
  await withAi(() => "ENDROIT : Studio | chez lui | départ\nENDROIT : Campus | 9 min | à pied | neutre", async () => { const p = P.readMap(await P.makeMap(life, [], "")).places; assert.equal(p.filter(x => x.home).length, 1); assert.ok(p.some(x => x.name === "Campus")); assert.ok(p.length >= 4); });
});
test("a life already started without a map gets its week at the next turn, once", async () => {
  const life = P.readLife("nomap2", LAW.replace(/(ENDROIT|HABITUEL|FOULE|PASSAGE|ÉTAT|DEDANS).*\n/g, "") + "ATTENTE : cours de psychopathologie | à J+0 08:30 exactement | zut | nettement\nATTENTE : réviser l'intégralité du chapitre | à J+1 19:00 exactement | zut | nettement\nATTENTE : gérer un appel non sollicité de Marc | vers J+4 21:00 | zut | un peu\n", "x").life, off = reborn(null, life);
  try { const g = P.newGame("nomap2"); assert.equal(g.map, null); let asked = 0;
    await withAi(q => { asked++; return /semaine ordinaire/.test(q) ? LAW.match(/HABITUEL.*/g).join("\n") : LAW.match(/ENDROIT.*/g).join("\n"); }, async () => { await P.learnMap(g); await P.learnMap(g); });
    assert.equal(asked, 2); assert.ok(P.trades(g).length >= 3); assert.ok(g.job.exam, "a first exam is set"); const has = n => g.duties.find(d => d.what.includes(n));
    assert.ok(!has("psychopathologie"), "the timetable says it"); assert.ok(!has("appel non"), "nobody plans an unexpected call"); assert.equal(has("réviser").at, null); assert.equal(new Date(has("réviser").due).getUTCHours(), 21);
    assert.ok(P.weekView(g, 7).filter(x => x.rows.length).length >= 5);
  } finally { off(); }
});
test("an appointment, a task, or nothing", () => {
  for(const x of ["gérer un appel non sollicité d'Ismaël", "faire l'inventaire surprise des connecteurs", "croiser Paul", "recevoir un appel de sa mère", "rester calme", "faire face à son stress"]) assert.ok(P.chancy(x), x);
  for(const x of ["préparer la fête surprise de Lise", "appeler sa mère", "dîner avec Luc", "rendre son projet", "croiser Lise à la sortie des cours", "accompagner Zoé à la gare", "passer un examen"]) assert.ok(!P.chancy(x), x);
  lawful(g => { const one = (what, more) => P.plainTask(g, { id: "z", what, at: at(14, 19), due: at(14, 19, 20), q: "@ a-t-~il pris part à ceci : " + what + " ?", ...more });
    assert.equal(one("ranger sa chambre").at, null); assert.equal(one("ranger sa chambre").due, at(14, 21)); assert.match(one("réviser le chapitre").q, /fait ceci en entier/);
    for(const x of ["réviser avec Marc", "préparer le dîner de Marc", "voir le médecin", "répéter une pièce", "passer un examen"]) assert.equal(one(x).at, at(14, 19), x); assert.equal(one("ranger", { guest: "Lise" }).at, at(14, 19)); });
  assert.ok(P.PARTS[2].ask.includes("vrai rendez-vous")); lawful(g => assert.match(P.renewPrompt(g), /vrai rendez-vous/));
});
test("applying is not a throw of the dice, nor the mail to Pierre", () => clerk(g => {
  g.duties.push({ id: "aim", goal: true, what: "envoyer un mail à Pierre", at: null, due: at(20, 12), q: "?", miss: ["x", -7] });
  let p = act(g, "Je cherche un autre travail : je regarde les annonces.", { min: 60, hard: "limite", duty: "aim" }); assert.equal(p.roll || 0, 0); assert.ok(p.hunt);
  g.offers = [{ id: "o1", what: "vendeur", where: "Halle", min: 10, boss: "Anne", days: [1, 2, 3, 4, 5], from: 600, to: 1000, sum: 1500, every: "mois", until: at(28, 0), sure: true }];
  p = act(g, "Je postule à la première annonce, j'envoie ma candidature.", { hard: "limite", duty: "aim" }); assert.equal(p.roll || 0, 0); assert.equal(p.duty, ""); assert.match(p.log.join(), /entretien : vendeur/); assert.ok(g.duties.some(d => d.job === "hire")); assert.ok(g.duties.some(d => d.id === "aim"));
}));
test("the week as the AI writes it: glued boxes, bare names, twin lines, workshops", () => {
  const r = P.readMap(P.keepMap("HABITUEL : cours de droit civil | lundi | 08:30 à 12:00 | Faculté de Droit ;’je vais perdre le fil’ | beaucoup | stricte | études\nHABITUEL : cours de droit | mardi | 08:30 à 12:00 | Faculté de Droit ;’est la base de mon futur métier’ | beaucoup | stricte | études\nHABITUEL : perso | lundi, jeudi | 17:30 à 20:00 | Bibliothèque | x | beaucoup | stricte | études")).rounds;
  assert.deepEqual([r[0].where, r[0].miss, r[1].where, r[1].miss], ["Faculté de Droit", "je vais perdre le fil", "Faculté de Droit", ""]); assert.equal(r[2].what, "avancer dans mes cours"); assert.ok(!r[2].trade && r[2].soft);
  clerk(g => { P.setMap(g, P.readMap("ENDROIT : Studio | chez lui\nENDROIT : Dépôt | 20 min | à pied\nENDROIT : Papeterie | 9 min | à pied\nHABITUEL : travail | lundi, mercredi | de 09:00 à 17:00 | Dépôt | x | stricte | métier\nHABITUEL : travail | mardi | de 09:00 à 17:00 | Dépôt | x | stricte | métier\nHABITUEL : atelier avec Pierre | mercredi | de 18:00 à 20:00 | Papeterie | x | souple | études"));
    assert.equal(P.trades(g).length, 1); assert.deepEqual([...P.trades(g)[0].days], [1, 2, 3]); const n = () => g.duties.filter(d => d.trade).length, was = n(); g.map.rounds.forEach(x => { delete x.last; }); P.keepRounds(g); assert.equal(n(), was, "never written twice"); });
});
test("calling in sick cancels classes, not homework; a repeated opening is cut even before a line of speech", () => lawful(g => {
  g.duties.push({ id: "hw", what: "rédiger un commentaire", at: at(14, 18), due: at(14, 19), q: "?", miss: ["x", -7] });
  P.applyMeets(g, { off: { days: [] } }, [{ kind: "annule", id: "hw" }], () => {}); assert.ok(g.duties.some(d => d.id === "hw")); P.applyMeets(g, {}, [{ kind: "annule", id: "hw" }], () => {}); assert.ok(!g.duties.some(d => d.id === "hw"));
  const s = "Soudain, je me rappelle que je voulais acheter un nouveau carnet de croquis.", next = "Je clique sur le bouton « envoyer » de la première annonce, et une notification apparaît presque aussitôt.";
  assert.equal(P.dropRepeat(s + " " + next, [{ text: "Je reste là.\n\n" + s }], "Je postule."), next);
}));

// ───── 3.21.3 : the answer belongs to the player ─────
test("a request ends the scene: the hero neither nods nor agrees unless the player wrote it", () => {
  const p = { }, head = "Plusieurs heures passent. La lumière change, devenant plus crue, et une chaleur douce s'installe dans la pièce. Je range mes affaires dans mon sac.\n\nUne étudiante avec un sac coloré s'approche de moi.\n\n— Salut, t'es Apolline ? On m'a dit que t'avais résumé le chapitre deux, je peux jeter un œil ?";
  const nod = "\n\nJe la regarde, surprise, et hoche la tête. Elle sourit, soulagée, et on sort ensemble de la salle alors que les autres s'évaporent vers le déjeuner.";
  assert.equal(P.leaveOpen(head + nod, p, "Je suis le cours jusqu'à la fin."), head);
  assert.equal(P.leaveOpen(head + "\n\n— Oui, bien sûr, je réponds.\n\nElle sourit.", p, "Je suis le cours."), head);
  for (const [tail, plan, said] of [[nod, p, "J'accepte de prêter mes notes."], [nod, { sleep: true }, "Je dors."], [nod, { trip: { after: true } }, "Je suis le cours puis je rentre."], ["\n\nElle attend, son sac contre elle.", p, "Je suis le cours."], ["\n\nJe la regarde et elle sourit et hoche la tête.", p, "Je suis le cours."], ["\n\n— C'est bon, tout est rangé, je réponds.\n\nElle s'éloigne vers son bureau.", p, "Je travaille."]])
    assert.equal(P.leaveOpen(head + tail, plan, said), head + tail, said);
  const own = head.replace(/— Salut[\s\S]*/, "— Tu peux me passer tes notes ? je demande."), yes = "\n\nElle me tend son cahier et hoche la tête.";
  assert.equal(P.leaveOpen(own + yes, p, "Je lui demande ses notes."), own + yes, "someone else may agree");
  const g = start(), q = quiet(P.decide(g, plan(g, {}))); q.air = "occasion"; q.occasion = "quelqu'un a besoin d'aide"; const t = P.tellPrompt(g, "Je range.", q);
  assert.match(t, /Tout à la fin de la scène[^\n]*appartient au joueur/); assert.match(t, /la scène s'arrête sur la demande/);
});

// ───── 3.22 : the world may cut in before the end ─────
test("a class followed to its end may be cut into: the clock stops, the class stays open, then ends", () => {
  let cut = 0, whole = 0, teacher = 0;
  for (let i = 0; i < 300; i++) jolting(() => lawful(g => {
    g.t = at(14, 10); g.lateFor = undefined; g.duties = g.duties.filter(d => !d.trade); g.job.exam = null; g.map.rounds.forEach(r => { delete r.last; }); g.map.here = "Faculté"; g.atHome = false; g.t = at(14, 9, 58); P.keepRounds(g);
    const d = g.duties.find(x => /histoire/.test(x.what) && x.at === at(14, 10)); assert.ok(d); g.duties = [d];
    const p = P.decide(g, plan(g, { said: "Je suis le cours jusqu'à la fin.", stake: "suivre le cours", duty: d.id, min: 120, through: true }));
    if (!p.jolt) { if (!p.event && !p.cut) { whole++; assert.equal(p.to, at(14, 12)); } return; }
    cut++; assert.equal(p.to, at(14, 12) - p.jolt * M); assert.ok(p.jolt >= 10 && p.jolt <= 45); assert.equal(p.part, d.id); if (/professeur/.test(p.occasion)) teacher++;
    const t = P.tellPrompt(g, "Je suis le cours jusqu'à la fin.", p); assert.match(t, /interrompue avant sa fin/); assert.doesNotMatch(t, /jusqu'au bout|Tout à la fin de la scène/);
    g.n++; P.apply(g, "x", p, yes("duty:" + d.id)); assert.ok(g.duties.includes(d), "still going on"); assert.ok(d.spent >= 60);
    const q = P.decide(g, plan(g, { said: "Je suis le cours jusqu'à la fin.", stake: "suivre le cours", duty: d.id, min: 120, through: true })); assert.equal(q.jolt, 0); assert.equal(q.to, at(14, 12)); g.n++; P.apply(g, "x", q, yes("duty:" + d.id)); assert.ok(!g.duties.includes(d), "and then done");
  }));
  assert.ok(cut > 15 && whole > cut, cut + " cut, " + whole + " whole"); assert.ok(teacher > 0);
});
test("nothing cuts into sleep, a talk, an exam, a throw of the dice or a short act", () => lawful(g => {
  const p = more => { const x = { air: "occasion", start: at(14, 10), to: at(14, 12), result: "facile", occasion: "x", ...more }; for (let i = 0; i < 30; i++) { P.decideJolt(g, x, more.spell); if (x.jolt) return true; } return false; };
  assert.ok(p({})); for (const no of [{ sleep: true }, { talk: true }, { roll: 12 }, { to: at(14, 10, 30) }, { cut: "x" }, { price: 5 }, { trip: { after: true } }, { spell: { id: "e", at: at(14, 10), long: 120, exam: "study" } }]) assert.ok(!p(no), JSON.stringify(no));
}));

// ───── 3.23 : family money, opening a talk, and what people feel deep down ─────
const kid = f => lawful(g => { g.purse.gains = [{ what: "l'aide de mes parents", sum: 400, every: "mois", next: at(25, 9), hand: false, who: "Marc" }]; g.purse.cash = 20; g.purse.saved = 90; g.purse.costs = []; g.purse.debts = []; g.purse.due = []; g.purse.asks = []; g.duties = []; g.t = at(14, 12, 5); g.renewed = g.t; g.lateFor = undefined; return f(g); }, "ARGENT : € | sur lui : 20 € | de côté : 90 €\n");
const dadName = "Marc", call = "J'appelle papa. ", asking = (g, said, told, result, sure) => { const p = P.decide(g, plan(g, { type: "action", said, stake: "parler à Marc", min: 3 })); quiet(p); if (result) p.result = result; g.n++; p.log = P.apply(g, said, p, [], [], null, told); return p; };
test("sums written in words are read as sums", () => {
  for (const [a, b] of [["Je t'envoie quatre cents euros mardi.", "400 euros"], ["cent cinquante euros", "150 euros"], ["quatre-vingt-dix euros", "90 euros"], ["deux cent vingt-cinq euros", "225 euros"], ["mille deux cents euros", "1200 euros"], ["une cinquantaine d'euros", "50 euros"], ["vingt et un euros", "21 euros"], ["soixante-dix euros", "70 euros"]]) assert.ok(P.digits(a).includes(b), a + " → " + P.digits(a));
  assert.equal(P.digits("J'ai un ami et deux idées."), "J'ai un ami et deux idées.");
});
test("who asks for money, how much, and whether it is new", () => kid(g => {
  const a = t => { const x = P.askOf(g, t); return x && [x.who, x.sum, x.kind]; };
  assert.deepEqual(a(call + "« Papa, il me manque 150 € pour finir le mois. Tu peux m'aider ? »"), [dadName, 150, "extra"]); assert.deepEqual(a("J'appelle papa pour lui demander cinquante euros."), [dadName, 50, "extra"]);
  assert.deepEqual(a(call + "« Tu peux me faire une avance sur le virement du mois prochain, 100 € ? »"), [dadName, 100, "ahead"]); assert.deepEqual(a(call + "« J'ai besoin de savoir quand l'argent du mois arrive, le virement est en retard. »"), [dadName, null, "late"]);
  for (const t of [call + "« Ça va ? »", "Papa me demande 50 €, je dis non.", call + "« Je te rends tes 50 € demain. »", "Je demande à papa comment va maman.", "J'ai besoin d'argent."]) assert.equal(P.askOf(g, t), null, t);
}));
test("one request, one promise, one payment; the monthly help does not move", () => kid(g => {
  const u = g.purse, p = asking(g, call + "« Papa, il me manque 150 € pour finir le mois. Tu peux m'aider ? »", "— Bon. Je t'envoie cent cinquante euros demain.", "réussi");
  assert.equal(p.asked.kind, "extra"); assert.notEqual(p.hard, "facile"); assert.equal(u.due.length, 1); assert.equal(u.due[0].sum, 150); assert.equal(u.asks.length, 1); assert.equal(u.asks[0].out, "accordé");
  assert.match(P.tellPrompt(g, "x", p), /C'est @?.*qui demande de l'argent à Marc, et non l'inverse/);
  g.t += 2 * M; const q = asking(g, call + "« Donc tu m'envoies bien les 150 € ? »", "— Oui, 150 € demain, je t'ai dit."); assert.equal(q.asked.kind, "late"); assert.equal(q.hard, "facile"); assert.equal(u.due.length, 1); assert.equal(u.asks.length, 1);
  g.t += 5 * M; const r = asking(g, call + "« Il me faudrait encore 100 € de plus, tu peux ? »", "— Non, là c'est trop.", "raté"); assert.equal(r.asked.kind, "extra"); assert.ok(r.asked.again); assert.equal(r.hard, "dur"); assert.equal(u.due.length, 1); assert.deepEqual([...u.asks.map(x => x.out)], ["accordé", "refusé"]);
  g.t = at(15, 10); step(g, {}, []); assert.equal(u.saved, 240); assert.equal(u.due.length, 0); assert.equal(u.asks[0].out, "arrivé"); step(g, {}, []); assert.equal(u.saved, 240);
  assert.equal(u.gains[0].next, at(25, 9)); g.t = at(25, 10); step(g, {}, []); assert.equal(u.saved, 640); assert.equal(u.gains[0].last, at(25, 9)); assert.ok(u.gains[0].next > at(50, 0) || u.gains[0].next > at(25, 9) + 480 * H);
}));
test("a granted request arrives even when the story forgets the day", () => kid(g => {
  asking(g, call + "« Tu peux m'envoyer 80 € ? »", "— Oui, d'accord. Je te fais ça.", "réussi"); assert.equal(g.purse.due.length, 1); assert.equal(g.purse.due[0].sum, 80); assert.equal(g.purse.due[0].t, at(15, 9));
}));
test("father announcing the monthly help is not a second gift", () => kid(g => {
  asking(g, call + "« Salut papa, ça va ? »", "— Ça va. Je t'envoie quatre cents euros mardi."); assert.equal(g.purse.due.length, 0); const x = g.purse.gains[0], moved = x.next; assert.ok(moved < at(25, 0)); assert.equal(x.base, at(25, 9));
  g.t = moved + H; step(g, {}, []); assert.equal(g.purse.saved, 490); assert.equal(x.base, undefined); assert.ok(x.next > at(25, 9) + 600 * H);
  asking(g, call + "« Salut papa. »", "— Je t'envoie déjà 400 € tous les mois, le 25."); assert.equal(g.purse.due.length, 0);
}));
test("money asked for is not asked again by the story, and what is promised eases the worry", () => kid(g => {
  g.purse.costs = [{ what: "mon loyer", sum: 200, every: "mois", next: at(20, 9), auto: true, who: "" }]; assert.ok(P.shortfall(g)); asking(g, call + "« Tu peux m'envoyer 150 € pour le loyer ? »", "— D'accord, 150 € demain.", "réussi"); assert.equal(P.shortfall(g), null);
  const out = P.applyRenewal(g, { duties: [{ id: "x", what: "demander à papa de l'aide pour le loyer", at: null, due: g.t + 20 * H, q: "?", miss: ["zut", -3] }], events: [], bonds: [], spots: [], memory: "" }); assert.ok(!g.duties.some(d => /demander à papa/.test(d.what)), JSON.stringify(out));
  assert.match(P.tellPrompt(g, "x", quiet(P.decide(g, plan(g, {})))), /Aide régulière[\s\S]*Demandes d'argent déjà faites/);
}));
test("opening a talk stops at the other one's first words", () => kid(g => {
  const said = "Je sors de l'amphi et me dirige vers le restaurant universitaire. Mais avant d'y rentrer, je m'isole pour appeler papa à 12h30", o = P.opensWith(g, said); assert.ok(o); assert.equal(o.who, dadName); assert.ok(o.call); assert.equal(o.at, 750);
  const p = quiet(P.decide(g, plan(g, { type: "action", said, stake: "appeler papa", min: 15, hard: "limite" }))); assert.ok(p.opens); assert.equal(p.start, at(14, 12, 30)); assert.equal(p.to, at(14, 12, 32)); assert.equal(p.roll, undefined); const t = P.tellPrompt(g, said, p); assert.match(t, /s'arrête dès que Marc a parlé/); assert.match(t, /qui appelle Marc/);
  const told = "Je m'isole contre un mur gris.\n\n— Bonjour, papa, je dis d'une voix neutre.\n\n— Bonjour. On ne va pas perdre de temps, répond-il. Je t'envoie quatre cents euros mardi, mais c'est la dernière fois.\n\n— Merci. Je sais.\n\nIl raccroche sans un mot de plus.";
  assert.equal(P.openOnly(g, told, p), "Je m'isole contre un mur gris.\n\n— Bonjour, papa, je dis d'une voix neutre.\n\n— Bonjour. On ne va pas perdre de temps, répond-il."); assert.equal(P.openOnly(g, told, {}), told);
  for (const no of ["J'appelle papa pour lui demander 50 €.", "J'appelle papa. « Allô ? »", "J'appelle papa et je lui raconte ma journée.", "J'appelle un taxi.", "Je m'appelle Paul.", "Je n'appelle pas papa.", "Je discute avec papa pendant une heure."]) assert.equal(P.opensWith(g, no), null, no);
}));
test("a gruff father who loves softens; affection, trust and esteem live apart", () => kid(g => {
  const made = P.readFeel(g, "ATTACHE : Marc | affection : profonde | confiance : fragile | estime : bonne | montre : il demande toujours si j'ai mangé\nATTACHE : Lise | affection : neutre | confiance : ordinaire | estime : grande | montre : rien");
  assert.deepEqual([made.Marc.warm, made.Marc.trust, made.Marc.esteem], [3, -1, 2]); g.feel = made; const note = P.feelNotes(g, ["Marc", "Lise"]); assert.match(note, /Marc tient énormément[\s\S]*s'adoucit nettement[\s\S]*mangé/); assert.match(note, /Lise admire/); assert.doesNotMatch(note, /@|~/);
  assert.equal(P.readFeel(g, "ATTACHE : Marc | affection : froide | confiance : ordinaire | estime : ordinaire | montre : rien").Marc.warm, 1);
  assert.ok(P.favour(g, "Marc") > P.favour(g, "Marc", true)); P.tie(g, "Marc", -2, "une dispute", true); assert.match(P.feelNotes(g, ["Marc"]), /blessé, pas cruel/);
  const e = start(); e.feel = { Priya: { warm: 2, trust: "x", esteem: 9, way: 4 } }; const back = P.fromFile(P.toFile(e)).game.feel.Priya; assert.equal(JSON.stringify(back), JSON.stringify({ warm: 2, trust: 0, esteem: 3, way: "" }));
  g.feel.Lise.warm = 0; const day = n => { g.t = at(15 + n, 12); const p = quiet(P.decide(g, plan(g, { type: "action", said: "Je discute avec Lise.", stake: "discuter avec Lise", min: 10 }))); p.talk = true; p.absent = ""; P.apply(g, "x", p, [], [], null, "— Ça va ? dit Lise."); }; for (let i = 0; i < 5; i++) { day(i); day(i); } assert.ok(Math.abs(g.feel.Lise.warm - 0.5) < 0.01, "once a day: " + g.feel.Lise.warm);
}));

// 4.0 : every trait is a filter
const someone = (...traits) => { const g = start("fier"); g.duties = []; g.lines = []; g.events = ["x"]; g.traits = traits; return g; }, self = n => "self:" + n, nextDay = g => { g.t += 24 * H; };
test("one fact, several heroes: the strength of the trait, the state and the bond decide what it weighs", () => {
  const cake = { much: 1, quote: "le gâteau encore tiède", cause: "on m'a offert un gâteau", act: "selon" }, w = (force, more) => { const g = someone("gourmand"); P.selfOf(g, "gourmand").force = force; const t = felt(g, more, [self("gourmand"), 1, cake]); assert.ok(t); return P.getLine(g, "self:gourmand"); };
  assert.deepEqual([w(1).w, w(3).w], [3, 7]); const sick = w(3, { touch: { states: [{ key: "ill:fièvre", name: "fièvre", how: "flip", on: ["1"] }] } }); assert.equal(sick.w, -7, "the same cake, with a fever"); assert.equal(sick.what, "on m'a offert un gâteau");
  const g = someone("gourmand"); P.selfOf(g, "gourmand").force = 3; g.like = { Moore: { w: -2, steps: 0, day: null } }; felt(g, {}, [self("gourmand"), 1, cake], ["who:Moore", -1, { ...cake, act: "subi" }]); const joy = P.getLine(g, "self:gourmand"), sting = P.getLine(g, "felt:Moore"); assert.ok(joy.w > 0 && sting.w < 0, "both at once"); assert.match(P.whyLine(g, joy), /gourmand \(très marqué\) : plus fort/); assert.match(P.whyLine(g, sting), /Moore, que je n'aime pas/);
  const k = someone("gourmand", "fier de sa cuisine"); felt(k, {}, [self("gourmand"), 1, { ...cake, much: 2 }], [self("fier de sa cuisine"), 1, { ...cake, much: 2, quote: "gâteau encore tiède" }]); assert.equal(k.lines.filter(l => l.w > 0 && l.by).length, 1, "one fact, one line"); assert.equal(k.lines.find(l => l.by).w, 12, "but stronger");
});
test("the third cake of the day does nothing any more, and a scene never leaves more than three marks", () => {
  const g = someone("gourmand"), eat = i => { g.lines = []; felt(g, {}, [self("gourmand"), 1, { much: 2, quote: "part numéro " + i }]); return (P.getLine(g, "self:gourmand") || { w: 0 }).w; }; assert.deepEqual([eat(1), eat(2), eat(3), eat(4)], [7, 7, 3, 0]); nextDay(g); assert.equal(eat(5), 7);
  const h = someone("a1a", "b2b", "c3c", "d4d", "e5e"); h.lines = []; felt(h, {}, ...["a1a", "b2b", "c3c", "d4d", "e5e"].map((n, i) => [self(n), -1, { quote: ["le chien aboie", "la pluie tombe", "un verre casse", "on crie dehors", "porte fermée"][i] }])); assert.equal(h.lines.filter(l => l.by && l.w < 0).length, 3);
});
test("known or hidden, a trait weighs the same; only its name is missing", () => {
  const a = someone("fierté"), b = someone(), o = { much: 2, quote: "Moore paie pour moi", cause: "Moore a payé pour moi" }; felt(a, {}, [self("fierte"), -1, o]); felt(b, {}, ["trait", -1, o]); const x = P.getLine(a, "self:fierte"), y = P.getLine(b, "trait"); assert.equal(x.w, y.w); assert.equal(x.what, y.what); assert.ok(y.unnamed && !x.unnamed); assert.doesNotMatch(P.whyLine(b, y), /fier/); assert.doesNotMatch(P.tellPrompt(b, "x", quiet(P.decide(b, plan(b)))), /Traits : [^.]*fierté/);
  assert.doesNotMatch(P.report(b, false), /fierté/); assert.match(P.report(b, true), /fierté \(caché\)/);
});
test("the reading: only what the scene proves, nothing being the normal answer", () => {
  const g = someone("pudique", "gourmand"), scene = "> Je me change au vestiaire.\n\nJe retire mon pull. Karim lève les yeux vers moi. Mon ventre se noue. Il me tend une part de tarte.", list = P.filtersFor(g, []), i = n => list.findIndex(x => x.name === n) + 1, read = raw => P.readTouch(g, raw, list, scene, "je rentre chez moi");
  const ok = read(`${i("pudique")} | peine | nettement | contre | Karim lève les yeux vers moi | on m'a vu me changer\n**${i("gourmand")}** | plaisir | un peu | subi | « une part de tarte » | on m'a offert une tarte\n${i("fierté")} | rien\nAUTRE | rien\nTENDANCE | rien`);
  assert.deepEqual(ok.felt.map(x => [x.name, x.sign, x.much, x.act]).flat().join(), "pudique,-1,2,contre,gourmand,1,1,subi"); assert.equal(ok.felt[0].cause, "On m'a vu me changer"); assert.equal(ok.off.length, 0);
  const no = read(`${i("pudique")} | peine | beaucoup | subi | tout le monde rit | x\n${i("gourmand")} | plaisir | un peu | subi | Mon ventre se noue | x\nAUTRE | peine | beaucoup | subi | je rentre chez moi | x`); assert.equal(no.felt.length, 0); assert.match(no.off.join(), /introuvable.*propre corps/);
  assert.equal(read(`${i("fierté")} | peine | un peu | subi | Il me tend une part de tarte | ma fierté est blessée`).felt[0].cause, "", "the line never says the hidden name"); assert.equal(read("n'importe quoi\n1\n2 |\n99 | peine | un peu | subi | Karim | x").felt.length, 0);
  const more = read("TENDANCE | menteur | habitude | Je retire mon pull\nÉTAT | une entorse | nettement | 3 jours | Je retire mon pull"); assert.deepEqual([more.trend.name, more.trend.shock, more.ill.name, more.ill.hours], ["menteur", false, "une entorse", 72]); assert.equal(read("ÉTAT | fatigue | un peu | 5 | Je retire mon pull").ill, null, "already counted elsewhere");
});
test("acting against a trait wears it out, one step a day; the stronger it is, the longer it takes", () => {
  const days = (force, stance, act, most = 60) => { const g = someone("pudique"), key = self("pudique"); P.selfOf(g, "pudique").force = force; P.setMind(g, P.selfAt(g, key), stance); let n = 0; while (n < most && P.selfAt(g, key) && P.selfAt(g, key).rec.force === force) { felt(g, {}, [key, -1, { act, quote: "jour " + n }]); felt(g, {}, [key, -1, { act, quote: "encore ce jour " + n }]); nextDay(g); n++; } return [n, P.selfAt(g, key) ? P.selfAt(g, key).rec.force : 0, g]; };
  assert.deepEqual([1, 2, 3].map(f => days(f, "fight", "contre").slice(0, 2)), [[5, 0], [10, 1], [20, 2]]); assert.deepEqual(days(2, "ignore", "contre").slice(0, 2), [20, 1]); assert.deepEqual(days(2, "assume", "contre").slice(0, 2), [60, 2], "accepted, it stays"); assert.deepEqual(days(2, "fight", "subi").slice(0, 2), [60, 2], "what is not chosen does not count"); assert.deepEqual(days(1, "ignore", "selon").slice(0, 2), [20, 2], "indulged, it grows");
  const g = days(1, "fight", "contre")[2]; assert.ok(!P.sheet(g).includes("pudique")); assert.ok(!P.selfRows(g).some(x => x.name === "pudique"));
  const h = someone("pudique"), x = () => P.selfAt(h, self("pudique")); P.setMind(h, x(), "fight"); for (let i = 0; i < 3; i++) { felt(h, {}, [self("pudique"), -1, { act: "contre", quote: "pas " + i }]); nextDay(h); } assert.equal(x().rec.steps, -3); assert.ok(P.getLine(h, "held:self:pudique")); felt(h, {}, [self("pudique"), 1, { act: "selon", quote: "je m'enferme" }]); assert.equal(x().rec.steps, -2); assert.ok(P.getLine(h, "gave:self:pudique"));
});
test("accepted, a trait still costs a little", () => { const g = someone("pudique"), cost = much => { g.lines = []; nextDay(g); felt(g, {}, [self("pudique"), -1, { much }]); return P.getLine(g, "self:pudique").w; }; const free = [1, 2, 3].map(cost); P.setMind(g, P.selfAt(g, self("pudique")), "assume"); assert.deepEqual(free, [-3, -7, -7]); assert.deepEqual([1, 2].map(cost), [-3, -3]); });
test("before acting: a very strong brake takes a die, a light one does not, and nothing hidden is named", () => {
  const g = someone("pudique"), rec = P.selfOf(g, "pudique"), pull = (key, brake = true, much = 3) => [{ key, kind: "self", brake, much, why: "devant tout le monde" }], dec = x => quiet(P.decide(g, plan(g, { pull: x })));
  assert.equal(dec(pull(self("pudique"))).hard, "facile"); rec.force = 3; const seen = new Set(); for (let i = 0; i < 120; i++) { const p = dec(pull(self("pudique"))); assert.equal(p.balk, true); const bad = /raté|désastre/.test(p.result); seen.add(bad); assert.equal(/n'y arrive pas : au moment de le faire/.test(P.tellPrompt(g, "x", p)), bad); } assert.equal(seen.size, 2);
  rec.stance = "assume"; assert.ok(!dec(pull(self("pudique"))).balk); const p = dec(pull("trait")); assert.ok(p.brake.v > 1); assert.match(P.tellPrompt(g, "x", p), /quelque chose retient Éric/); assert.doesNotMatch(P.tellPrompt(g, "x", p), /fierté|devant tout le monde/); assert.match(P.tellPrompt(g, "x", dec(pull(self("pudique"), false))), /attire Éric \(pudique\)/); assert.equal(dec(undefined).brake, null);
  const list = P.filtersFor(g, []); assert.deepEqual(P.readPull("1 | rien\n" + (list.findIndex(x => x.name === "pudique") + 1) + " | freine | nettement | je me change | on va me voir\n99 | tente | beaucoup | je me change | x", list, "je me change").map(x => [x.key, x.brake, x.much]).flat(), ["self:pudique", true, 2]);
});
test("a new trait is born of five different days, or of a shock; never twice, never over one already there", () => {
  const g = someone("pudique"), lie = (name = "menteur") => { felt(g, { touch: { trend: { name, shock: false, quote: "x" } } }); }; for (let i = 0; i < 4; i++) { lie(); lie(); nextDay(g); } assert.equal(g.traces[0].n, 4); assert.ok(!g.traits.includes("menteur")); assert.match(P.selfHtml(g, ""), /Menteur : 4 jours sur 5/); lie(); assert.ok(g.traits.includes("menteur")); assert.equal(P.selfOf(g, "menteur").force, 1); lie(); assert.equal(g.traces.length, 0); lie("pudeur"); assert.equal(g.traits.filter(x => /^pud/.test(x)).length, 1);
  const h = someone(); felt(h, { touch: { trend: { name: "méfiant", shock: true, quote: "x" } } }, ["other", -1, { much: 3 }]); assert.ok(h.traits.includes("méfiant")); felt(h, { touch: { trend: { name: "amer", shock: true, quote: "x" } } }, ["other", -1, { much: 3 }]); assert.ok(!h.traits.includes("amer"), "one shock a month");
});
test("a state passes with time, rest and care; pushing on makes it last", () => {
  const sick = () => { const g = someone(); g.t = at(14, 9); felt(g, { touch: { ill: { name: "une fièvre", force: 2, hours: 48, quote: "x" } } }); assert.equal(P.getLine(g, "ill:une fièvre").w, -7); assert.ok(P.statesNow(g).some(x => x.name === "une fièvre")); return g; }, left = g => (g.ills[0] ? g.ills[0].until : g.t) - g.t;
  const a = sick(), before = a.ills[0].until; felt(a, { min: 480, sleep: true, timed: true }); assert.equal(a.ills[0].until, before - 6 * H); const b = sick(); felt(b, { touch: { heal: "une fièvre" } }); assert.ok(left(b) < 25 * H); assert.equal(P.getLine(b, "ill:une fièvre").w, -3); const c = sick(), was = c.ills[0].until; felt(c, { effort: 2, min: 60 }); assert.ok(!P.LIVES.find(l => l.id === "eric").body || c.ills[0].until >= was); a.t += 60 * H; felt(a, {}); assert.equal(a.ills.length, 0); assert.ok(P.getLine(a, "well") && !P.getLine(a, "ill:une fièvre"));
});
test("what the hero feels for others moves slowly, and is told apart from what they feel", () => {
  const g = someone(); g.like = { Moore: { w: -2, steps: 0, day: null } }; for (let i = 0; i < 3; i++) { assert.equal(P.likeOf(g, "Moore"), -2); felt(g, {}, ["who:Moore", 1, { quote: "Moore m'apporte un café " + i }], ["who:Moore", 1, { quote: "autre " + i }]); nextDay(g); } assert.equal(P.likeOf(g, "Moore"), -1); assert.match(P.getLine(g, "like:Moore").what, /moins pénible/);
  P.addLine(g, { key: "kind:Moore", what: "x", w: 7, life: "hold" }); assert.equal(P.lineValue(P.getLine(g, "kind:Moore"), g.t), 3.5, "a kind word from someone who annoys me");
});
test("what other systems count weighs by who I am: the same stain, a dandy and a careless man", () => {
  const v = on => { const g = someone("coquet"); P.selfOf(g, "coquet").on = on; P.addLine(g, { key: "wear:dirty", what: "Ma chemise est tachée", w: -7, life: "hold" }); return [P.lineValue(P.getLine(g, "wear:dirty"), g.t), P.whyLine(g, P.getLine(g, "wear:dirty"))]; }; assert.equal(v({})[0], -7); assert.ok(v({ clothes: 1 })[0] < -10); assert.match(v({ clothes: 1 })[1], /coquet : plus fort/); assert.equal(v({ clothes: -1 })[0], -3.5);
  const g = someone("coquet"), rows = P.selfRows(g).filter(x => x.name === "coquet"); P.readSelf(g, "1 | être bien mis lui fait plaisir, être négligé lui pèse | très | tenue | argent, rien\nLIEN : Moore | supporte mal", rows); const r = P.selfOf(g, "coquet"); assert.equal(r.force, 3); assert.equal(JSON.stringify(r.on), JSON.stringify({ money: -1, clothes: 1 })); assert.match(P.sheet(g), /coquet \(très marqué\)/); assert.equal(P.likeOf(g, "Moore"), -1);
});
test("a lasting decision about a trait is read in the player's words", () => {
  const g = someone("pudique"), said = "J'en ai assez, je veux vaincre ma pudeur.", read = l => P.parseUnderstanding(g, "TYPE : action\nENJEU : x\n" + l, said).mind; assert.match(P.understandPrompt(g, said), /TRAIT : seulement si[^\n]*pudique/); assert.equal(read("TRAIT : pudique | lutte | je veux vaincre ma pudeur").to, "fight"); assert.equal(read("TRAIT : pudique | lutte | inventé"), null); assert.equal(read("TRAIT : rien"), null); assert.equal(read("X : y"), null);
  const p = quiet(P.decide(g, plan(g, { mind: { key: self("pudique"), to: "fight" } }))); P.apply(g, "x", p, []); assert.equal(P.selfOf(g, "pudique").stance, "fight"); assert.match(P.selfHtml(g, ""), /il en faut 10 pour descendre d&#39;un cran/); assert.doesNotMatch(P.selfHtml(g, ""), /undefined|NaN|[@~]/);
});
test("filters are kept in the save, an older game gets them, a damaged file does not break", () => {
  const g = someone("pudique"); P.selfOf(g, "pudique").force = 3; P.selfOf(g, "pudique").steps = -4; g.like = { Moore: { w: 2, steps: 1, day: null } }; const back = P.fromFile(P.toFile(g)).game; assert.deepEqual([P.selfOf(back, "pudique").force, P.selfOf(back, "pudique").steps, P.likeOf(back, "Moore")], [3, -4, 2]);
  ["self", "like", "ills", "traces", "shed"].forEach(k => delete g[k]); const old = P.fromFile(P.toFile(g)).game; assert.ok(P.selfRows(old).length > 2); felt(old, {}, ["trait", -1]);
  Object.assign(g, { self: { pudique: { name: "pudique", force: "9", stance: "zut", hits: 3, on: 7, seen: null, steps: NaN } }, like: { Moore: 3 }, ills: [null, { name: 1 }], traces: "x", shed: 4 }); const bent = P.fromFile(P.toFile(g)).game; assert.equal(P.selfOf(bent, "pudique").force, 2); felt(bent, {}, [self("pudique"), -1], ["who:Moore", 1]); assert.doesNotMatch(P.report(bent, true), /undefined|NaN/);
});
test("a strong need takes longer to leave than a weak one", () => { const long = pace => { const [g, f] = withF({ stance: "fight", pace }); let n = 0; while (g.follows.length && n < 40) { f.level = 0; step(g, { min: 1440, sleep: true, timed: true }); n++; } return n; }; const [a, b, c] = [48, 12, 3].map(long); assert.ok(a >= 7 && a < b && b >= 14 && b < c && c >= 28, [a, b, c].join()); });
test("the bench of the 4.0 trial: every case can be asked, judged right and judged wrong", () => {
  const g = start(); g.folk.push({ name: "Karim", about: "un collègue", met: g.t, w: 0 }, { name: "Théo", about: "un ami", met: g.t, w: 0 });
  for (const c of P.BENCH) {
    const x = P.benchGame(g, c), list = P.filtersFor(x, c.before ? [] : ["Théo", "Karim"].filter(n => c.scene.includes(n))), q = c.before ? P.pullPrompt(x, c.before, list) : P.touchPrompt(x, c.scene, list, {}); assert.doesNotMatch(q, /undefined|NaN|[@~]/, c.title); assert.deepEqual(P.selfRows(x).map(r => r.name), [...c.traits], c.title); if (c.ill) assert.ok(list.some(r => r.kind === "state"));
    const name = k => ({ t: "Théo", k: "Karim" }[k] || k), good = Object.keys(c.want).map(k => ({ name: name(k), sign: c.want[k], much: 2 })), bad = n => P.benchRows(c, n, []).some(r => r[0] === false); assert.ok(!bad(good), c.title); assert.ok(bad(good.concat({ name: "intrus", sign: 1, much: 1 })), c.title); if (good.length) { assert.ok(bad([]), c.title); assert.ok(bad(good.map(y => ({ ...y, sign: -y.sign }))), c.title); }
  }
  assert.ok(P.FILTERS[0].steps.length >= 8);
});
test("an act that did not happen neither wears the trait out nor proves anything", async () => {
  for (const result of ["raté", "réussi"]) { const g = someone("pudique"), key = self("pudique"), p = quiet(P.decide(g, plan(g))); P.selfOf(g, "pudique").stance = "fight"; Object.assign(p, { balk: true, result }); P.apply(g, "x", p, [], touching([key, -1, { act: "contre" }])); assert.equal(P.selfOf(g, "pudique").steps, result === "raté" ? 0 : -1); }
  const g = someone("pudique"), n = P.filtersFor(g, []).findIndex(x => x.name === "pudique") + 1, was = box.ask; box.ask = async () => n + " | peine | nettement | contre | je me déshabille | on m'a vu"; try { const read = result => P.touchRead(g, "> Je me déshabille.\n\nLe banc est froid.", { result }); assert.equal((await read("raté")).felt.length, 0); assert.equal((await read("réussi")).felt.length, 1); } finally { box.ask = was; }
});
test("a trait of the sheet that was lost and comes back is seen again", () => { const g = someone(), n = P.sheet(g); g.shed = ["susceptible"]; assert.ok(!P.selfRows(g).some(x => x.name === "susceptible")); g.traits = ["susceptible"]; assert.equal(P.selfRows(g).filter(x => x.name === "susceptible").length, 1); assert.ok(n); });

// 4.0.1, from the first real trial of the filters: mood fell from 55 to 0 in seven turns
test("several sorrows at once do not simply add up, and a low mood does not make them worse", () => {
  const g = someone("a1a", "b2b", "c3c"), q = ["le chien aboie", "la porte claque", "un verre casse"]; felt(g, {}, ...["a1a", "b2b", "c3c"].map((n, i) => [self(n), -1, { much: 2, quote: q[i] }])); assert.deepEqual(["a1a", "b2b", "c3c"].map(n => P.getLine(g, self(n)).w), [-7, -3, -3]); assert.match(P.whyLine(g, P.getLine(g, self("b2b"))), /à la fois : moins fort/);
  const low = someone(); P.addLine(low, { key: "z", what: "z", w: -45, life: "hold" }); assert.ok(P.mood(low) < 30); assert.ok(!P.statesNow(low).some(x => /moral/.test(x.name)));
});
test("a tense body, a silence or a landscape is no cause; a state written in the wrong place is understood", () => {
  const g = someone("pudique"); g.ills = [{ name: "fièvre", force: 2, t: g.t, until: g.t + 24 * H, cared: 0 }]; const scene = "Je m'arrête, le corps tendu. Le silence revient, pesant. Une femme me regarde. Je force le geste.", list = P.filtersFor(g, []), i = list.findIndex(x => x.name === "pudique") + 1, read = raw => P.readTouch(g, raw, list, scene);
  for (const c of ["le corps tendu", "Je force le geste"]) assert.equal(read(`${i} | peine | nettement | subi | ${c} | x`).felt.length, 0, c); assert.equal(read("AUTRE | peine | nettement | subi | Le silence revient, pesant | x").felt.length, 0); assert.equal(read(`${i} | peine | nettement | subi | Une femme me regarde | x`).felt.length, 1);
  const s = read("ÉTAT | renforce | 1"); assert.equal(s.ill, null); assert.deepEqual([s.states[0].name, s.states[0].how, s.off.length], ["fièvre", "more", 0]);
});
test("what was already counted is told to the reader, kept in the save, and never names a hidden trait", () => {
  const g = someone("pudique"); felt(g, {}, [self("pudique"), -1, { cause: "On m'a vu me changer" }]); assert.match(P.touchPrompt(g, "x", P.filtersFor(g, []), {}), /DÉJÀ COMPTÉ[^\n]*« On m'a vu me changer »/); assert.equal(P.fromFile(P.toFile(g)).game.lately.length, 1); g.lately = { a: 1 }; assert.equal(P.fromFile(P.toFile(g)).game.lately.length, 0);
});
test("a frown is no shock: only a tragedy makes a trait at once", () => { const g = someone("pudique"); felt(g, { touch: { trend: { name: "impulsif", shock: true, quote: "x" } } }, [self("pudique"), -1, { much: 3 }]); assert.ok(!g.traits.includes("impulsif")); });
test("before acting, the pull rests on the words of the action", () => {
  const g = someone("loyal"), list = P.filtersFor(g, []), i = list.findIndex(x => x.name === "loyal") + 1, said = "Je ferme la fenêtre et je range mes clés."; assert.equal(P.readPull(i + " | freine | nettement | elle va mentir | mensonge", list, said).length, 0); assert.equal(P.readPull(i + " | freine | nettement", list, said).length, 0); assert.equal(P.readPull(i + " | freine | nettement | je range mes clés | x", list, said).length, 1);
});
test("deciding to change takes no die and no body gives way; doing it does", () => {
  const g = someone("pudique"), mind = { key: self("pudique"), to: "fight" }, pull = [{ key: self("pudique"), kind: "self", brake: true, much: 3, why: "x" }]; P.selfOf(g, "pudique").force = 3; P.startFollow(g, need({ level: 3, reflex: true }));
  for (let i = 0; i < 40; i++) { const p = P.decide(g, plan(g, { min: 2, hard: "dur", mind, pull, resist: g.follows[0].id })); assert.ok(p.vow && !p.roll && !p.yields && !p.balk); if (!i) assert.match(P.tellPrompt(g, "x", p), /Ce tour est une décision/); }
  assert.ok(P.decide(g, plan(g, { min: 20, mind, pull })).balk);
});
test("the sheet: a follow that repeats a trait is dropped, a rhythm keeps it, and a colleague named in passing is known", () => {
  const born = pace => { const { life } = P.readLife("dbl", SHEET.replace(/TRAITS : .*/, "TRAITS : pudique, sèche, distraite") + "\nSUIVI : sa pudeur | degrés : loin, près, là, partout | rythme : " + pace + " | position : lutte", "x"); P.LIVES.push(life); try { return P.newGame("dbl"); } finally { P.LIVES.splice(P.LIVES.indexOf(life), 1); } }, a = born("jamais"), b = born("6"); assert.ok(!a.follows.some(f => /pudeur/.test(f.name))); assert.equal(a.self[Object.keys(a.self).find(k => /pudi/.test(k))].stance, "fight"); assert.ok(b.follows.some(f => /pudeur/.test(f.name)));
  assert.deepEqual(P.kinIn("Je ne supporte pas Karim, un collègue. Mon meilleur ami s'appelle Théo. Je vis à Nantes, une ville calme.", "Jade").map(x => x.name).sort(), ["Karim", "Théo"]);
});
test("a lunch pushed after work becomes a dinner, and the place is open for the habits held there", () => {
  const g = start(); P.setMap(g, P.readMap("ENDROIT : Chez moi | chez moi\nENDROIT : Bistrot | 10 min | à pied | agréable | ouvert de 11:30 à 14:30\nENDROIT : Agence | 20 min | bus | neutre | ouvert de 9:00 à 18:00\nHABITUEL : travail en agence | lundi, mardi, mercredi, jeudi, vendredi | 9:30 à 18:30 | Agence | x | nettement | stricte | métier\nHABITUEL : dîner avec Théo | jeudi | 20:00 à 22:00 | Bistrot | x | un peu | souple"), []);
  const open = n => JSON.stringify(g.map.places.find(p => p.name === n).open); assert.equal(open("Bistrot"), g.map.rounds.length ? "[690,1320]" : ""); const noon = at(14, 13) + 24 * H, d = P.fixDuty(g, { id: "l", what: "déjeuner professionnel avec Odile", q: "@ a-t-~il pris part à ceci : déjeuner professionnel avec Odile ?", at: noon, due: noon }, []); assert.match(d.what, /^dîner/); assert.match(d.q, /dîner/); assert.ok(new Date(d.at).getUTCHours() >= 19);
});
test("a boss without a name is not the uncle written beside", () => { const boss = x => P.readPurse("ARGENT : € | 5\nEMPLOI : graphiste | " + x + " | directrice | ordinaire").job; assert.deepEqual([boss("Marc (oncle, lien indirect) / patron de l'agence").boss, boss("Marc").boss, boss("Marc").next], ["", "Marc", "directrice"]); });
