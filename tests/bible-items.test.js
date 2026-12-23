const test = require("node:test"), assert = require("node:assert");
const { start, LIFE, HERO, CAST } = require("./bible-app.js");
const OUTFIT = "Tenue portée :\n  Robe : propre\n  État : propre\n  Rangé :\n    Cape de brume : au coffre ; Discrétion +2\n    Bottes : boueuses";
const J = JSON.stringify;

test("objects: found with their place and effects, whatever the way they are written", () => {
  const app = start({ tabs: { "<Outfit>": OUTFIT, "<Hero>": HERO.replace("couteau", "Dague ancienne : Combat +9 ; rouillée") }, story: "" });
  assert.equal(J(app.getBibleItems().map(i => [i.name, i.place, i.effects.map(e => e.name + e.value).join()])), J([["Robe", "worn", ""], ["Cape de brume", "stored", "Discrétion2"], ["Bottes", "stored", ""], ["Dague ancienne", "carried", "Combat5"]]));
  const old = start({ tabs: { "<Outfit>": "Tenue portée : jean noir ; veste (tachée)\n  État : froissé\n  Rangé : aucun" }, story: "" });
  assert.equal(J(old.getBibleItems().map(i => i.name)), J(["jean noir", "veste"]));
  assert.equal(J(app.getItemEffects("rdv à 18:00 +2 h ; Charme −1 ; +20 € ; marge +5%")), J([{ name: "Charme", value: -1 }]));
});

test("put on, take off, lose, find: the object keeps what is written about it", async () => {
  const app = start({ tabs: { "<Outfit>": OUTFIT, "<Hero>": HERO }, story: "Maya range sa robe, enfile la cape de brume, jette les bottes et trouve un anneau.", answers: [{
    time: { minutes: 0 },
    moves: [{ id: "O5", to: "O1", quote: "enfile la cape de brume" }, { id: "O2", to: "O4", quote: "range sa robe" }, { id: "O6", to: "", quote: "jette les bottes" },
      { id: "O3", to: "O4", quote: "range sa robe" }, { id: "H4", to: "H2", quote: "range sa robe" }, { id: "H4", to: "", quote: "perd son couteau" }],
    adds: [{ page: "Hero", after: "H3", text: "Anneau : terni ; Magie +3", quote: "trouve un anneau" }],
  }] });
  await app.turn("");
  assert.equal(app.page("<Outfit>"), "Tenue portée :\n  Cape de brume : au coffre ; Discrétion +2\n  État : propre\n  Rangé :\n    Robe : propre");
  assert.equal(app.page("<Hero>"), HERO.replace("  Inventaire :\n", "  Inventaire :\n    Anneau : terni\n"), "no numeric bonus unless allowed");
  assert.match(app.prompts[0], /"moves"/);
  app.undoLastBibleReading();
  assert.equal(app.page("<Outfit>"), OUTFIT);
});

test("an older one-line outfit opens into a list", async () => {
  const app = start({ tabs: { "<Outfit>": "Tenue portée : robe bleue\n  État : propre\n  Rangé : aucun" }, story: "Elle ôte la robe bleue et met un manteau.", answers: [{
    time: { minutes: 0 }, moves: [{ id: "O1", to: "O3", quote: "ôte la robe bleue" }], adds: [{ page: "Outfit", after: "O1", text: "Manteau : neuf", quote: "met un manteau" }] }] });
  await app.turn("");
  assert.equal(app.page("<Outfit>"), "Tenue portée :\n  Manteau : neuf\n  État : propre\n  Rangé :\n    robe bleue");
});

test("numeric effects change only when allowed and shown", async () => {
  const run = async (bonus, quote) => {
    const app = start({ tabs: { "<Outfit>": OUTFIT }, story: "La cape de brume brille. Le vent souffle dehors.", answers: [{ time: { minutes: 0 }, edits: [{ id: "O5", old: "Discrétion +2", new: "Discrétion +8", quote }] }] });
    app.findBibleTracker("<Outfit>", "Stored").bonus = bonus;
    await app.turn("");
    return app.page("<Outfit>");
  };
  assert.equal(await run(false, "La cape de brume brille"), OUTFIT);
  assert.equal(await run(true, "Le vent souffle dehors"), OUTFIT);
  assert.equal(await run(true, "La cape de brume brille"), OUTFIT.replace("+2", "+5"));
});

