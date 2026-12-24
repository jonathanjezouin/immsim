// v2.22.0: states of clothes, zones of the body, upkeep of the home, nothing "unknown" on screen, weekdays.
const { test } = require("node:test");
const assert = require("node:assert");
const { start } = require("./bible-app.js");
const T = Date.UTC(2024, 4, 12, 12), H = 3600000;
const el = () => ({ hidden: false, value: "", style: {}, textContent: "", innerHTML: "", contains: () => false, scrollTop: 0 });
const wear = (name, more = {}) => ({ key: name, name, kind: "clothes", registers: ["casual"], zones: ["chest"], quality: 2, ...more });

function open({ outfit = "Tenue portée : aucun", life = "Horloge : dimanche 12 mai 2024, 12:50\nMétéo : Inconnu\nAujourd'hui : Inconnu\nTâches : Répondre au père — échéance lundi 12 mai 2024, 23:59\nArgent : 1500€", answers = [], sim = {}, language = "fr" } = {}) {
  const app = start({ tabs: { "<Hero>": "Nom : Apolline\n  Lieu : bureau\n  Statut : Inconnu", "<World>": "Lieu : ville", "<Plot>": "En cours : rien", "<Cast>": "", "<Life>": life, "<Outfit>": outfit }, story: "", answers, language });
  app.simRng = () => 0.4;
  app.currentLifeSim = app.normalizeLifeSim({ on: true, started: true, eventAt: 9e15, wardrobe: true, scene: { register: "casual", eyes: 1 }, ...sim }, false);
  app.showStoryDriveNotice = () => {};
  for (const n of ["simHudEl", "simCardsEl", "simTextBtn", "notepadEditorCtn", "lifeHudEl", "lifeHudTextEl", "whatHappensNextEl", "difficultyModeEl", "fateStatusEl", "diceRollBtn", "generateBtn"]) app[n] = el();
  app.card = t => { app.show(t); app.renderSimCards(true); return app.simCardsEl.innerHTML; };
  return app;
}

