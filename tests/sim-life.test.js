// Body, marks, clothes, purchases, looks, availability.
const { test } = require("node:test");
const assert = require("node:assert");
const { start } = require("./bible-app.js");
const { loadApp } = require("./load-app.js");
const J = JSON.stringify, DAY = 86400000, T = Date.UTC(2026, 5, 3, 12);
const el = () => ({ hidden: false, value: "", style: {}, textContent: "", innerHTML: "", contains: () => false, scrollTop: 0 });
const OUTFIT = "Tenue portée :\n  T-shirt : propre\n  Jean : usé\n  Rangé :\n    Manteau : neuf";
const S = (name, zones, registers, more = {}) => ({ key: name, name, kind: "clothes", zones, registers, quality: 2, comfort: 0, warmth: 2, ...more });
const TOP = ["chest", "belly", "back"], LOW = ["hips", "legs"];
const THINGS = [S("T-shirt", TOP, ["casual", "sport"]), S("Jean", LOW, ["casual", "outdoor"], { price: 60 }), S("Manteau", [...TOP, "arms"], ["casual", "work"], { price: 100, warmth: 4 })];

function startSim({ hero = "Nom : Maya\n  Âge / apparence : 28 ans, brune\n  Inventaire :\n    clés", outfit = OUTFIT, money = "50 €", answers = [], sim = {}, story = "", language = "fr" }) {
  const app = start({ tabs: { "<Hero>": hero, "<World>": "Lieu : port", "<Plot>": "En cours : le vol", "<Cast>": "", "<Life>": `Horloge : mercredi 3 juin 2026, 14:00\nArgent : ${money}`, "<Outfit>": outfit }, story, answers, language });
  app.simRng = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  app.currentLifeSim = app.normalizeLifeSim({ on: true, eventAt: 9e15, things: THINGS, ...sim }, false);
  app.notices = [];
  app.showStoryDriveNotice = t => app.notices.push(t);
  for (const n of ["whatHappensNextEl", "difficultyModeEl", "fateStatusEl", "diceRollBtn", "generateBtn", "storyWritingLengthEl", "simHudEl", "simCardsEl", "simTextBtn", "notepadEditorCtn"]) app[n] = el();
  app.data = () => app.getNotebookDataForScope("bible");
  return app;
}
const line = (app, t, re) => app.page(t).split("\n").findIndex(l => re.test(l)) + 1;