test("the fate judge picks the effects, the app adds them", async () => {
  const worn = "Tenue portée :\n  Cape de brume : Discrétion +2\n  Rangé :\n    Casque : Combat +4";
  const app = start({ tabs: { "<Outfit>": worn }, story: "x", answers: [{ needsRoll: true, dc: 12, modifier: 1, reasons: ["nuit (plus facile)"], autoOutcome: "none", reason: "r", effects: ["e1", "E9"] }, { needsRoll: false, autoOutcome: "success", reason: "r", effects: ["E1"] }] });
  let fate = await app.evaluateFateForAction("je me faufile");
  assert.equal(fate.modifier, 3);
  assert.match(fate.reasons[0], /Cape de brume \(Discrétion \+2\)/);
  assert.match(app.prompts[0], /E1 = Cape de brume/);
  assert.doesNotMatch(app.prompts[0], /E2 = /, "a stored object gives nothing");
  assert.equal((await app.evaluateFateForAction("je souris")).modifier, 0);
  assert.match(app.getItemsPrompt(), /Porté maintenant : Cape de brume[\s\S]*Effets : Cape de brume : Discrétion \+2/);
  const bare = start({ tabs: { "<Life>": LIFE }, story: "" });
  assert.equal(bare.getItemsPrompt(), "");
  assert.doesNotMatch(bare.buildFateJudgeInstruction("a", "b", "c", "", bare.getFateEffects()), /"effects"/);
});

test("proposals wait for the player; a refusal is remembered", async () => {
  const app = start({ tabs: { "<Life>": LIFE, "<Outfit>": OUTFIT }, story: "", answers: [
    { time: { minutes: 0 } },
    { add: [{ name: "Mana", page: "Hero", type: "gauge" }, { name: "Ménage", page: "Life", type: "list", start: "vaisselle", why: "vie <b>" }, { name: "Argent", page: "Life", type: "amount" }], pause: [{ name: "Emploi du temps" }], rules: [{ name: "Tenue portée", rule: "réaliste", bonus: false }] },
    { time: { minutes: 0 }, suggest: [{ name: "Dette", page: "Life", type: "amount", quote: "doit cent euros" }] },
    { time: { minutes: 0 }, suggest: [{ name: "Mana", page: "Hero", type: "gauge", quote: "Rien ne bouge" }] }] });
  app.currentTrackerSuggestions = app.normalizeTrackerSuggestions(null);
  await app.turn("Midi.");
  await new Promise(r => setTimeout(r, 20));
  const box = () => J(app.getTrackerSuggestions().pending.map(p => p.kind + " " + p.name));
  assert.equal(box(), J(["pause Emploi du temps", "add Mana", "add Ménage", "rule Tenue portée"]));
  assert.equal(app.page("<Life>"), LIFE, "nothing is applied yet");
  assert.match(app.bibleTrackersBodyEl.innerHTML, /vie &lt;b&gt;/);
  app.answerTrackerSuggestions([1], false);
  app.answerTrackerSuggestions([0, 1, 2], true);
  assert.equal(box(), "[]");
  assert.equal(app.page("<Life>"), LIFE + "\nMénage : vaisselle");
  assert.equal(app.isBibleTracked("<Life>", "Schedule"), false);
  assert.equal(app.findBibleTracker("<Outfit>", "Wearing now").rule, "réaliste");
  assert.equal(app.findBibleTracker("<Hero>", "Mana"), null);
  await app.turn("Elle doit cent euros.");
  assert.equal(box(), J(["add Dette"]));
  await app.turn("Rien ne bouge.");
  assert.equal(box(), J(["add Dette"]), "refused once, not proposed again");
  assert.equal(app.prompts.length, 4, "the story is looked at once");
  const saved = JSON.parse(J({ trackerSuggestions: app.getTrackerSuggestions() }));
  assert.equal(J(app.normalizeStoryData(saved).trackerSuggestions), J(app.getTrackerSuggestions()));
});

test("a list of objects: title alone, start on the lines below, one per person", () => {
  const app = start({ tabs: { "<Hero>": HERO, "<Cast>": CAST }, story: "" });
  app.addBibleTracker({ name: "Équipement", page: "<Hero>", type: "item", bonus: true, start: "Épée : Combat +1 ; Bouclier" });
  app.addBibleTracker({ name: "Objets", page: "<Cast>", type: "item" });
  assert.equal(app.page("<Hero>"), HERO + "\n  Équipement :\n    Épée : Combat +1\n    Bouclier");
  assert.equal(app.page("<Cast>"), CAST + "\n  Objets :");
  assert.match(app.bibleSectionFormat("<Hero>"), /Équipement : \(.*Discrétion \+2/);
  assert.equal(app.getBibleItems().length, 3);
});