test("nothing unknown on the Life page nor under the story", () => {
  const app = open(), html = app.card("<Life>");
  assert.doesNotMatch(html, /Inconnu/);
  assert.match(html, /Aujourd'hui<\/h4><div class="simNote">Rien de prévu/);
  app.updateLifeHud();
  assert.doesNotMatch(app.lifeHudTextEl.textContent, /Inconnu|statut/);
  assert.match(app.lifeHudTextEl.textContent, /1500€/);
});

test("a missing weather is asked for and accepted without a quote; the weekday follows the date", async () => {
  const app = open({ answers: [a => {
    assert.match(a, /MÉTÉO MANQUANTE/);
    assert.match(a, /dimanche 12 mai, lundi 13 mai/);
    return { time: { minutes: 5 }, edits: [{ id: "L2", old: "", new: "douce, ciel voilé", quote: "" }, { id: "L3", old: "", new: "14:00 cours", quote: "" }] };
  }] });
  await app.turn("Apolline attend.");
  assert.match(app.page("<Life>"), /Météo : douce, ciel voilé\nAujourd'hui : Inconnu\nTâches : Répondre au père — échéance dimanche 12 mai 2024, 23:59/, app.page("<Life>"));
});

test("weekdays: corrected in both languages, the rest untouched", () => {
  const f = open().BibleLang.fixWeekdays;
  assert.equal(f("échéance lundi 12 mai 2024, 23:59"), "échéance dimanche 12 mai 2024, 23:59");
  assert.equal(f("due Mon 12 May 2024, 23:59"), "due Sun 12 May 2024, 23:59");
  assert.equal(f("Monday 12 May 2024"), "Sunday 12 May 2024");
  for (const same of ["Horloge : dimanche 12 mai 2024, 12:50", "lundi 12 mai, 14:00", "les 12 mai 2024", "lundi-vendredi 09:00", "lundi 31 février 2024"]) assert.equal(f(same), same);
});

test("clothes: no overall state, the spoiled piece is named, comfort apart from looks", async () => {
  const app = open({ outfit: "Tenue portée :\n  Chemise : froissée\n  Jean slim : propre\n  État : défraîchi\n  Inventaire :\n    iPhone : propre\n  Rangé : aucun", answers: [{ time: { minutes: 5 } }],
    sim: { things: [wear("Chemise"), wear("Jean slim", { zones: ["legs", "hips"], comfort: -1, pockets: false }), { key: "iphone", kind: "object", bulk: 0 }] } });
  const html = app.card("<Outfit>");
  assert.doesNotMatch(html, /État général|défraîchi|Sur soi/);
  assert.match(html, /Moins soigné<\/span> Chemise \(froissée\)/);
  assert.match(html, /<h4>Confort<\/h4><div class="simLine"><b>Un peu gênant[^]*Désagréable<\/span> Jean slim/);
  assert.match(html, /Poche · Jean slim<\/h4>[^]*iPhone/, "a jean has pockets whatever its sheet says");
  assert.match(html, /Liberté de mouvement/);
  await app.turn("Apolline attend.");
  assert.doesNotMatch(app.page("<Outfit>"), /État/);
  assert.match(app.page("<Outfit>"), /Chemise : froissée\n {2}Jean slim : propre\n {2}Inventaire/);
  assert.doesNotMatch(app.prompts[0], /défraîchi[^]*en pause|EN PAUSE[^\n]*État/);
});

test("marks: zones in French, older ones translated, never doubled", () => {
  const app = open({ sim: { marks: [{ name: "trait de crayon noir", zone: "eyes", at: T, kind: "makeup" }, { name: "cheveux blonds", zone: "head", at: T, kind: "hair" }, { name: "rose", zone: "right hand", at: T, kind: "tattoo" }] } }), sim = app.getLifeSim();
  assert.deepEqual([...sim.marks.map(m => m.zone)], ["yeux", "tête", "main droite"]);
  app.adoptSimMarks(sim, "trait de crayon noir (eyes) ; rose (right hand, frais, à protéger)", T);
  assert.equal(sim.marks.length, 3);
  assert.equal(app.simZoneText("left arm and lower back"), "bras gauche et bas du dos");
  assert.equal(app.simZoneText("nuque"), "nuque");
  const html = app.renderSimBody(sim, T, false);
  assert.match(html, /crayon noir <i>yeux/);
  assert.match(html, /cheveux blonds <i><\/i>/);
  assert.equal(open({ language: "en" }).simZoneText("left arm"), "left arm");
});

test("home: a poor upkeep is explained and weighs only while one is there", () => {
  const place = { id: "m1", name: "Colocation", kind: "home", home: true, comfort: 2, upkeep: 40 };
  const app = open({ sim: { at: "m1", mood: 60, places: [place] } }), sim = app.getLifeSim(), html = app.card("<World>");
  assert.match(html, /Entretien<\/span> fatigué/);
  assert.match(html, /Confort<\/span> faible <i>\(correct, −1 à cause de l'entretien\)/);
  assert.match(html, /pèse sur ton moral/);
  app.simAdvancePlaces(sim, T, 8 * 60, 0);
  assert.match(app.getSimTopCauses(sim, T + 8 * H)[0].w, /mal entretenu : Colocation/);
  const drop = up => { const a = open({ sim: { at: "m1", mood: 60, places: [{ ...place, upkeep: up }] } }), s = a.getLifeSim(); a.simAdvancePlaces(s, T, 480, 0); return 60 - s.mood; };
  assert.ok(drop(5) > 2 * drop(40) && drop(40) > 0.8 && drop(5) < 5 && drop(60) === 0);
  sim.at = ""; sim.causes = [];
  app.simAdvancePlaces(sim, T, 480, 0);
  assert.equal(sim.causes.length, 0);
});
