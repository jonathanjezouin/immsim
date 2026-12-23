// What can be seen, other people's skills and needs, traits created by the AI.
const { test } = require("node:test");
const assert = require("node:assert");
const { start } = require("./bible-app.js");
const J = JSON.stringify, H = 3600000, NOW = new Date(2026, 5, 3, 14).getTime();
const el = () => ({ hidden: false, value: "", style: {}, textContent: "", innerHTML: "", contains: () => false, scrollTop: 0 });
const CAST = "Nom : Karim\n  Statut : boxeur\nNom : Léa\n  Statut : amie";

function startSim({ hero = "Nom : Maya\n  Âge / apparence : 28 ans", outfit = "Tenue portée : aucun", cast = CAST, answers = [], sim = {}, language = "fr" } = {}) {
  const app = start({ tabs: { "<Hero>": hero, "<World>": "Lieu : port", "<Plot>": "En cours : le vol", "<Cast>": cast, "<Life>": language === "fr" ? "Horloge : mercredi 3 juin 2026, 14:00\nArgent : 50 €" : "Clock: Wed 3 Jun 2026, 14:00", "<Outfit>": outfit }, story: "", answers, language });
  app.simRng = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  app.currentLifeSim = app.normalizeLifeSim({ on: true, eventAt: 9e15, ...sim }, false);
  app.notices = [];
  app.confirm = () => true;
  app.showStoryDriveNotice = t => app.notices.push(t);
  for (const n of ["whatHappensNextEl", "difficultyModeEl", "fateStatusEl", "diceRollBtn", "generateBtn", "storyWritingLengthEl", "simHudEl", "simCardsEl", "simTextBtn", "notepadEditorCtn"]) app[n] = el();
  app.data = () => app.getNotebookDataForScope("bible");
  app.syncSimPagesByHand();
  return app;
}
const S = (name, zones, more = {}) => ({ key: name, kind: "clothes", zones, registers: ["casual"], quality: 2, ...more });

// ── Visibility ──
const TOP = ["chest", "belly", "back"];
const sights = (outfit, things, marks = [], hero) => {
  const app = startSim({ hero, outfit: "Tenue portée :\n" + outfit.map(l => "  " + l).join("\n"), sim: { things, marks: marks.map(m => ({ at: 1, ...m })), scene: { register: "casual", eyes: 1 } } });
  const out = Object.fromEntries(app.getSimSights(app.getLifeSim(), app.data(), NOW).map(s => [s.name, s.state]));
  return { app, out };
};
test("visibility: layers, fabric, fit and open garments", () => {
  const bra = S("Soutien-gorge", ["chest"]), ink = { kind: "tattoo", name: "serpent", zone: "omoplate" }, ring = { kind: "piercing", name: "anneau", zone: "nombril" };
  const see = (shirt, line = "Haut : propre") => sights(["Soutien-gorge", line], [bra, S("Haut", TOP, shirt)], [ink, ring]).out;
  assert.deepEqual(see({}), { "Soutien-gorge": "hidden", "Haut": "visible", "serpent (omoplate)": "hidden", "anneau (nombril)": "hidden" });
  assert.deepEqual(see({ fit: "tight" }), { "Soutien-gorge": "outline", "Haut": "visible", "serpent (omoplate)": "hidden", "anneau (nombril)": "outline" });
  assert.equal(see({ sheer: 1 })["serpent (omoplate)"], "guess");
  assert.equal(see({ sheer: 2 })["Soutien-gorge"], "almost");
  assert.equal(see({ warmth: 0 }, "Haut : trempé")["Soutien-gorge"], "guess", "soaked");
  assert.equal(see({}, "Haut : ouvert")["Soutien-gorge"], "visible");
  assert.equal(see({}, "Haut : ouvert")["serpent (omoplate)"], "hidden", "the back stays covered");
  const { out, app } = sights(["T-shirt", "Manteau : neuf", "Bague", "Collier"], [S("T-shirt", TOP), S("Manteau", [...TOP, "arms", "neck"]), S("Bague", [], { kind: "jewel" }), S("Collier", [], { kind: "jewel", quality: 3 })]);
  assert.deepEqual(out, { "T-shirt": "hidden", "Manteau": "visible", "Bague": "visible", "Collier": "hidden" });
  assert.match(app.getSimPrompt(), /CACHÉ : T-shirt ; Collier/);
  assert.match(app.renderSimOutfitCard(app.page("<Outfit>")), /caché sous : Manteau/);
  app.setSimThing("collier", "seen", "partly");
  assert.match(app.getSimPrompt(), /en partie visible : Collier/);
});
test("visibility: partly covered, old sheets guessed, nothing intimate for a minor", () => {
  const { out } = sights(["Collants noirs", "Jupe", "Short de boxe"], [S("Collants noirs", ["legs", "hips"]), S("Jupe", ["hips"]), S("Short de boxe", ["hips"])]);
  assert.deepEqual(out, { "Collants noirs": "partly", "Jupe": "visible", "Short de boxe": "visible" });
  assert.equal(sights(["Débardeur", "Chemise"], [S("Débardeur", TOP, { fit: "tight" }), S("Chemise", TOP)]).out["Débardeur"], "hidden", "the looser one is over");
  const kid = sights(["Culotte", "Jean", "Pull"], [S("Culotte", ["hips"]), S("Jean", ["hips", "legs"], { fit: "tight" }), S("Pull", TOP)], [{ kind: "scar", name: "cicatrice", zone: "poitrine" }], "Nom : Tom\n  Âge / apparence : 12 ans").out;
  assert.deepEqual(kid, { "Jean": "visible", "Pull": "visible" });
});
test("looks: underwear or lace alone leaves one exposed", () => {
  const excess = (name, more) => { const { app } = sights([name], [S(name, [...TOP, "hips", "legs"], more)]); return app.getSimLooks(app.getLifeSim(), app.data(), NOW).excess; };
  assert.equal(excess("Robe"), 0);
  assert.ok(excess("Robe en dentelle") > 3);
});