test("purchase: paid once, refused without money or without origin", async () => {
  const buy = (what, price, quote, more) => ({ what, how: "buy", price, value: 1, quote, ...more });
  const app = startSim({ answers: [
    a => { assert.match(a, /"trades"/); assert.match(a, /et de : clés/); return { time: { minutes: 20 }, changes: [{ id: "L2", change: -30, quote: "trente euros" }],
      adds: [{ after: "O3", text: "Robe rouge : neuve", quote: "la robe rouge" }], sim: { trades: [buy("Robe rouge", 30, "Maya paie la robe rouge")], sheets: [S("Robe rouge", [...TOP, "hips"], ["party"])] } }; },
    { time: { minutes: 20 }, changes: [{ id: "L2", change: -900, quote: "neuf cents" }], adds: [{ after: "O3", text: "Montre en or : neuve", quote: "la montre en or" }, { after: "O3", text: "Couronne : lourde", quote: "une couronne" }, { after: "O3", text: "Mouchoir : propre", quote: "un mouchoir" }],
      sim: { trades: [buy("Montre en or", 900, "Maya emporte la montre en or"), { what: "Mouchoir", how: "own", value: 0, quote: "Maya sort un mouchoir" }] } }] });
  await app.turn("Maya paie la robe rouge trente euros.");
  assert.match(app.page("<Life>"), /Argent : 20 €/);
  assert.match(app.page("<Outfit>"), /Robe rouge : neuve/);
  assert.ok(app.getSimThing(app.getLifeSim(), "robe rouge"));
  const page = app.page("<Outfit>");
  await app.turn("> Je porte une couronne\n\nMaya emporte la montre en or, neuf cents euros. Maya sort un mouchoir.");
  assert.match(app.page("<Life>"), /Argent : 20 €/);
  assert.doesNotMatch(app.page("<Outfit>"), /Montre|Couronne/);
  assert.match(app.page("<Outfit>"), /Mouchoir/);
  assert.match(app.notices.join(), /Montre en or : pas assez d'argent \(900 € demandés, 20 € en poche\)/);
  assert.match(app.getSimPrompt(), /n'a PAS Montre en or, Couronne/);
  app.undoLastBibleReading();
  assert.equal(app.page("<Outfit>"), page);
  assert.equal(app.getLifeSim().denied.length, 0);
});

test("resale: the object leaves, the money comes, what is not owned cannot be sold", async () => {
  const app = startSim({ answers: [{ time: { minutes: 20 }, changes: [{ id: "L2", change: 45, quote: "x" }], sim: { trades: [{ what: "Manteau", how: "sell", price: 45, quote: "Maya vend son manteau" }, { what: "Voiture", how: "sell", price: 5000, quote: "Maya vend sa voiture" }] } }] });
  assert.equal(app.getSimResale(THINGS[2], "neuf"), 50);
  assert.ok(app.getSimResale(THINGS[2], "déchiré") < 10);
  await app.turn("Maya vend son manteau. Maya vend sa voiture.");
  assert.match(app.page("<Life>"), /Argent : 95 €/);
  assert.doesNotMatch(app.page("<Outfit>"), /Manteau/);
  assert.match(app.notices.join(), /Voiture : tu ne le possèdes pas/);
});

test("looks: the same clothes suit one place and not another; traits decide what is felt", () => {
  const swim = [S("Maillot", ["hips"], ["beach"], { warmth: 0 })];
  const mood = (register, traits, things = swim, outfit = "Tenue portée :\n  Maillot", more = {}) => {
    const app = startSim({ outfit, sim: { started: true, things, scene: { register, eyes: 2, temp: 2 }, hero: { gender: "f", traits: traits.map(id => ({ id, state: "known" })) }, ...more } });
    const sim = app.getLifeSim();
    app.applySimLooks(sim, app.data(), 5, T);
    const first = sim.mood;
    app.applySimLooks(sim, app.data(), 5, T + 1);
    assert.ok(Math.abs(sim.mood - first) < 0.2, "the same scene is felt once");
    return { mood: first, l: app.getSimLooks(sim, app.data(), T) };
  };
  const one = [S("Maillot", ["hips", "chest", "belly"], ["beach"], { warmth: 0 })];
  assert.equal(app0().getSimSuitWord(mood("beach", [], one).l), "adapté");
  assert.equal(app0().getSimSuitWord(mood("work", [], one).l), "trop dévêtu pour l'endroit");
  assert.ok(mood("work", [], one).mood < mood("beach", [], one).mood - 3);
  assert.ok(mood("beach", ["modest"], one).mood < mood("beach", [], one).mood);
  assert.ok(mood("work", ["unashamed"], one).mood > mood("work", ["modest"], one).mood + 3);
  const suit = [S("Costume", [...TOP, ...LOW, "arms"], ["formal", "party"], { quality: 4, brand: "Orsini" })], o = "Tenue portée :\n  Costume : neuf";
  const plain = mood("formal", [], suit, o).mood;
  assert.ok(plain > 58);
  assert.ok(mood("formal", ["stylish"], suit, o).mood > plain && mood("formal", ["brands"], suit, o).mood > plain);
  assert.ok(mood("formal", ["careless_looks"], suit, o).mood < plain);
});
const app0 = () => loadApp();

test("tight clothes and the body: underlined or flattered; never for a minor", () => {
  const run = (weight, muscle, look = "30 ans") => {
    const app = startSim({ hero: `Nom : Maya\n  Âge / apparence : ${look}`, outfit: "Tenue portée :\n  Haut", sim: { started: true, hero: { gender: "f" }, things: [S("Haut", TOP, ["casual"], { fit: "tight" })], scene: { register: "beach", eyes: 1 } } });
    app.simSetBody(app.getLifeSim(), { height: 168, weight, muscle, stores: "belly" }, T, false);
    return { app, l: app.getSimLooks(app.getLifeSim(), app.data(), T) };
  };
  assert.ok(run(90, 1).l.bad.some(z => z.id === "belly"));
  assert.ok(run(60, 3).l.good.some(z => z.id === "legs"));
  for (const look of ["16 ans", "lycéenne"]) {
    const { app, l } = run(60, 3, look);
    assert.equal(l.good.length + l.bad.length, 0);
    assert.match(app.getSimPrompt(), /héros est mineur/);
    assert.doesNotMatch(app.getSimPrompt() + app.renderSimBody(app.getLifeSim(), T, true), /tonique|met en valeur|dessiné/);
  }
});

test("body: weight is kept as given, moves slowly, training is gained and lost", () => {
  const app = loadApp(), sim = app.normalizeLifeSim({ on: true, hero: { gender: "f" } });
  app.simSetBody(sim, { height: 168, weight: 62.4, muscle: 1 }, T, false);
  assert.ok(Math.abs(app.getSimBody(sim, T).weight - 62.4) < 0.01);
  assert.equal(app.writeSimBodyLine(sim, T), "1 m 68, 62,4 kg ; corpulence moyenne ; musculature légère ; endurance faible");
  const w = d => app.getSimBody(sim, T + d * DAY).weight;
  app.simEat(sim, 2, 1);
  assert.ok(w(0) < 62.6, "one feast");
  app.simEat(sim, 1, 90);
  assert.ok(w(0) > 65 && w(0) < 68, "" + w(0));
  const m = app.getSimBody(sim, T).muscle;
  for (let d = 0; d < 90; d += 2) app.simTrain(sim, "strength", 60, 1, T + d * DAY);
  const top = app.getSimBody(sim, T + 88 * DAY).muscle;
  assert.ok(top - m > 10 && top - m < 22, "" + (top - m));
  assert.ok(app.getSimBody(sim, T + 400 * DAY).muscle < top - 5);
  app.simTrain(sim, "cardio", 60, 1, T + 200 * DAY);
  assert.ok(app.getSimBody(sim, T + 200 * DAY).endurance > 30);
  for (let i = 0; i < 300; i++) app.simEat(sim, -2, 30);
  assert.ok(app.getSimBody(sim, T).weight > 38, "never below what a body can be");
  for (const [height, weight] of [[180, 45], [200, 130], [25, 4], [168, 300]]) { app.simSetBody(sim, { height, weight }, T, false); assert.ok(Math.abs(w(0) - weight) < weight * 0.15, height + "/" + w(0)); }
  // Gender learnt later: same weight.
  const other = app.normalizeLifeSim({ on: true });
  app.simSetBody(other, { height: 175, weight: 80 }, T, false);
  other.hero.gender = "m";
  assert.match(app.writeSimBodyLine(other, T), /80,0 kg/);
});

test("body and marks follow the story, the page and the player; cancelled exactly", async () => {
  const app = startSim({ hero: "Nom : Maya\n  Âge / apparence : 28 ans\n  Marques : cicatrice (menton)", answers: [
    { time: { minutes: 60 }, sim: { body: { height: 170, weight: 70, human: true, muscle: 2, endurance: 2, stores: "hips" }, genders: [{ who: "hero", is: "f" }], scene: { register: "casual", eyes: 1 } } },
    { time: { days: 40, minutes: 57600, quote: "Quarante jours" }, sim: { food: [{ amount: 2, quote: "mange sans arrêt" }], training: [{ kind: "strength", minutes: 1800, quote: "soulève des poids" }], marks: [{ kind: "tattoo", name: "tatouage de serpent", zone: "bras", quote: "un serpent sur le bras" }, { kind: "makeup", name: "rouge à lèvres", quote: "du rouge" }] } }] });
  await app.turn("Maya arrive.");
  assert.match(app.page("<Hero>"), /Corps : 1 m 70, 70,0 kg ; .*\n {2}Marques : cicatrice \(menton\)/);
  const page = app.page("<Hero>"), snap = J(app.simSnapshot(app.getLifeSim()));
  await app.turn("Quarante jours. Maya mange sans arrêt et soulève des poids. Un serpent sur le bras. Du rouge.");
  assert.match(app.page("<Hero>"), /tatouage de serpent \(bras, frais, à protéger\) ; rouge à lèvres/);
  assert.ok(app.getSimBody(app.getLifeSim(), T + 40 * DAY).weight > 72);
  app.undoLastBibleReading();
  assert.equal(app.page("<Hero>"), page);
  assert.equal(J(app.simSnapshot(app.getLifeSim())), snap);
  app.setSimBodyField("weight", "81");
  assert.match(app.page("<Hero>"), /1 m 70, 81,0 kg/);
  app.deleteSimMark(app.getLifeSim().marks[0].id);
  assert.doesNotMatch(app.page("<Hero>"), /Marques/);
  const data = app.data();
  data.tabs[0].content = data.tabs[0].content.replace("81,0 kg", "60 kg");
  app.syncSimPages(data);
  assert.match(data.tabs[0].content, /1 m 70, 60,0 kg/);
});

test("marks heal, fade and replace each other", () => {
  const app = loadApp(), sim = app.normalizeLifeSim({ on: true });
  app.applySimMarks(sim, [{ kind: "wound", name: "coupure", zone: "main" }, { kind: "makeup", name: "fard" }, { kind: "hair", name: "tresse" }], T);
  app.applySimMarks(sim, [{ kind: "hair", name: "coupe courte" }], T + DAY);
  assert.equal(app.writeSimMarksLine(sim, T + 30 * DAY), "coupure (main, cicatrice) ; coupe courte");
  app.applySimMarks(sim, [{ kind: "scar", name: "coupure", gone: true }], T + 31 * DAY);
  assert.equal(sim.marks.length, 1);
});

test("availability: full hands, bonds, money and missing objects stop the action", async () => {
  const judge = o => ({ needsRoll: true, dc: 12, modifier: 0, reasons: [], autoOutcome: "none", reason: "r", effort: 0, ...o });
  const sim = scene => ({ started: true, scene, body: { height: 170, fat: 15, muscle: 85, endurance: 10 } });
  const run = async (scene, j) => { const app = startSim({ story: "x", sim: sim(scene), answers: [judge(j)] }); const f = await app.evaluateFateForAction("j'agis"); assert.match(app.prompts[0], /"missing"/); return { f, app }; };
  let r = await run({ hands: 2, holding: "deux valises" }, { hands: 2 });
  assert.equal(r.f.outcome, "auto-fail");
  assert.match(r.f.reason, /mains sont prises \(deux valises\)/);
  assert.match(r.app.getSimPrompt(), /IMPOSSIBLE.*deux valises/);
  assert.equal((await run({ bound: "whole" }, { move: 1 })).f.outcome, "auto-fail");
  assert.notEqual((await run({ bound: "whole" }, {})).f.outcome, "auto-fail", "talking stays possible");
  assert.match((await run({}, { cost: 51 })).f.reason, /Pas assez d'argent/);
  assert.match((await run({}, { missing: "échelle" })).f.reason, /Tu n'as pas : échelle/);
  assert.notEqual((await run({}, { missing: "clés" })).f.outcome, "auto-fail");
  assert.ok((await run({ load: 3, pain: 1 }, { move: 2 })).f.modifier <= -4);
  assert.equal((await run({}, { force: true })).f.modifier, 2);
  const free = (scene, more) => { const app = startSim({ sim: { started: true, scene, ...more } }); return app.getSimFree(app.getLifeSim(), app.data(), T); };
  assert.equal(free({}).body.v, 100);
  assert.ok(free({ drunk: 3, pain: 2 }, { mood: 10 }).mind.v < 25);
});

test("cards and saved data: escaped, no hole, both languages", () => {
  for (const language of ["fr", "en"]) {
    const app = startSim({ language, outfit: language === "fr" ? 'Tenue portée :\n  <img src=x> : usé\n  Jean' : "Wearing now:\n  <img src=x>: worn\n  Jean",
      sim: { started: true, scene: { register: "casual", eyes: 2, hands: 1, holding: "<u>sac", busy: "<i>dette" }, things: [...THINGS, S("<img src=x>", TOP, ["casual"], { brand: '"><u>' })], marks: [{ name: "<u>serpent", at: T }], body: { height: 170, fat: 15 }, hero: { gender: "f", traits: [{ id: "stylish", state: "known" }] } } });
    app.simMarkDraft = { name: '"><u>' };
    for (const t of ["<Hero>", "<Outfit>"]) for (const open of ["mind", "body"]) {
      app.show(t);
      app.simUi = { hud: open, thing: "img src x" };
      app.renderSimUi();
      const html = app.simCardsEl.innerHTML + app.simHudEl.innerHTML;
      assert.ok(html.length > 500);
      assert.doesNotMatch(html, /<img|<u>|<i>dette|undefined|NaN|null/, t);
    }
    assert.doesNotMatch(app.getSimPrompt() + app.getSimFateRule() + app.getSimReadingPart(["<Life>"], "x").text, /undefined|NaN|null/);
    const saved = app.normalizeLifeSim(app.getLifeSim(), true);
    assert.equal(J(app.normalizeLifeSim(JSON.parse(J(saved)), true)), J(saved));
    JSON.parse("{" + app.getSimReadingPart(["<Life>", "<Cast>"], "x").shape + "}");
  }
});

const row = (name, where, kind = "clothes", state = "propre", zones = "chest") => `${name} | ${kind} | ${state} | ${where} | ${zones} | fitted | casual,work | 2 | 1 | 0 | 0 | 2 | - | 45 €`;
const many = (n, from = 0) => Array.from({ length: n }, (_, i) => row("Haut " + (from + i), "placard de la chambre"));

test("wardrobe: worn, carried and stored pieces with their sheets; a cut answer is completed once", async () => {
  const app = startSim({ outfit: "", answers: [
    a => { assert.match(a, /28 ans, brune/); assert.match(a, /15 à 30 pièces/); assert.match(a, /neuf en €/);
      return ["nom | sorte | état", row("1. Jean droit bleu", "worn", "clothes", "usé", "hips,legs"), row("Téléphone", "carried", "object", "rayé", "-"), row("Bague : Force +3", "coffret (salon)", "jewel"), ...many(5), "Haut 9 | clothes | pro"].join("\n"); },
    a => { assert.match(a, /ne pas répéter : clés ; Jean droit bleu/); return [...many(40, 3), "FIN"].join("\n"); },
    { time: { minutes: 5 }, sim: { scene: { register: "casual", eyes: 1 }, near: [], reached: [] } }] });
  await app.turn("Maya arrive au bureau.");
  const page = app.page("<Outfit>"), sim = app.getLifeSim();
  assert.match(page, /^Tenue portée :\n {2}Jean droit bleu : usé\n {2}État : défraîchi\n {2}Rangé :\n {4}Bague Force : propre \(coffret salon\)\n {4}Haut 0 : propre \(placard de la chambre\)/);
  assert.match(app.page("<Hero>"), /Inventaire :\n {4}Téléphone : rayé\n {4}clés/);
  assert.equal(app.getBibleItems().length, 32, "30 pieces, the phone, the keys");
  assert.deepEqual({ ...app.getSimThing(sim, "jean droit bleu"), registers: 0, zones: 0 }, { key: "jean droit bleu", kind: "clothes", zones: 0, fit: "fitted", registers: 0, warmth: 2, comfort: 1, hinder: 0, bulk: 0, quality: 2, brand: "", price: 45 });
  assert.equal(J(app.getSimPlaces(app.data())), J(["coffret salon", "placard de la chambre"]));
  assert.ok(app.getSimLooks(sim, app.data(), T), "judged from the first scene");
  app.undoLastBibleReading();
  assert.equal(app.page("<Outfit>"), "");
  assert.doesNotMatch(app.page("<Hero>"), /Téléphone/);
});

const PLACED = "Tenue portée :\n  Jean : usé\n  État : propre\n  Rangé :\n    Manteau : neuf (placard)\n    Pull : propre (casier du travail)\n    Gants : vieux";
test("places: what is stored elsewhere cannot be put on, taken or used", async () => {
  const at = near => ({ time: { minutes: 20 }, sim: { scene: { register: "work", eyes: 1 }, near, reached: near } });
  const app = startSim({ outfit: PLACED, answers: [
    a => { assert.match(a, /"near" : .*placard ; casier du travail/); return { ...at(["casier du travail"]), moves: [{ id: "O5", to: "O1", quote: "Maya enfile son manteau" }, { id: "O6", to: "O1", quote: "son pull" }, { id: "O7", to: "O1", quote: "ses gants" }] }; },
    { ...at(["placard"]), adds: [{ after: "O1", text: "Manteau : neuf", quote: "Maya met son manteau" }], moves: [{ id: "O3", to: "O6", place: "panier à linge", quote: "ôte son pull" }] }] });
  await app.turn("Au bureau, Maya enfile son manteau, son pull et ses gants.");
  const [worn, stored] = app.page("<Outfit>").split("  Rangé :\n");
  assert.ok(worn.includes("  Pull : propre\n") && worn.includes("  Gants : vieux\n"));
  assert.equal(stored, "    Manteau : neuf (placard)");
  assert.match(app.notices.join(), /Manteau : resté ailleurs \(placard\)/);
  assert.match(app.getSimPrompt(), /Rangements à portée ici : casier du travail/);
  assert.match(app.getSimFateRule(), /Restés ailleurs.*Manteau/);
  const sim = app.getLifeSim(), no = m => app.getSimFreeVerdict(sim, { missing: m }, app.data(), T).blocked;
  assert.equal(no("manteau"), "Pas ici : Manteau est resté ailleurs (placard).");
  assert.equal(no("Pull"), "");
  assert.match(app.renderSimOutfitCard(app.page("<Outfit>")), /Placard.*ailleurs/);
  const texts = app.page("<Outfit>").split("\n");
  await app.turn("Rentrée chez elle, Maya met son manteau et ôte son pull.");
  assert.equal(app.getBibleItems().filter(i => i.name === "Manteau").length, 1, texts.join("|"));
  assert.match(app.page("<Outfit>"), /\n {2}Manteau : neuf\n[^]*Rangé :/);
  assert.equal(app.getSimPlace("(tachée)") + app.getSimPlace("propre (neuf)"), "");
  assert.equal(app.getSimPlace("clean (beach house)"), "beach house");
});

test("wardrobe of a story already begun: added once, nothing worn is changed", async () => {
  const app = startSim({ outfit: PLACED, story: "Maya attend.", answers: [a => { assert.match(a, /déjà commencée/); return [...many(15), row("Jean", "placard"), row("Vélo", "carried", "object"), "FIN"].join("\n"); }] });
  app.prompt = () => "";
  assert.match(app.renderSimOutfitCard(PLACED), /completeSimWardrobe/);
  await app.completeSimWardrobe();
  const page = app.page("<Outfit>");
  assert.ok(page.startsWith("Tenue portée :\n  Jean : usé\n  État : propre\n  Rangé :\n    Haut 0 : propre (placard de la chambre)"), page);
  assert.match(page, /Vélo : propre\n[^]*Manteau : neuf \(placard\)/);
  assert.equal(app.getBibleItems().filter(i => i.name === "Jean").length, 1);
  await app.completeSimWardrobe();
  assert.equal(app.prompts.length, 1);
  assert.doesNotMatch(app.renderSimOutfitCard(page), /completeSimWardrobe/);
});
