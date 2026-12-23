// What is sent to the AI: shortened copies, nothing lost on the pages.
const { test } = require("node:test");
const assert = require("node:assert");
const { start, LIFE } = require("./bible-app.js");
const NAMES = ["Karim", "Léa", "Nadia", "Paul", "Inès", "Hugo"], ROLES = ["boxeur", "infirmière", "livreuse", "patron", "voisine", "petit frère"];
const person = (n, i) => `Nom : ${n}\n  Statut : actif ; ${ROLES[i]}\n  Apparence : manteau numéro ${i}\n  Relation / envie : souhait numéro ${i}`;
const CAST = NAMES.map(person).join("\n");
const DONE = "Terminé : " + Array.from({ length: 25 }, (_, i) => "fait" + (i + 1)).join(" ; ") + "\nEn cours : la dette";
const OUTFIT = "Tenue portée :\n  Jean : usé\n  Rangé :\n" + Array.from({ length: 8 }, (_, i) => `    Pull${i} : ${i ? "propre" : "déchiré"} (${i % 2 ? "placard" : "panier à linge"})`).join("\n");
const make = (story, answers = [], tabs = {}) => start({ tabs: { "<Hero>": "Nom : Maya\n  Lieu : port", "<Cast>": CAST, "<Outfit>": OUTFIT, "<World>": "Lieu : port", "<Plot>": DONE, "<Life>": LIFE, ...tabs }, story, answers });