// ── Other people ──
const NEEDS = [{ id: "sleep", name: "Énergie", hours: 22, refill: "sleep", full: 8, low: 35, crit: 12, dice: 2, npc: true }, { id: "food", name: "Satiété", hours: 17, refill: "dose", dose: 40, low: 35, crit: 15, dice: 1, npc: true }];
test("needs of others: plausible at every hour, rested in the morning, a bad night now and then", () => {
  const app = startSim({ sim: { needs: NEEDS } }), sim = app.getLifeSim(), [sleep, food] = sim.needs;
  let tired = 0, low = 0, n = 0;
  for (let p = 0; p < 20; p++) for (let d = 1; d <= 20; d++) {
    const npc = { name: "P" + p, needs: {} }, at = h => new Date(2026, 5, d, h).getTime();
    const morning = app.getSimNpcNeed(npc, sleep, at(9)), night = app.getSimNpcNeed(npc, sleep, at(21));
    n++; if (morning < 65) tired++;
    assert.ok(night < morning && night < 60, `${morning} ${night}`);
    for (const h of [9, 13, 20]) if (app.getSimNpcNeed(npc, food, at(h)) < food.low) low++;
  }
  assert.ok(tired > n * 0.03 && tired < n * 0.25, tired + "/" + n);
  assert.ok(low < n * 0.1, "hungry: " + low);
  const guard = { name: "Garde", night: true, needs: {} };
  assert.ok(app.isSimNpcAsleep(guard, new Date(2026, 5, 3, 12).getTime()) && !app.isSimNpcAsleep(guard, new Date(2026, 5, 3, 2).getTime()));
});
test("needs of others: a told fact replaces the guess, then ordinary life goes on", () => {
  const app = startSim({ sim: { needs: NEEDS } }), sim = app.getLifeSim(), lea = sim.npcs.lea, [sleep] = sim.needs, nine = new Date(2026, 5, 3, 9).getTime();
  app.applySimStates(sim, [{ who: "Léa", need: "sleep", level: 0 }], [lea], { start: nine - H, minutes: 60, asleep: 0 }, nine);
  assert.equal(app.getSimNpcNeed(lea, sleep, nine), 5);
  assert.ok(app.getSimNpcNeed(lea, sleep, nine + 5 * H) < 5);
  assert.ok(app.getSimNpcNeed(lea, sleep, nine + 3 * 24 * H) > 40);
  assert.match(app.getSimCrewPrompt(sim, lea, nine), /lui manque en ce moment : Énergie \(grave\)/);
});
test("a followed skill: estimated once, counts for the opponent, the player's word is kept", async () => {
  const app = startSim({ sim: { started: true, needs: NEEDS, skills: [{ id: "k1", name: "Boxe", hours: 300, family: "body" }], npcSkills: [{ id: "w1", name: "Boxe" }] }, answers: [
    a => { assert.match(a, /"profiles" : pour Karim et /); assert.match(a, /w1 = Boxe/); JSON.parse("{" + a.match(/"profiles":\[\{.*?\}\]/)[0] + "}"); return { time: { minutes: 10 }, sim: { profiles: [{ who: "Karim", levels: { w1: 4 }, night: false, without: ["food"] }], states: [{ who: "Karim", need: "sleep", level: 4, quote: "Karim, frais et dispos" }] } }; },
    J({ needsRoll: true, dc: 12, modifier: 0, reasons: [], effort: 0, skill: "k1", versus: "Karim", versusSkill: "w1" }),
    J({ needsRoll: true, dc: 12, modifier: 0, reasons: [], effort: 0, skill: "k1", versus: "le videur", versusSkill: "w1", versusLevel: 1 }), { time: { minutes: 10 } }] });
  await app.turn("Karim, frais et dispos, monte sur le ring.");
  const sim = app.getLifeSim(), karim = () => app.getLifeSim().npcs.karim;
  assert.equal(karim().skills.w1.b, 4);
  assert.equal(karim().needs.sleep.v, 95);
  assert.equal(app.getSimNpcNeeds(sim, karim()).length, 1, "food excluded");
  assert.match(app.getSimPrompt(), /Karim.*niveau réel : Boxe \(maîtrise\)/);
  assert.doesNotMatch(app.getSimReadingPart(["<Life>"], "Karim frappe").text, /pour Karim/);
  const f = await app.evaluateFateForAction("je frappe Karim");
  assert.match(app.prompts[1], /ADVERSAIRE/);
  assert.equal(f.modifier, -1, "solid (3) against mastery (4)");
  assert.match(f.reasons.join(), /Karim : Boxe, maîtrise \(plus dur\)/);
  const g = await app.evaluateFateForAction("je frappe le videur");
  assert.equal(g.modifier, 3, "basics give nothing");
  assert.equal(app.findSimNpc(sim, "videur").skills.w1.b, 1);
  await app.turn("Rien de plus.");
  app.setSimCrew(0, "skill", "w1", "2");
  app.undoLastBibleReading();
  assert.equal(karim().skills.w1.b, 2);
  app.followSimNpcSkill("w1", false);
  assert.equal(app.getSimCrewFateRule() + J(karim().skills), "{}");
});
test("a tracker of the hero, also for the cast: one line each, paused when unticked", () => {
  const app = startSim();
  app.addBibleTracker({ name: "Mana", page: "<Hero>", type: "gauge" });
  const i = () => app.getBibleTrackers().findIndex(t => t.name === "Mana" && t.page === "<Hero>");
  app.setTrackerForCast(i(), true);
  assert.equal(app.page("<Cast>").match(/Mana : 50%/g).length, 2);
  assert.match(app.bibleTrackersBodyEl.innerHTML, /aussi pour les personnages/);
  app.setTrackerForCast(i(), false);
  assert.equal(app.findBibleTracker("<Cast>", "Mana").on, false);
  assert.equal(app.page("<Cast>").match(/Mana : 50%/g).length, 2);
});

