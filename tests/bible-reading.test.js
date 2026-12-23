const test = require("node:test"), assert = require("node:assert");
const { loadApp } = require("./load-app.js");

const LIFE = "Horloge : mercredi 3 juin 2026, 14:00\nMétéo : pluie\nAujourd'hui : 18:00 cours\nTâches : Rendre le livre — échéance mercredi 3 juin 2026, 15:00 ; Appeler Léa\nArgent : 50 € ; salaire le 30\nCourses : lait ; pain";
const HERO = "Nom : Maya\n  Traits : Courageuse\n  Inventaire :\n    couteau\n  Besoins : Énergie 80% ; Satiété 40% ; Hygiène 70%\n  Statut : Ivre (jusqu'au mercredi 3 juin 2026, 15:00)";
const CAST = "Nom : Léa\n  Statut : actif\n  Relation / envie : amie";

// answers: one per AI call; an answer may be a function of the prompt.
function start({ tabs, story, answers = [], language = "fr" }) {
  const app = loadApp({ tabs, language });
  const el = () => ({ hidden: false, disabled: false, value: "", style: {} });
  Object.assign(app, {
    generatingBibleSection: {}, currentAutoBibleGeneration: {}, currentBibleCursors: {}, currentStoryId: 1, bibleUpdateEpoch: 0,
    storySoFarEl: { value: story }, notepadEditorEl: el(), storyBibleGenerateBtn: el(), storyBibleRegenBtn: el(), storyBibleDeleteBtn: el(), storyBibleStopBtn: el(),
    storyBibleLoader: el(), closeNotepadBtn: el(), notepadTabsSelectEl: el(), prompts: [], alerts: [], prompt: () => "",
    getBibleAutoUpdatePrompt: () => "create", console: { ...console, info() {}, warn() {} },
  });
  app.alert = m => app.alerts.push(m);
  app.ai = async ({ instruction, onChunk }) => {
    app.prompts.push(instruction);
    let a = answers.shift();
    if (typeof a === "function") a = await a(instruction);
    if (a === undefined) throw new Error("unexpected AI call");
    onChunk({ textChunk: typeof a === "string" ? a : JSON.stringify(a) });
    return { stopReason: "end" };
  };
  for (const t of Object.keys(tabs)) app.localStorage[app.getBibleAutoKey(t)] = "1";
  app.page = t => app.getNotebookDataForScope("bible").tabs.find(x => x.title === t).content;
  app.show = t => { app.currentStoryNotebookData.activeTabId = t; app.notepadEditorEl.value = app.page(t); };
  app.show(Object.keys(tabs)[0]);
  app.turn = async text => { app.storySoFarEl.value += (app.storySoFarEl.value ? "\n\n" : "") + text; app.readBibleAfterGeneration(); await app.bibleAutoUpdateChain; };
  return app;
}