test("pages in a prompt: absent people on one line, old events and stored things shortened, pages untouched", () => {
  const app = make("Maya salue Karim. Son frère arrive."), before = JSON.stringify(app.currentStoryNotebookData), text = app.getCombinedStoryBibleText();
  assert.match(text, /manteau numéro 0/);
  assert.match(text, /manteau numéro 5/, "known by his role");
  assert.doesNotMatch(text, /manteau numéro [1-4]/);
  for (const n of NAMES) assert.ok(text.includes(n), n);
  assert.match(text, /Nom : Paul — actif ; patron ; souhait numéro 3/);
  assert.match(text, /Terminé : \(… 15 plus anciens\) ; fait16 ;/);
  assert.match(text, /Rangé : \[panier à linge\] Pull0 \(déchiré\), Pull2, Pull4, Pull6 ; \[placard\] Pull1/);
  assert.match(app.getCombinedStoryBibleText(false, { action: "je cherche Paul" }), /manteau numéro 3/);
  assert.equal(JSON.stringify(app.currentStoryNotebookData), before);
  assert.match(make("").getCombinedStoryBibleText(), /manteau numéro 4/, "no story yet: everything");
});
test("events and people written line by line; a small cast stays whole", () => {
  const app = make("Karim rit.", [], { "<Plot>": "Terminé :\n" + Array.from({ length: 12 }, (_, i) => `  - fait${i + 1}\n    suite${i + 1}`).join("\n") + "\nEn cours : la dette", "<Cast>": NAMES.slice(0, 4).map(person).join("\n") });
  const text = app.getCombinedStoryBibleText();
  assert.match(text, /Terminé : \(… 2 plus anciens\)\n {2}- fait3\n {4}suite3/);
  assert.doesNotMatch(text, /suite2\n/);
  assert.match(text, /manteau numéro 3/);
});
test("a long bible: every page reaches the fate judge", async () => {
  const app = make("Karim attend.", [JSON.stringify({ needsRoll: false, autoOutcome: "success", reason: "ok" })], { "<World>": "Lieu : port\n" + "Règles : pas de magie ici\n".repeat(600), "<Life>": LIFE });
  for (const n of ["difficultyModeEl", "fateStatusEl", "diceRollBtn", "generateBtn", "whatHappensNextEl"]) app[n] = { value: "", style: {}, innerHTML: "" };
  await app.evaluateFateForAction("je pars");
  assert.match(app.prompts[0], /En cours : la dette/);
  assert.match(app.prompts[0], /Argent : 50 €/);
  assert.ok(app.prompts[0].length < 16000, String(app.prompts[0].length));
});
test("reading: absent lines are not sent, ids stay right, player's trackers keep their model", async () => {
  const app = make("", [a => {
    assert.match(a, /C1\| Nom : Karim/); assert.match(a, /C3\| .*manteau numéro 0/);
    assert.match(a, /C13\| Nom : Paul\nC14\| {3}Statut/); assert.doesNotMatch(a, /C15\|/);
    assert.match(a, /tu ne vois que le nom et le statut/);
    assert.match(a, /C21\| Nom : Hugo\nC22.*\nC23/, "his role is in the passage");
    assert.doesNotMatch(a, /Horloge : \(toujours/); assert.match(a, /Emploi du temps : \(/);
    return { time: { minutes: 5 }, edits: [{ id: "C23", old: "numéro 5", new: "rouge", quote: "le frère de Maya" }], adds: [{ page: "Cast", after: "C14", text: "Nom : Zoé\n  Statut : actif", quote: "Zoé" }] };
  }]);
  await app.turn("Karim et Zoé suivent le frère de Maya.");
  const cast = app.page("<Cast>");
  assert.match(cast, /Apparence : manteau rouge/);
  assert.ok(cast.startsWith(CAST.replace("manteau numéro 5", "manteau rouge") + "\nNom : Zoé"), cast);
});
test("someone new, something new", () => {
  const app = make("x");
  for (const [t, v] of [["Karim sourit. Il s'assoit. Demain, Léa viendra.", false], ["Nora entre.", true], ["Le docteur Vasseur parle à Karim.", true]]) assert.equal(app.mayBringSomeoneNew(t), v, t);
  for (const [t, v] of [["Karim sourit et s'assoit.", false], ["Elle achète un pull.", true], ["He hands her a key.", true]]) assert.equal(app.mayBringNewThing(t), v, t);
});
test("objects: the kept answer follows the page and cannot be spoiled", () => {
  const app = make("x");
  app.getBibleItems()[0].name = "autre";
  assert.equal(app.getBibleItems()[0].name, "Jean");
  app.currentStoryNotebookData.tabs.find(t => t.title === "<Outfit>").content = "Tenue portée :\n  Robe : neuve";
  assert.deepEqual([...app.getBibleItems().map(i => i.name)], ["Robe"]);
});
test("summaries: the rest of the prompt counts, the end of the story is left alone", async () => {
  const run = async (limit, paragraphs) => {
    const app = make(Array.from({ length: paragraphs }, (_, i) => `Paragraphe ${i} ` + "mot ".repeat(75)).join("\n\n")), calls = [];
    app.sharedInstructionPrefixFr = { get evaluateItem() { assert.equal(app.processedStorySoFarText, "-"); return "r".repeat(20000); } };
    app.summaryPromptInstructionFr = { evaluateItem: "résume" };
    app.ai = o => o.getMetaObject ? { countTokens: t => Math.ceil(t.length / 4), idealMaxContextTokens: limit } : (calls.push(o), Promise.resolve({ generatedText: "Tout va bien au port.", stopReason: "end" }));
    app.injectSummariesAndComputeNextSummariesInBackgroundIfNeeded();
    await new Promise(r => setTimeout(r, 20));
    app.injectSummariesAndComputeNextSummariesInBackgroundIfNeeded();
    return { calls, text: app.storySoFarEl.value };
  };
  assert.equal((await run(32000, 60)).calls.length, 0, "enough room");
  const tight = await run(10000, 60); // 4 800 tokens of story + 5 900 of the rest
  assert.ok(tight.calls.length >= 1);
  assert.match(tight.text, /SUMMARY\^1: Tout va bien/);
  const short = await run(1000, 13);
  assert.ok(!short.text.split("\n\n").slice(-10).some(p => /SUMMARY/.test(p)));
});
