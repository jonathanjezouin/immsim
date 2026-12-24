// The reading trial (essai/): prompt, tolerant parsing, scoring.
const test = require("node:test"), assert = require("node:assert"), vm = require("vm");
const { read } = require("./load-app.js");

function load() {
  const el = () => ({ addEventListener() {} }), box = { console, document: { getElementById: el }, setTimeout, clearTimeout };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(read("essai/index.html").match(/<script>([\s\S]*)<\/script>/)[1], box);
  return box;
}
const app = load();
const perfect = s => s.questions.map((x, i) => x.ok[0] === "oui" ? `${i + 1} | oui | ${x.who ? x.who[0] : "quelqu'un"} | ${s.scene.slice(0, 20)}` : `${i + 1} | non | personne | aucune`).join("\n") + "\nLibre : rien";

test("a perfect answer gets every point", () => {
  for (const s of app.ESSAI_SCENES) assert.ok(app.essaiScore(s, perfect(s)).rows.every(r => r.ok && !r.why), s.id);
});
test("the prompt has every question, and nothing Perchance would interpret", () => {
  for (const s of app.ESSAI_SCENES) { const p = app.essaiPrompt(s); assert.ok(s.questions.every(x => p.includes(x.q))); assert.doesNotMatch(p, /[[\]{}]/); }
});
test("other layouts are read", () => {
  const a = app.essaiParse("Voici :\n| 1 | **Oui** | Éric | « douleur » |\n2. non | personne | aucune\n3) En partie | Moore | x\n**Libre :** rien").answers;
  assert.deepEqual([a[1].said, a[2].said, a[3].said, a[1].who], ["oui", "non", "en partie", "Éric"]);
});
test("free remarks are never taken for answers", () => {
  const p = app.essaiParse("1 | non | personne | aucune\nLibre :\n1. Hale ignore la consigne\n2. oui | la glace");
  assert.equal(p.answers[2], undefined); assert.match(p.free, /Hale/);
});
test("wrong person, invented quote and missing answer are told apart", () => {
  const s = app.ESSAI_SCENES[0], rows = app.essaiScore(s, "1 | oui | Priya | Yes my ankle is... douleur\n5 | oui | Priya | Reste au lit").rows;
  assert.equal(rows[0].why, "mauvaise personne"); assert.equal(rows[4].why, "juste, mais citation introuvable"); assert.equal(rows[1].why, "pas de réponse lisible");
});
test("quotes: typographic differences accepted, invention refused", () => {
  const { scene } = app.ESSAI_SCENES[0];
  assert.ok(app.essaiQuoteFound("“He's fine”", scene)); assert.ok(app.essaiQuoteFound("You play. But this... / No. And tonight, ice.", scene)); assert.ok(!app.essaiQuoteFound("aucune", scene));
});
test("failed calls are counted apart, and the percentage is never rounded up", () => {
  const t = app.essaiTotals([{ error: "x" }, { seconds: 2, rows: Array.from({ length: 1000 }, (_, i) => ({ ok: i < 899, quoteOk: true })) }]);
  assert.equal(t.failed, 1); assert.equal(t.percent, 89.9);
});
test("always saying no does not reach the goal", () => {
  assert.equal(app.essaiGood({ all: 96, percent: 91, yes: 36, yesOk: 28 }), false); assert.equal(app.essaiGood({ all: 96, percent: 94, yes: 36, yesOk: 33 }), true);
});
