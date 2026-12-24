// Mind and Body cards, hands, pockets and bags.
const { test } = require("node:test");
const assert = require("node:assert");
const { start } = require("./bible-app.js");
const J = JSON.stringify, T = Date.UTC(2026, 5, 3, 12);
const el = () => ({ hidden: false, value: "", style: {}, textContent: "", innerHTML: "", contains: () => false, scrollTop: 0 });
const thing = (name, kind, bulk = 0, more = {}) => ({ key: name, kind, bulk, registers: ["casual"], ...more });
const THINGS = [thing("Jean", "clothes"), thing("Robe", "clothes"), thing("Sac à dos", "bag", 1), thing("Clés", "object"), thing("Livre", "object", 1), thing("Vélo", "object", 3), thing("Couteau", "object", 1)];
const PAGE = "Tenue portée :\n  Jean : usé\n  Sac à dos : vert\n  État : propre\n  Inventaire :\n    Clés : rouillées\n    Livre : neuf\n    Vélo\n    Couteau : émoussé (ceinture)\n  Rangé :\n    Robe : propre (placard)";

function startSim({ hero = "Nom : Maya\n  Âge / apparence : 28 ans, brune\n  Lieu : gare\n  Statut : enrhumée\n  Humeur : inquiète", outfit = PAGE, answers = [], sim = {}, story = "", language = "fr" } = {}) {
  const app = start({ tabs: { "<Hero>": hero, "<World>": "Lieu : port", "<Plot>": "En cours : le vol", "<Cast>": "", "<Life>": "Horloge : mercredi 3 juin 2026, 14:00\nArgent : 50 €", "<Outfit>": outfit }, story, answers, language });
  app.simRng = () => 0.4;
  app.currentLifeSim = app.normalizeLifeSim({ on: true, started: true, eventAt: 9e15, things: THINGS, scene: { register: "casual", eyes: 1 }, ...sim }, false);
  app.notices = [];
  app.showStoryDriveNotice = t => app.notices.push(t);
  for (const n of ["whatHappensNextEl", "difficultyModeEl", "fateStatusEl", "diceRollBtn", "generateBtn", "storyWritingLengthEl", "simHudEl", "simCardsEl", "simTextBtn", "notepadEditorCtn"]) app[n] = el();
  app.data = () => app.getNotebookDataForScope("bible");
  app.where = () => Object.fromEntries(app.getSimCarried(app.getLifeSim(), app.data()).map(i => [i.name, i.where + (i.inside ? ":" + i.inside : "")]));
  app.card = t => { app.show(t); app.renderSimCards(true); return app.simCardsEl.innerHTML; };
  return app;
}
const scene = more => ({ register: "casual", eyes: 1, ...more });

test("identity: shown on both cards however the page is written", () => {
  const rest = "\n  Lieu : gare\n  Statut : enrhumée";
  for (const hero of ["Nom : Maya\n  Âge / apparence : 28 ans", "Maya\n  Âge / apparence : 28 ans", "**Nom :** Maya\n  **Âge :** 28 ans", "Nom :\n  Âge / apparence : 28 ans", "  Âge / apparence : 28 ans", "Nom : Inconnu\n  Apparence : 28 ans"]) {
    const app = startSim({ hero: hero + rest });
    for (const t of ["<Hero>", "<Outfit>"]) {
      const html = app.card(t);
      assert.match(html.slice(0, 400), /28 ans[^]*gare[^]*enrhumée/, hero + t);
      assert.match(html, hero.includes("Maya") ? /<h3>Maya/ : /<h3>Nom encore inconnu/, hero);
      assert.equal(html.split("28 ans").length, 2, "once");
    }
  }
});

test("a page created without a name gets its line", async () => {
  const run = async text => { const app = startSim({ hero: "", outfit: PAGE, answers: ["=== HÉROS ===\n" + text, { time: { minutes: 5 } }] }); await app.turn("Maya attend."); return app.page("<Hero>"); };
  assert.match(await run("**Maya**\n  Lieu : gare"), /^Nom : Maya\n/);
  assert.match(await run("  Âge / apparence : 28 ans"), /^Nom : Inconnu\n {2}Âge/);
});

