const test = require("node:test"), assert = require("node:assert");
const { loadApp } = require("./load-app.js");
const { start, LIFE, HERO, CAST } = require("./bible-app.js");
const own = app => app.getBibleTrackers().filter(t => !t.base).map(t => [t.page, t.name, t.type]);

test("an older story: labels written by the player join the list, pages are untouched", () => {
  const life = LIFE + "\nLoyer : 600 euros\nPropreté : 80%", hero = HERO + "\n  Cuisine : 2\n  Magie :\n    Feu : apprenti";
  const app = start({ tabs: { "<Life>": life, "<Hero>": hero, "<Cast>": CAST + "\n  Affection : 60%", "<World>": "Lieu : Bar\nAuberge : sombre" }, story: "" });
  app.currentBibleTrackers = app.normalizeBibleTrackers(undefined);
  app.syncBibleTrackersFromPages();
  assert.equal(JSON.stringify(own(app)), JSON.stringify([["<Life>", "Courses", "list"], ["<Life>", "Loyer", "amount"], ["<Life>", "Propreté", "gauge"], ["<Hero>", "Inventaire", "list"], ["<Hero>", "Cuisine", "level"], ["<Hero>", "Magie", "list"], ["<Cast>", "Affection", "gauge"]]));
  assert.equal(app.page("<Life>"), life);
  assert.equal(app.page("<Hero>"), hero);
});
test("numbers: the app computes differences", () => {
  const app = loadApp(), T = (type, base) => ({ type, name: "Truc", base }), c = (type, value, name, change, base) => app.changeTrackedNumber(T(type, base), "Truc", value, name, change);
  assert.equal(c("amount", "50 € ; salaire 1 800 € le 30", "", -15, true), "35 € ; salaire 1 800 € le 30");
  assert.equal(c("amount", "1 250,50 €", "", 0.75), "1 251,25 €");
  assert.equal(c("amount", "980 €", "", 50), "1030 €");
  assert.equal(c("amount", "20 €", "", -50, true), "-30 €");
  assert.equal(c("amount", "-30 €", "", 50, true), "20 €");
  assert.equal(c("amount", "3 potions", "", -5), "0 potions");
  assert.equal(c("amount", "Or 120 ; Argent 40", "argent", 5), "Or 120 ; Argent 45");
  assert.equal(c("amount", "Or 120 ; Argent 40", "", 5), null, "ambiguous");
  assert.equal(c("level", "Cuisine 2 ; Épée 4", "epee", 3), "Cuisine 2 ; Épée 5", "one level at a time");
  assert.equal(c("level", "Cuisine 2", "Français", 1), "Cuisine 2; Français 1");
  assert.equal(c("level", "aucun", "Français", 1), "Français 1");
  assert.equal(c("level", "0", "Truc", 1), "1");
  assert.equal(c("level", "4/10", "", -1), "3/10");
  assert.equal(c("gauge", "90%", "", 40), "100%");
  assert.equal(c("gauge", "Mana 90% ; Foi 10%", "Foi", -40), "Mana 90% ; Foi 0%");
  assert.equal(c("gauge", "élevé", "", 10), null);
  assert.equal(app.formatPieceNumber({ decimals: 0, group: " " }, 12000), "12 000");
});
test("what is followed changes, what is paused or unknown does not", async () => {
  const app = start({ tabs: { "<Life>": LIFE, "<Hero>": HERO + "\n  Compétences : Cuisine 2" }, story: "Elle paie dix euros, achète le pain et réussit enfin un vrai soufflé.", answers: [{
    time: { minutes: 60 },
    changes: [{ id: "L5", change: -10, quote: "Elle paie dix euros" }, { id: "H7", name: "Cuisine", change: 1, quote: "réussit enfin un vrai soufflé" }, { id: "H7", name: "Pâtisserie", change: 1, quote: "un vrai soufflé" }],
    edits: [{ id: "L6", old: "pain", new: "", quote: "achète le pain" }, { id: "H7", old: "2", new: "9", quote: "un vrai soufflé" }, { id: "L2", old: "pluie", new: "soleil", quote: "achète le pain" }],
    adds: [{ page: "Life", after: "L6", text: "Karma : 3", quote: "achète le pain" }, { page: "Hero", after: "H3", text: "pain", quote: "achète le pain" }],
  }] });
  app.findBibleTracker("<Life>", "Météo").on = false;
  app.syncBibleTrackersFromPages();
  app.findBibleTracker("<Hero>", "Inventaire").on = false;
  app.findBibleTracker("<Hero>", "Besoins").on = false;
  await app.turn("");
  assert.equal(app.page("<Life>"), LIFE.replace("14:00", "15:00").replace("50 €", "40 €").replace(" ; pain", "").replace("2026, 15:00 ;", "2026, 15:00 (en retard);"));
  assert.equal(app.page("<Hero>"), HERO.replace(/Statut.*/, "Statut : aucun") + "\n  Compétences : Cuisine 3; Pâtisserie 1");
  assert.match(app.prompts[0], /EN PAUSE[^\n]*Météo/);
  assert.match(app.prompts[0], /Compétences : \(niveau/);
  assert.doesNotMatch(app.prompts[0], /Inventaire : \(|undefined/);
});
test("a request in plain words fills the list and the pages", async () => {
  const app = start({ tabs: { "<Life>": LIFE, "<Hero>": HERO, "<Cast>": CAST + "\nNom : Karim\n  Statut : actif", "<Outfit>": "" }, story: "x", answers: ["bof", {
    add: [{ name: "Ménage", page: "Life", type: "list", start: "vaisselle", rule: "tâches faites ou à faire" }, { name: "Propreté", page: "Life", type: "gauge", start: "80", per_day: -24 },
      { name: "Compétences", page: "Hero", type: "level", start: "Cuisine 2" }, { name: "Affection", page: "Cast", type: "gauge" }, { name: "Style", page: "Outfit", type: "text" }, { name: "Argent", page: "Life", type: "amount" }, { name: "Horloge", page: "Life", type: "text" }],
    pause: ["Météo (Life, text)"],
  }] });
  app.bibleTrackersDraft = "suis le ménage";
  await app.requestTrackersFromModal();
  assert.equal(app.page("<Life>"), LIFE, "nothing without the player's agreement");
  assert.match(app.bibleTrackersBodyEl.innerHTML, /À valider[^]*Ménage/);
  app.answerTrackerSuggestions(app.getTrackerSuggestions().pending.map((p, i) => i), true);
  assert.equal(app.page("<Life>"), LIFE + "\nMénage : vaisselle\nPropreté : 80%");
  assert.equal(app.page("<Hero>"), HERO + "\n  Compétences : Cuisine 2");
  assert.equal(app.page("<Cast>"), CAST + "\n  Affection : 50%\nNom : Karim\n  Statut : actif\n  Affection : 50%");
  assert.equal(app.page("<Outfit>"), "", "an empty page can still be generated");
  assert.match(app.bibleSectionFormat("<Outfit>"), /Style : \(texte court\)/);
  assert.equal(app.isBibleTracked("<Life>", "Weather"), false);
  assert.equal(app.getBibleTrackers().filter(t => /Argent|Money|Horloge/.test(t.name)).length, 1);
  assert.match(app.bibleTrackersBodyEl.innerHTML, /En pause : Météo/);
  // The gauge follows the clock, in small steps too.
  for (let i = 0; i < 24; i++) app.moveBibleClock({ tabs: app.currentStoryNotebookData.tabs }, 30, false);
  assert.match(app.page("<Life>"), /Propreté : 68%/);
});
test("what acts on mood becomes a need or a rule, corrected then accepted", async () => {
  const app = start({ tabs: { "<Life>": LIFE, "<Hero>": HERO, "<Cast>": CAST }, story: "x", answers: [{
    needs: [{ name: "Nicotine", trait: "fumeuse", hours: 5, refill: "dose", act: "fumer une cigarette", malus: 4 }], moods: [{ name: "Le café te calme", act: "boire un café", points: 4, hours: 3 }, { name: "Le bruit", points: -99, hours: 2 }] }] });
  app.showStoryDriveNotice = () => {};
  app.bibleTrackersDraft = "je fume, le café me calme";
  await app.requestTrackersFromModal();
  const box = app.getTrackerSuggestions(), html = app.bibleTrackersBodyEl.innerHTML, sim = app.getLifeSim();
  assert.match(html, /Nicotine[^]*Trait et besoin · fumeuse[^]*Se vide en[^]*Le café te calme[^]*Règle de moral/);
  assert.equal(JSON.stringify(box.pending.map(p => [p.hours, p.malus ?? p.points])), "[[6,3],[3,3],[3,-10]]", "back to the closed lists");
  assert.equal(sim.needs.length + sim.rules.length, 0);
  app.setMoodProposal(0, "malus", "8");
  app.answerTrackerSuggestions([0, 1], true);
  assert.equal(JSON.stringify([sim.needs[0].name, sim.needs[0].hours, sim.needs[0].bad, sim.needs[0].worse]), '["Nicotine",6,8,20]');
  assert.equal(JSON.stringify([sim.rules[0].name, sim.rules[0].d, sim.rules[0].h]), '["Le café te calme",3,3]');
  assert.match(app.page("<Hero>"), /Traits : fumeuse/);
  app.answerTrackerSuggestions([0], false);
  assert.equal(sim.rules.length, 1);
});
test("a new person gets the followed lines; removing a tracker removes its lines only", async () => {
  const app = start({ tabs: { "<Cast>": CAST, "<Life>": LIFE }, story: "Karim entre.", answers: [{ time: { minutes: 0 }, adds: [{ page: "Cast", text: "Nom : Karim\n  Statut : actif\n  Karma : 3", quote: "Karim entre" }] }] });
  const t = app.addBibleTracker({ name: "Affection", page: "<Cast>", type: "gauge", start: "20" });
  await app.turn("");
  assert.equal(app.page("<Cast>"), CAST + "\n  Affection : 20%\nNom : Karim\n  Statut : actif\n  Affection : 20%");
  app.removeBibleTracker(t);
  assert.equal(app.page("<Cast>"), CAST + "\nNom : Karim\n  Statut : actif");
  app.removeBibleTracker(app.addBibleTracker({ name: "Courses", page: "<Life>" }));
  assert.equal(app.page("<Life>"), LIFE.replace(/\nCourses.*/, ""));
});
test("the list is saved with the story and complete whatever was saved", () => {
  const app = start({ tabs: { "<Life>": LIFE }, story: "" });
  app.addBibleTracker({ name: "Mana [x]", page: "<Hero>", type: "gauge", perDay: 100, rule: "sorts" });
  app.findBibleTracker("<Life>", "Money").on = false;
  const back = app.normalizeStoryData(JSON.parse(JSON.stringify({ bibleTrackers: app.getBibleTrackers() }))).bibleTrackers;
  assert.deepEqual(JSON.stringify(back), JSON.stringify(app.getBibleTrackers()));
  assert.equal(app.normalizeBibleTrackers([{ page: "<X>" }, null, 3]).length, app.getBibleTrackers().length - 1);
});
test("a generated page receives the followed lines", async () => {
  const app = start({ tabs: { "<Life>": "" }, story: "Midi.", answers: ["Horloge : mercredi 3 juin 2026, 12:00"] });
  app.addBibleTracker({ name: "Ménage", page: "<Life>", type: "list" });
  await app.generateBibleSection();
  assert.equal(app.page("<Life>"), "Horloge : mercredi 3 juin 2026, 12:00\nMénage : aucun");
});
test("a line belongs to its label, or to the title it is listed under", () => {
  const app = loadApp(), of = (text, line) => { const t = text.split("\n"); return app.getLineTracker("<Plot>", t, t.indexOf(line)).tracker?.name; };
  const flat = "Terminé :\n- vol\n- fuite\nEn cours :\n- la lettre", nested = "Terminé : vol\n  En cours :\n    la lettre";
  assert.equal(of(flat, "- fuite"), "Done"); assert.equal(of(flat, "- la lettre"), "Open"); assert.equal(of(nested, "    la lettre"), "Open");
});