// ── Traits created by the AI ──
const MADE = { categories: [{ name: "Boxeurs", about: "les boxeurs", all: false }], traits: [
  { m: "Encaisse sans broncher", f: "Encaisse sans broncher", category: "Boxeurs", def: "prend les coups sans reculer", opposite: "Fuit le contact", bent: { body: -2, bogus: 9 }, open: { threat: -99 }, feel: { pain: 0.4 } },
  { m: "Fuit le contact", f: "Fuit le contact", category: "Boxeurs", def: "tourne autour, recule, évite l'échange", against: ["audacity", "inconnu"] },
  { m: "Superstitieux", f: "Superstitieuse", category: "temper", def: "respecte ses rituels avant chaque décision" },
  { m: "Prudent", f: "Prudente", category: "temper", def: "existe déjà" }, { m: "Sans définition", category: "temper" }] };
test("traits: several at once with a category, bounded, saved, used like the others", async () => {
  const app = startSim({ sim: { started: true, hero: { traits: [{ id: "audacity", state: "known" }] } }, answers: [a => { assert.match(a, /3 traits de boxeurs/); return MADE; }] });
  app.simTraitRequest = "3 traits de boxeurs";
  await app.createSimTraits();
  const sim = app.getLifeSim(), [hard, flee, omen] = sim.customTraits;
  assert.deepEqual([...sim.customTraits.map(t => t.m)], ["Encaisse sans broncher", "Fuit le contact", "Superstitieux"]);
  assert.match(app.simUi.traitsSay, /3 trait\(s\) créé/);
  assert.equal(J([hard.bent, hard.open, hard.family === sim.customFamilies[0].id, omen.family]), J([{ body: -2 }, { threat: -30 }, true, "temper"]));
  assert.ok(app.simTraitsClash(hard.id, flee.id) && app.simTraitsClash("audacity", flee.id) && !app.simTraitsClash(hard.id, omen.id));
  const saved = app.normalizeLifeSim(JSON.parse(J(sim)), true);
  assert.equal(J(app.normalizeLifeSim(JSON.parse(J(saved)), true)), J(saved));
  // Given to the hero: known, on the page, in the prompts, on the dice; what it contradicts goes away.
  app.giveSimTrait(omen.id, "hero");
  app.giveSimTrait(flee.id, "hero");
  assert.match(app.page("<Hero>"), /Superstitieux\(se\)|Superstitieux\/Superstitieuse/);
  assert.match(app.page("<Hero>"), /Fuit le contact/);
  assert.doesNotMatch(app.page("<Hero>"), /Audacieu/);
  assert.match(app.getSimPrompt(), /tourne autour, recule/);
  app.giveSimTrait(hard.id, "karim");
  assert.match(app.page("<Cast>"), /Traits : Encaisse sans broncher/);
  assert.match(app.getSimReadingPart(["<Life>", "<Cast>"], "Léa rit avec Nadia").text, new RegExp(hard.id));
  assert.doesNotMatch(app.getSimReadingPart(["<Life>", "<Cast>"], "Léa rit").text, new RegExp(hard.id), "nobody new: no list of traits");
  // Loaded in another story: its traits do not leak.
  assert.equal(app.normalizeLifeSim({ on: true, hero: { traits: [{ id: hard.id, state: "known" }] } }, true).hero.traits.length, 0);
  // Deleted: gone from the pages too, and a cancelled reading does not bring it back.
  const snap = app.simSnapshot(sim);
  app.deleteSimCustom(sim.customFamilies[0].id);
  assert.doesNotMatch(app.page("<Hero>") + app.page("<Cast>"), /Fuit|Encaisse/);
  app.simRestore(sim, snap);
  assert.doesNotMatch(app.getSimPrompt(), /undefined|recule/);
});
test("traits: a category finds its people, new ones included; drawn in secret", async () => {
  const app = startSim({ sim: { started: true }, answers: [
    a => { assert.match(a, /"groups".*c_boxeurs = les boxeurs/); return { time: { minutes: 10 }, adds: [{ after: "C4", text: "Nom : Nadia\n  Statut : boxeuse", quote: "Nadia" }], sim: { people: [{ name: "Nadia", quote: "Nadia" }], profiles: [{ who: "Karim", groups: ["c_boxeurs"] }, { who: "Léa", groups: [] }, { who: "Nadia", groups: ["c_boxeurs"] }] } }; }] });
  app.addSimCustomTraits(app.getLifeSim(), MADE);
  const before = app.page("<Cast>").match(/\?/g).length;
  await app.turn("Karim et Léa saluent Nadia, une boxeuse.");
  const npcs = app.getLifeSim().npcs, has = n => npcs[n].traits.some(t => app.simTrait(t.id).family === "c_boxeurs" && t.state === "hidden");
  assert.ok(npcs.nadia, app.page("<Cast>"));
  assert.ok(has("karim") && has("nadia") && !has("lea"));
  assert.ok(app.page("<Cast>").match(/\?/g).length > before);
  assert.doesNotMatch(app.getSimReadingPart(["<Life>"], "Karim et Léa").text, /"profiles" : pour (Karim|Léa)/);
});
test("cards: escaped, both languages", () => {
  for (const language of ["fr", "en"]) {
    const app = startSim({ language, cast: "Karim: <img src=x>", outfit: language === "fr" ? "Tenue portée :\n  Bague" : "Wearing now:\n  Ring", sim: { started: true, needs: NEEDS, npcSkills: [{ name: "Fight" }], things: [S("Bague", [], { kind: "jewel" }), S("Ring", [], { kind: "jewel" })] } });
    app.addSimCustomTraits(app.getLifeSim(), { categories: [{ name: "<img>", about: "<img>" }], traits: [{ m: "<img src=x>", def: "\"><img>", category: "<img>" }] });
    app.simTraitRequest = "</textarea><img>";
    app.simUi = { thing: language === "fr" ? "bague" : "ring", need: "sleep" };
    for (const t of ["<Hero>", "<Cast>", "<Outfit>"]) {
      app.show(t); app.renderSimCards(true);
      assert.doesNotMatch(app.simCardsEl.innerHTML, /<img|undefined|NaN|null/, t);
    }
    assert.doesNotMatch(app.getSimPrompt() + app.getSimFateRule() + app.getSimReadingPart(["<Life>", "<Cast>"], "Karim").text + app.getSimTraitMakerPrompt("x"), /undefined|NaN|null/);
    JSON.parse("{" + app.getSimReadingPart(["<Life>", "<Cast>"], "Karim").shape + "}");
  }
});