test("mind and body: each thing on its card", () => {
  const app = startSim({ sim: { needs: [{ id: "sang", name: "Sang", hours: 24, refill: "dose", dose: 50, act: "boire" }], marks: [{ name: "serpent", at: T }] } });
  const mind = app.card("<Hero>"), body = app.card("<Outfit>");
  assert.match(body, /Couteau <i>émoussé<\/i>/);
  assert.match(mind, /Moral <span[^]*\/100[^]*inquiète[^]*Base[^]*Ta marge pour un effort[^]*Comment marche le moral[^]*Tes règles de moral[^]*Besoins[^]*Sang[^]*Bas dans[^]*Aspirations[^]*Traits[^]*Compétences[^]*Projets/);
  assert.doesNotMatch(mind, /serpent|Porté|Silhouette|Volonté|Équilibre|Plénitude/);
  assert.match(body, /Position[^]*Silhouette[^]*serpent[^]*Porté[^]*En main[^]*Mains libres[^]*Poche · Jean[^]*Clés[^]*Sac à dos<\/h4>[^]*Livre[^]*Ceinture<\/h4>[^]*Couteau[^]*À côté de toi[^]*Vélo[^]*<details[^>]*><summary><b class="simBlock">Ailleurs[^]*1 objet[^]*Placard/);
  assert.match(body, /<h3>Sur toi<\/h3><section><h4>Porté/);
  assert.doesNotMatch(body, /État général|Sur soi/);
  assert.doesNotMatch(body, /Argent/);
  assert.match(app.card("<Life>"), /<small>Argent<\/small><b class="">50 €/);
  app.renderSimHud();
  assert.equal(app.simHudEl.innerHTML.match(/<button/g).length, 2, "mood and position; a need only when it lacks");
  assert.doesNotMatch(app.simHudEl.innerHTML, /Sang/);
  app.setSimPosture("lying");
  assert.equal(app.getLifeSim().scene.posture, "lying");
  assert.match(app.simHudEl.innerHTML, /allongé/);
});

test("where things are: hand, pocket, bag, body; impossible places are corrected", () => {
  let app = startSim();
  assert.equal(J(app.where()), J({ Clés: "pocket:Jean", Livre: "bag:Sac à dos", Vélo: "near", Couteau: "body:ceinture" }));
  app = startSim({ sim: { scene: scene({ hands: 1, holding: "un vieux livre" }) } });
  assert.equal(app.where().Livre, "hand");
  app = startSim({ outfit: PAGE.replace("Livre : neuf", "Livre : neuf (poche du jean)").replace("Clés : rouillées", "Clés : rouillées (main)").replace("  Jean : usé\n", "") });
  assert.equal(J(app.where()), J({ Clés: "bag:Sac à dos", Livre: "bag:Sac à dos", Vélo: "near", Couteau: "body:ceinture" }), "no pocket, empty hands");
  app = startSim({ outfit: PAGE.replace("  Sac à dos : vert\n", "").replace("Livre : neuf", "Livre : neuf (sac à dos)") });
  assert.equal(app.where().Livre, "hand", "no bag any more");
  assert.equal(startSim({ outfit: "Tenue portée :\n  Jean\n  Inventaire : clés ; pain" }).where().pain, "near");
});