test("only the reported pieces change, the app computes the time and what depends on it", async () => {
  const app = start({ tabs: { "<Life>": LIFE, "<Hero>": HERO }, story: "Maya boit une bière. Elle dépense 15 euros au marché, achète le pain et mange un sandwich.", answers: [{
    time: { minutes: 120, quote: "au marché" },
    needs: [{ name: "Satiété", change: 30, quote: "mange un sandwich" }],
    edits: [{ id: "L5", old: "50 €", new: "35 €", quote: "Elle dépense 15 euros" }, { id: "L6", old: "pain", new: "", quote: "achète le pain" }],
    adds: [{ page: "Hero", after: "H3", text: "ticket", quote: "au marché" }],
  }] });
  await app.turn("");
  assert.equal(app.page("<Life>"), "Horloge : mercredi 3 juin 2026, 16:00\nMétéo : pluie\nAujourd'hui : 18:00 cours\nTâches : Rendre le livre — échéance mercredi 3 juin 2026, 15:00 (en retard); Appeler Léa\nArgent : 35 € ; salaire le 30\nCourses : lait");
  assert.equal(app.page("<Hero>"), "Nom : Maya\n  Traits : Courageuse\n  Inventaire :\n    ticket\n    couteau\n  Besoins : Énergie 72%; Satiété 58%; Hygiène 66%\n  Statut : aucun");
  assert.equal(app.prompts.length, 1);
});
test("refused: no real quote, clock edits, unknown text, cut words, lost labels", async () => {
  const app = start({ tabs: { "<Life>": LIFE, "<Cast>": CAST }, story: "Maya traverse la place et salue Léa.", answers: [{
    time: { minutes: -30 },
    edits: [
      { id: "L1", old: "14:00", new: "09:00", quote: "Maya traverse la place" }, { id: "L5", old: "50 €", new: "5000 €", quote: "elle trouve un trésor caché ici" },
      { id: "L5", old: "0 €", new: "9 €", quote: "Maya traverse la place" }, { id: "L6", old: "beurre", new: "", quote: "Maya traverse la place" },
      { id: "C1", old: "Léa", new: "", quote: "salue Léa" }, { id: "Z9", old: "", new: "x", quote: "salue Léa" },
    ],
    adds: [
      { page: "Cast", text: "Nom : Léa\n  Statut : actif", quote: "salue Léa" }, { page: "Life", after: "L5", text: "Argent : 3 €", quote: "salue Léa" },
      { page: "Life", after: "L5", text: "Karma : 3", quote: "salue Léa" }, { page: "Life", after: "L1", text: "Horloge : lundi 1 juin 2026, 08:00", quote: "salue Léa" },
    ],
  }] });
  await app.turn("");
  assert.equal(app.page("<Life>"), LIFE);
  assert.equal(app.page("<Cast>"), CAST);
});
test("each passage is read once, with the player's action, and never counted from the context", async () => {
  const app = start({ tabs: { "<Life>": LIFE }, story: "", answers: [{ time: { minutes: 10 } }, { time: { minutes: 20 }, edits: [{ id: "L5", old: "50 €", new: "40 €", quote: "Maya paie dix euros" }] }] });
  await app.turn("Maya paie dix euros à la caisse.");
  await app.turn("> je rentre\n\nElle rentre chez elle.");
  assert.match(app.page("<Life>"), /14:30\n/);
  assert.match(app.page("<Life>"), /Argent : 50 €/, "the quote comes from the passage already read");
  const passage = app.prompts[1].match(/NOUVEAU PASSAGE[^\n]*\n"""([\s\S]*?)"""/)[1];
  assert.equal(passage, "> je rentre\n\nElle rentre chez elle.");
});
test("Refresh reads the same passage from the same state: nothing accumulates, player edits stay", async () => {
  const one = { time: { minutes: 60 }, edits: [{ id: "L2", old: "pluie", new: "orage", quote: "l'orage éclate" }] };
  const app = start({ tabs: { "<Life>": LIFE }, story: "Elle marche, l'orage éclate enfin.", answers: [one, one, { time: { minutes: 30 } }] });
  await app.turn("");
  const first = app.page("<Life>");
  app.show("<Life>"); await app.refreshBiblePage();
  assert.equal(app.page("<Life>"), first);
  app.notepadEditorEl.value = first.replace("lait", "beurre"); await app.refreshBiblePage();
  assert.equal(app.page("<Life>"), LIFE.replace("14:00", "14:30").replace("lait", "beurre"));
});
test("Refresh: cancelling, or an unusable answer, loses nothing", async () => {
  const app = start({ tabs: { "<Life>": LIFE }, story: "Une heure passe.", answers: [{ time: { minutes: 60 } }, "désolé", "encore désolé"] });
  await app.turn("");
  const text = app.page("<Life>") + "\nMon ajout : oui";
  app.show("<Life>"); app.notepadEditorEl.value = text;
  app.prompt = () => null; await app.refreshBiblePage();
  assert.equal(app.page("<Life>"), text);
  app.prompt = () => ""; await app.refreshBiblePage();
  assert.equal(app.page("<Life>"), text);
  assert.equal(app.alerts.length, 1);
  assert.equal(app.notepadEditorEl.value, text);
  assert.ok(app.lastBibleReading, "can be refreshed again");
});
test("the last reading survives saving and loading", async () => {
  const app = start({ tabs: { "<Life>": LIFE }, story: "Une heure passe.", answers: [{ time: { minutes: 60 } }, { time: { minutes: 45 } }] });
  await app.turn("");
  const saved = app.normalizeStoryData(JSON.parse(JSON.stringify({ storySoFar: app.storySoFarEl.value, bibleCursors: app.currentBibleCursors, bibleLastReading: app.lastBibleReading })));
  app.lastBibleReading = saved.bibleLastReading; app.currentBibleCursors = saved.bibleCursors;
  app.show("<Life>"); await app.refreshBiblePage();
  assert.match(app.page("<Life>"), /14:45/);
});
test("removing the end of the story cancels what was read from it, clock buttons included", async () => {
  const app = start({ tabs: { "<Life>": LIFE, "<Hero>": HERO }, story: "Début.", answers: [{ time: { minutes: 0 } }, { time: { minutes: 60 } }] });
  await app.turn("");
  await app.turn("Une heure passe.");
  app.show("<Life>"); app.advanceLifeClock(4);
  assert.match(app.page("<Life>"), /19:00/);
  app.undoBibleReadingBeyond(app.storySoFarEl.value, "Début.".length);
  assert.match(app.page("<Life>"), /18:00/);
  assert.match(app.page("<Hero>"), /Énergie 64%/);
  assert.equal(app.getNextBiblePassage(["<Life>"], app.storySoFarEl.value).passage, "Une heure passe.");
});
test("a story text removed while the AI reads it changes nothing", async () => {
  let app; app = start({ tabs: { "<Life>": LIFE }, story: "Une heure passe.", answers: [() => { app.undoLastBibleReading(); return { time: { minutes: 60 } }; }] });
  await app.turn("");
  assert.equal(app.page("<Life>"), LIFE);
});
test("what the player types while the AI reads is kept", async () => {
  let app; app = start({ tabs: { "<Life>": LIFE }, story: "Elle paie dix euros.", answers: [() => {
    app.getNotebookDataForScope("bible").tabs[0].content; app.currentStoryNotebookData.tabs[0].content = "Note : à moi\n" + LIFE;
    return { time: { minutes: 5 }, edits: [{ id: "L5", old: "50 €", new: "40 €", quote: "Elle paie dix euros" }] };
  }] });
  await app.turn("");
  assert.equal(app.page("<Life>"), "Note : à moi\n" + LIFE.replace("14:00", "14:05").replace("50 €", "40 €"));
});
test("a long backlog is read in several parts, none lost", async () => {
  const story = Array.from({ length: 60 }, (_, i) => `Paragraphe numéro ${i}. ` + "mot ".repeat(75)).join("\n\n");
  const app = start({ tabs: { "<Life>": LIFE }, story, answers: Array(9).fill({ time: { minutes: 10 } }) });
  app.setBibleCursorAt("<Life>", 0, story);
  await app.turn("Fin.");
  const read = app.prompts.map(p => p.match(/NOUVEAU PASSAGE[^\n]*\n"""([\s\S]*?)"""/)[1]).join("\n");
  for (let i = 0; i < 60; i++) assert.equal(read.split(`numéro ${i}.`).length, 2, "paragraph " + i);
  assert.equal(app.getNextBiblePassage(["<Life>"], app.storySoFarEl.value), null);
});
test("time: arrival hours, next day, sleep, unsupported jumps", () => {
  const app = loadApp(), now = new Date(2026, 5, 3, 14, 10), r = (t, p = "") => ({ ...app.resolveBibleElapsed(t, now, p) });
  assert.deepEqual(r({ end_time: "18:00" }), { minutes: 230, asleep: 0 });
  assert.deepEqual(r({ end_time: "14h" }), { minutes: 0, asleep: 0 });
  assert.deepEqual(r({ end_time: "07:00", asleep: 480 }), { minutes: 1010, asleep: 480 });
  assert.deepEqual(r({ end_time: "07:00", days: 1 }), { minutes: 1010, asleep: 0 });
  assert.deepEqual(r({ minutes: -5 }), {});
  assert.deepEqual(r({ minutes: 5000 }), {});
  assert.deepEqual(r({ minutes: 4320, quote: "Trois jours plus tard" }, "Trois jours plus tard, il pleut."), { minutes: 4320, asleep: 0 });
});
test("many short passages wear needs down as much as one long one", () => {
  const app = loadApp({ tabs: { "<Life>": LIFE, "<Hero>": HERO } }), data = app.getNotebookDataForScope("bible");
  for (let i = 0; i < 60; i++) app.moveBibleClock(data, 5, false);
  assert.match(data.tabs.find(t => t.title === "<Hero>").content, /Énergie 60%; Satiété 10%; Hygiène 60%/);
  assert.match(data.tabs.find(t => t.title === "<Life>").content, /19:00/);
});
test("a new person is added as a block; a new day rewrites Today", async () => {
  const app = start({ tabs: { "<Cast>": CAST, "<Life>": LIFE }, story: "Elle dort. Au matin, Karim, le boulanger, frappe.", answers: [{
    time: { end_time: "07:00", days: 1, asleep: 480 }, edits: [{ id: "L3", old: "18:00 cours", new: "09:00 travail" }],
    adds: [{ page: "Cast", after: "C3", text: "Nom : Karim\nStatut : actif\nRelation / envie : boulanger", quote: "Karim, le boulanger, frappe" }],
  }] });
  await app.turn("");
  assert.equal(app.page("<Cast>"), CAST + "\nNom : Karim\n  Statut : actif\n  Relation / envie : boulanger");
  assert.match(app.page("<Life>"), /jeudi 4 juin 2026, 07:00\n[\s\S]*Aujourd'hui : 09:00 travail\n/);
});
test("an English bible is read with an English prompt; the prompt is complete", async () => {
  const app = start({ language: "en", tabs: { "<Life>": "Clock: Wed 3 Jun 2026, 14:00\nMoney: 50 euros" }, story: "She pays ten euros.", answers: ["```json\n{\"time\":{\"minutes\":5},\"edits\":[{\"id\":\"L2\",\"old\":\"50 euros\",\"new\":\"40 euros\",\"quote\":\"She pays ten euros\"},]}\n```"] });
  await app.turn("");
  assert.equal(app.page("<Life>"), "Clock: Wed 3 Jun 2026, 14:05\nMoney: 40 euros");
  assert.match(app.prompts[0], /L2\| Money: 50 euros/);
  assert.doesNotMatch(app.prompts[0], /undefined|passage de/);
});
test("Generate writes an empty page once; Refresh right after can write it again; details do not leak", async () => {
  const app = start({ tabs: { "<Life>": "" }, story: "Il est midi.", answers: ["Horloge : mercredi 3 juin 2026, 12:00", "Horloge : mercredi 3 juin 2026, 12:05", { time: { minutes: 5 } }] });
  app.prompt = () => "le ménage";
  await app.generateBibleSection();
  assert.match(app.page("<Life>"), /12:00/);
  await app.refreshBiblePage();
  assert.match(app.page("<Life>"), /12:05/);
  assert.equal(app.bibleOptionalPrompt, "");
  await app.turn("Cinq minutes passent.");
  assert.match(app.page("<Life>"), /12:10/);
  assert.doesNotMatch(app.prompts[2], /ménage\s*$/m);
});
test("the story waits for the bible, then gives up on a late reading without corrupting it", async () => {
  const app = start({ tabs: { "<Life>": LIFE }, story: "Une heure passe.", answers: [() => new Promise(r => setTimeout(() => r({ time: { minutes: 60 } }), 60))] });
  app.readBibleAfterGeneration();
  await app.waitForBibleReading();
  assert.match(app.page("<Life>"), /15:00/);
  const late = start({ tabs: { "<Life>": LIFE }, story: "Une heure passe.", answers: [() => new Promise(r => setTimeout(() => r({ time: { minutes: 60 } }), 60))] });
  late.setTimeout = fn => setTimeout(fn, 5);
  late.readBibleAfterGeneration();
  await late.waitForBibleReading(); await late.bibleAutoUpdateChain;
  assert.equal(late.page("<Life>"), LIFE);
  assert.equal(late.getNextBiblePassage(["<Life>"], "Une heure passe.").passage, "Une heure passe.");
});