test("reading: from the bag to the pocket; a bag put down keeps its content, taken back brings it", async () => {
  const at = near => ({ scene: scene(), near, reached: near });
  const app = startSim({ answers: [
    a => { assert.match(a, /INVENTAIRE = ce que/); assert.match(a, /dans : Sac à dos → Livre/); return { time: { minutes: 1 }, moves: [{ id: "O6", to: "O5", place: "sac à dos", quote: "glisse ses clés dans son sac" }], sim: at([]) }; },
    { time: { minutes: 1 }, moves: [{ id: "O3", to: "O9", place: "vestiaire", quote: "laisse son sac au vestiaire" }], sim: at([]) },
    a => { assert.match(a, /parmi : vestiaire ; placard\./, "a bag is not a storage place"); return { time: { minutes: 1 }, moves: [{ id: "O" + (app.page("<Outfit>").split("\n").findIndex(l => /Sac à dos :/.test(l)) + 1), to: "O1", quote: "reprend son sac" }], sim: at(["vestiaire"]) }; }] });
  await app.turn("Maya glisse ses clés dans son sac.");
  assert.match(app.page("<Outfit>"), /Clés : rouillées \(sac à dos\)/);
  const before = app.page("<Outfit>");
  await app.turn("Maya laisse son sac au vestiaire.");
  const page = app.page("<Outfit>"), stored = page.slice(page.indexOf("Rangé"));
  assert.match(stored, /Sac à dos : vert \(vestiaire\)/);
  assert.match(stored, /Clés : rouillées \(Sac à dos\)/);
  assert.match(stored, /Livre : neuf \(Sac à dos\)/);
  assert.equal(J(Object.keys(app.where())), J(["Vélo", "Couteau"]));
  assert.match(app.getSimFreeVerdict(app.getLifeSim(), { missing: "livre" }, app.data(), T).blocked, /Pas ici : Livre/);
  app.undoLastBibleReading();
  assert.equal(app.page("<Outfit>"), before, "undone as a whole");
  app.setNotebookDataForScope("bible", { tabs: app.data().tabs.map(t => t.title === "<Outfit>" ? { ...t, content: page } : t) });
  app.show("<Outfit>");
  await app.turn("Maya reprend son sac.");
  assert.equal(app.where().Livre, "bag:Sac à dos");
  assert.equal(app.where()["Clés"], "bag:Sac à dos");
});

test("by hand: the place is written, the hands follow", () => {
  const app = startSim({ sim: { scene: scene({ hands: 1, holding: "la rampe" }) } }), s = () => app.getLifeSim().scene;
  app.show("<Outfit>");
  app.moveSimCarried("livre", "hand");
  assert.equal(app.where().Livre, "hand");
  assert.equal(s().hands, 2);
  app.moveSimCarried("cles", "hand");
  assert.match(app.notices.join(), /deux mains/);
  app.moveSimCarried("livre", "bag:Sac à dos");
  assert.equal(J([s().hands, s().holding, app.where().Livre]), J([1, "la rampe", "bag:Sac à dos"]));
  assert.match(app.page("<Outfit>"), /Livre : neuf \(Sac à dos\)/);
  app.setSimThing("jean", "pockets", false);
  assert.equal(app.where()["Clés"], "bag:Sac à dos");
  assert.match(app.card("<Outfit>"), /Sac à dos/);
});

test("prompts and dice: searching a bag in a hurry is harder; both languages, nothing broken", () => {
  const app = startSim();
  assert.match(app.getSimPrompt(), /Sur le héros : poche : Jean → Clés/);
  assert.match(app.getSimFateRule(), /Au fond d'un sac : Livre\. Ajoute "dig"/);
  assert.equal(app.getSimFreeVerdict(app.getLifeSim(), { dig: true }, app.data(), T).bonus, -2);
  assert.equal(app.parseFateJudgeJson('{"needsRoll":true,"dc":10,"modifier":0,"dig":true}').sim.dig, true);
  const en = startSim({ language: "en", hero: "Name: Maya", outfit: "Wearing now:\n  Jeans\n  Backpack\n  Inventory:\n    Phone: old (jeans pocket)\n    Map <b>: torn (backpack)\n    Torch: (hand)\n  Stored: none", sim: { things: [], scene: scene({ hands: 1, holding: "" }) } });
  assert.equal(J(Object.values(en.where())), J(["pocket:Jeans", "bag:Backpack", "hand"]));
  en.simUi = { hud: "body", thing: "map b" };
  en.renderSimHud();
  assert.doesNotMatch(en.card("<Outfit>") + en.simHudEl.innerHTML, /Map <b>|undefined|NaN|null/);
});

test("the wardrobe made again keeps what is on the hero", async () => {
  const row = n => `Haut ${n} | clothes | propre | placard | chest | fitted | casual | 2 | 1 | 0 | 0 | 2 | - | 45`;
  const app = startSim({ story: "Maya attend.", answers: [Array.from({ length: 15 }, (_, i) => row(i)).join("\n") + "\nFIN"] });
  await app.makeSimWardrobe("", true);
  const page = app.page("<Outfit>");
  assert.match(page, /Inventaire :\n {4}Clés : rouillées\n {4}Livre : neuf\n {4}Vélo\n {4}Couteau : émoussé \(ceinture\)\n {2}Rangé :\n {4}Haut 0/);
  assert.doesNotMatch(page, /Jean|Robe/);
});
