// Life simulation: rules, readings, verdicts, cards.
const { test } = require("node:test");
const assert = require("node:assert");
const { start, LIFE, HERO, CAST } = require("./bible-app.js");
const { play, PROFILES } = require("./sim-days.js");
const { loadApp } = require("./load-app.js");
const J = JSON.stringify;

const SANG = { id: "sang", name: "Sang", hours: 72, refill: "dose", act: "Boire", dose: 60, asleep: "same", low: 40, crit: 15, mood: 2, will: 1, dice: 1 };
const SIM_LIFE = "Horloge : mercredi 3 juin 2026, 14:00\nTâches : aucun\nArgent : 50 €";
const SIM_HERO = "Nom : Maya\n  Inventaire : couteau";
const el = () => ({ hidden: false, disabled: false, value: "", style: {}, textContent: "", innerHTML: "", contains: () => false, scrollTop: 0, classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null });

function startSim({ tabs, story = "", answers = [], sim = {}, language = "fr" }) {
  const app = start({ tabs: { ...tabs, "<World>": tabs["<World>"] ?? "Lieu : port", "<Plot>": tabs["<Plot>"] ?? "En cours : le vol", "<Outfit>": tabs["<Outfit>"] ?? (language === "fr" ? "Tenue portée : Inconnu" : "Wearing now: Unknown") }, story, answers, language });
  app.simRng = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  app.currentLifeSim = app.normalizeLifeSim({ on: true, needs: [SANG], eventAt: 9e15, ...sim }, false);
  app.notices = [];
  app.showStoryDriveNotice = t => app.notices.push(t);
  app.whatHappensNextEl = el();
  for (const n of ["difficultyModeEl", "fateStatusEl", "diceRollBtn", "generateBtn", "storyWritingLengthEl", "simHudEl", "simCardsEl", "simTextBtn", "simSettingsEl", "simSetupBtn", "simSetupHintEl", "notepadEditorCtn"]) app[n] = el();
  app.sim = () => app.getLifeSim();
  return app;
}
const TABS = () => ({ "<Hero>": SIM_HERO, "<Cast>": "", "<Life>": SIM_LIFE });

test("catalogue: opposites agree, every id used elsewhere exists", () => {
  const app = loadApp();
  const { traits, feelings } = require("vm").runInContext("({traits: SIM_TRAITS, feelings: SIM_FEELINGS})", app);
  assert.equal(traits.length, 55);
  for (const t of traits) {
    if (t.opposite) assert.equal(app.simTrait(t.opposite).opposite, t.id, t.id);
    for (const k of Object.keys(t.bent)) assert.ok(require("vm").runInContext("SIM_NATURES", app).includes(k), k);
    for (const k of Object.keys(t.open)) assert.ok(require("vm").runInContext("SIM_ASKS", app).includes(k), k);
    assert.equal(app.simTraitByName(t.fr).id, t.id, t.fr);
    assert.equal(app.simTraitByName(t.en).id, t.id, t.en);
  }
  for (const f of feelings) for (const k of Object.keys(f.traits)) assert.ok(app.simTrait(k), k);
});

test("the simulation is always on, an older story is marked for conversion; no need by default", () => {
  const app = loadApp();
  assert.equal(app.normalizeStoryData({}).lifeSim.on, true);
  const old = app.normalizeStoryData({ storySoFar: "Il était.", lifeSim: { on: false } }).lifeSim;
  assert.ok(old.on && old.legacy);
  assert.equal(app.normalizeStoryData({}).lifeSim.legacy, false);
  assert.equal(app.normalizeStoryData({ storySoFar: "x", lifeSim: { on: true } }).lifeSim.legacy, false);
  assert.equal(app.normalizeStoryData({}).lifeSim.needs.length, 0);
  const saved = app.normalizeStoryData({ lifeSim: { on: true, needs: [SANG, { id: `x');alert(1)`, name: "A" }], hero: { traits: [{ id: "pride", state: "hidden" }, { id: "nope" }] } } });
  assert.equal(J(app.normalizeStoryData(JSON.parse(J(saved))).lifeSim), J(saved.lifeSim));
  assert.equal(saved.lifeSim.hero.traits.length, 1);
  assert.match(saved.lifeSim.needs[1].id, /^[\w-]+$/);
});

test("60 days: mood is never stuck, high or low; every life can be played", () => {
  const r = Object.fromEntries(Object.entries(PROFILES).map(([k, p]) => [k, play(p)]));
  for (const ok of ["balanced", "vampire", "sport", "smoker"]) assert.ok(r[ok].mood >= 40 && r[ok].mood < 65 && r[ok].refused === 0, ok + r[ok].mood);
  assert.ok(r.easy.mood >= 65 && r.easy.max < 85, "comfort alone does not make radiant: " + r.easy.max);
  assert.ok(r.poor.mood > 20 && r.poor.mood < 40 && r.poor.refused < 30, "hard, not doomed: " + r.poor.mood);
  for (const bad of ["workaholic", "exhausted"]) assert.ok(r[bad].mood < 35 && r[bad].refused > 10, bad + r[bad].mood);
  assert.ok(r.party.mood < r.party.early - 5, "the same pleasures fade");
  assert.ok(play({ ...PROFILES.workaholic, level: "hard" }).mood <= play({ ...PROFILES.workaholic, level: "soft" }).mood);
  assert.equal(play({ ...PROFILES.balanced, start: { effects: [{ id: "x", key: "x", cat: "events", w: "deuil", d: -20, t: Date.UTC(2026, 0, 5, 7), h: 336 }] } }).mood, r.balanced.mood, "a loss fades");
});

test("needs: many short turns equal one long, sleep fills; older needs get plain values", () => {
  const app = loadApp();
  const sim = app.normalizeLifeSim({ on: true, needs: [SANG, { id: "s", name: "Sommeil", hours: 4, refill: "sleep", full: 20 }] });
  let a = "Sang 90%", t = 1e12;
  for (let i = 1; i <= 144; i++) a = app.tickSimNeedsLine(sim, a, 1 / 12, false, t + i * 300000);
  assert.equal(a, app.tickSimNeedsLine(sim, "Sang 90%", 12, false, t + 12 * 3600000));
  assert.equal(app.tickSimNeedsLine(sim, "Sommeil 0% ; Autre 50%", 20, true, t), "Sommeil 100% ; Autre 50%");
  assert.equal(J([sim.needs[0].bad, sim.needs[0].worse, sim.needs[0].low, sim.needs[0].crit]), "[5,12,25,10]");
});

test("a special relation changes the feeling, never what the body gets", () => {
  const app = loadApp();
  const run = kind => {
    const sim = app.normalizeLifeSim({ on: true, needs: [SANG], bonds: kind ? [{ need: "sang", kind, state: "hidden" }] : [] });
    const value = app.simFillNeed(sim, sim.needs[0], "normal", 0, 20, 1e12);
    return { value, mood: app.getSimMoodLines(sim, { t: 1e12, values: {} }).v, words: sim.effects.map(e => e.w).join() };
  };
  const plain = run("");
  for (const kind of ["comfort", "control", "pride", "guilt", "aversion"]) assert.equal(run(kind).value, plain.value);
  assert.ok(run("comfort").mood > plain.mood);
  assert.ok(run("control").mood < plain.mood);
  assert.match(run("control").words, /Quelque chose te pèse/, "hidden: the cause stays vague");
});

test("reading: time, need, feeling, clue, trust; undone exactly by a regeneration", async () => {
  const app = startSim({ tabs: TABS(), answers: [
    { time: { minutes: 0 }, adds: [{ page: "Cast", after: "", text: "Nom : Léa\n  Statut : actif\n  Traits : gentille", quote: "Léa entre" }],
      sim: { activity: "talk", people: [{ name: "Léa", close: 2, shown: ["warmth"], not: ["pride"], quote: "Léa entre en souriant" }] } },
    a => {
      const hidden = app.sim().hero.traits.find(t => t.state === "hidden").id;
      assert.match(a, new RegExp(`hero/${hidden} = `));
      return { time: { minutes: 60, quote: "une heure" }, changes: [{ id: "H4", change: 99, quote: "boit" }],
        sim: { activity: "other", acts: [{ id: "sang", dose: "small", quote: "Maya boit" }, { id: "sang", dose: "big", quote: "boire tout" }],
          feelings: [{ kind: "humiliation", size: 3, why: "la moquerie de Léa", quote: "se moque de Maya" }],
          trust: [{ who: "Léa", change: -2, quote: "se moque de Maya" }], signs: [{ who: "hero", trait: hidden, strong: false, quote: "Maya se crispe" }] } };
    }] });
  await app.turn("Léa entre en souriant.");
  const lea = app.sim().npcs.lea;
  assert.equal(lea.trust, 58);
  assert.ok(lea.traits.some(t => t.id === "warmth" && t.state === "suspected"));
  assert.ok(!lea.traits.some(t => t.id === "pride"));
  assert.match(app.page("<Cast>"), /Traits : Chaleureux\/Chaleureuse \(soupçonné\)( ; \?){4}$/, "the text traits of the AI are refused");
  assert.equal(app.sim().hero.traits.filter(t => t.state === "known").length, 3);
  assert.equal(app.sim().hero.traits.filter(t => t.state === "hidden").length, 2);
  assert.match(app.page("<Hero>"), /Traits : .+ ; .+ ; .+ ; \? ; \?\n/);
  assert.match(app.page("<Hero>"), /Besoins : Sang 100%/);
  assert.match(app.page("<Life>"), /14:03/, "time never freezes");

  const pages = ["<Hero>", "<Cast>", "<Life>"].map(app.page), sim = J(app.simSnapshot(app.sim()));
  await app.turn("> Je veux boire tout\n\nUne heure passe. Maya boit un peu. Léa se moque de Maya. Maya se crispe.");
  assert.match(app.page("<Life>"), /15:03/);
  assert.match(app.page("<Hero>"), /Sang 100%/);
  assert.ok(app.sim().mood < 50, "" + app.sim().mood);
  assert.ok(app.sim().effects.some(e => e.w === "La moquerie de Léa" && e.d < -9));
  assert.ok(app.sim().npcs.lea.trust < 58);
  assert.equal(app.sim().hero.traits.filter(t => t.state === "suspected").length, 1);
  assert.match(app.page("<Hero>"), /\(soupçonné\) ; \?/);

  const saved = app.normalizeStoryData(JSON.parse(J({ storySoFar: app.storySoFarEl.value, bibleLastReading: app.lastBibleReading, lifeSim: app.sim() })));
  assert.equal(J(saved.bibleLastReading.sim), J(app.lastBibleReading.sim));
  app.undoLastBibleReading();
  assert.deepEqual(["<Hero>", "<Cast>", "<Life>"].map(app.page), pages);
  assert.equal(J(app.simSnapshot(app.sim())), sim);
});

test("three clues at different moments reveal a trait; the flaw of a stranger stays a guess", () => {
  const app = loadApp(), h = 3600000;
  const e = { id: "pride", state: "hidden", clues: [] };
  assert.equal(app.simAddClue(e, "refuse de l'aide", 0, false, false), "suspected");
  assert.equal(app.simAddClue(e, "ment encore", h, false, false), "", "same moment");
  app.simAddClue(e, "ment encore", 3 * h, false, false);
  assert.equal(app.simAddClue(e, "refuse les excuses", 6 * h, false, false), "found");
  const far = { id: "pride", state: "hidden", clues: [] };
  for (let i = 0; i < 6; i++) app.simAddClue(far, "indice " + i, i * 3 * h, true, app.simIsDeep({ trust: 30 }, "pride"));
  assert.equal(far.state, "suspected");
});

test("traits written on the page: a hidden one becomes known; erased ones are forgotten", async () => {
  const app = startSim({ tabs: { ...TABS(), "<Hero>": "Nom : Maya\n  Traits : aime le jazz ; Franchise" }, answers: [{ time: { minutes: 1 } }] });
  await app.turn("Rien.");
  assert.match(app.page("<Hero>"), /Traits : aime le jazz ; Franc\/Franche ; \? ; \?/);
  assert.match(app.hideSimGuesses(app.page("<Hero>")), /Traits : aime le jazz ; Franc\/Franche\n/);
  const pages = app.getNotebookDataForScope("bible");
  pages.tabs[0].content = pages.tabs[0].content.replace("Franc/Franche ; ? ; ?", "Rancune ; ? ; ?");
  app.dropSimErasedTraits(pages);
  app.syncSimPages(pages);
  assert.match(pages.tabs[0].content, /Traits : aime le jazz ; Rancunier\/Rancunière ; \?\n/);
  assert.equal(app.sim().hero.traits.length, 2);
});

test("verdict: hidden traits stay vague, needs weigh, people refuse, too hard asks the player", async () => {
  const judge = o => ({ needsRoll: true, dc: 12, modifier: 0, reasons: [], autoOutcome: "none", reason: "r", ...o });
  const app = startSim({ tabs: { ...TABS(), "<Hero>": SIM_HERO + "\n  Besoins : Sang 10%", "<Cast>": "Nom : Léa" }, story: "x", sim: {
    started: true, hero: { traits: [{ id: "fear_ridicule", state: "hidden" }] }, npcs: { lea: { name: "Léa", trust: 30, traits: [{ id: "greed", state: "hidden" }] } } },
    answers: [judge({ effort: 2, nature: "social" }), judge({ effort: 3 }), judge({ target: "Léa", ask: "money", size: 3 }), judge({ effort: 3 })] });
  const asked = [];
  let answer = "go";
  app.askSimChoice = async (v, mood) => { asked.push({ ...v, mood }); return answer; };
  let f = await app.evaluateFateForAction("je chante devant tout le monde");
  assert.match(app.prompts[0], /"effort"/);
  assert.ok(f.modifier < 0);
  assert.match(f.reasons.join(), /quelque chose en toi résiste/);
  assert.doesNotMatch(f.reasons.join(), /ridicule/i);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].mood, 38, "blood at its lowest: 50 - 12");
  assert.ok(asked[0].ok && asked[0].price > 10, "a hidden trait makes it dearer");
  const roll = f.roll, price = asked[0].price;
  app.sim().pending = null;
  assert.equal(app.keepSimFate("je chante devant tout le monde"), true, "regenerating keeps the dice");
  assert.equal(app.lastFate.roll, roll);
  assert.equal(app.sim().pending.price, price);
  answer = "drop";
  assert.equal(await app.evaluateFateForAction("je cours"), null, "too hard today");
  assert.equal(app.sim().mood, 38 - price, "the previous action was paid");
  assert.equal(asked[1].ok, false);
  assert.ok(asked[1].after < 20);
  f = await app.evaluateFateForAction("je demande mille euros");
  assert.equal(f.outcome, "auto-fail");
  assert.match(app.getSimPrompt(), /REFUS certain : Léa/);
  assert.equal(await app.evaluateFateForAction("je recommence"), null);
});

test("fighting a trait: one stage at a time, then it is gone", () => {
  const app = loadApp(), d = 86400000;
  const sim = app.normalizeLifeSim({ on: true, started: true, hero: { traits: [{ id: "grudge", state: "found" }] } });
  app.simSetStance(sim, "grudge", "fight");
  assert.equal(app.simStruggleStep(sim, "grudge", 1, d), "");
  assert.equal(app.simStruggleStep(sim, "grudge", 1, d + 1000), "", "not twice the same day");
  assert.equal(app.simStruggleStep(sim, "grudge", 1, 2 * d), "stage");
  let last = "";
  for (let i = 3; i < 12 && last !== "done"; i++) last = app.simStruggleStep(sim, "grudge", 1, i * d);
  assert.equal(last, "done");
  assert.equal(sim.hero.traits.length + sim.struggles.length, 0);
  assert.equal(app.isSimStageJump("punk — curieux ; personne ne sait", "punk — public ; tous"), true);
  assert.equal(app.isSimStageJump("punk — curieux", "punk — essaie en secret"), false);
});

test("a long project pays at its stages and serves its aspiration", () => {
  const app = loadApp(), d = 86400000;
  const sim = app.normalizeLifeSim({ on: true, started: true, projects: [{ id: "p", name: "Roman", sessions: 8, aim: "glory" }], aims: [{ id: "glory", state: "known" }, { id: "home", state: "hidden" }] });
  const r = Array.from({ length: 8 }, (_, i) => app.simProjectSession(sim, "p", d * (i + 1)));
  assert.equal(J(r), J(["", "stage", "", "stage", "", "stage", "", "done"]));
  assert.equal(app.simProjectSession(sim, "p", d * 20), "");
  assert.ok(sim.aims[0].progress > 10 && !sim.aims[0].done, "steps never accomplish it by themselves");
});

test("missing pages are created, a failed creation still gives a clock", async () => {
  const app = startSim({ tabs: { "<Hero>": "", "<Cast>": "", "<Life>": "", "<Outfit>": "" }, answers: ["=== VIE ===\nMétéo : pluie\n\n=== HÉROS ===\nNom : Maya\n  Traits : Franchise ; gentille ; Prudence\n  Besoins : Énergie 80%\n  Lieu : gare\n\n=== MONDE ===\naucun\n=== INTRIGUE ===\naucun\n=== PERSONNAGES ===\naucun\n=== FIN ===", "rien", "rien", { time: { minutes: 5 } }] });
  await app.turn("Maya descend du train.");
  assert.equal(app.prompts.length, 4, "one call for the pages, the wardrobe asked twice, one reading for the pages the player had written");
  assert.match(app.page("<Outfit>"), /^Tenue portée : Inconnu/);
  assert.match(app.page("<Life>"), /^Horloge : .*08:00\nMétéo : pluie$/);
  assert.match(app.page("<Hero>"), /Traits : Franc\/Franche ; Prudent\(e\) ; [^?]+ ; \? ; \?/);
  assert.match(app.page("<Hero>"), /Besoins : Sang 100%/, "the AI never creates a need");
  assert.match(app.page("<Hero>"), /Lieu : gare/);
});

test("pages written with a passage go away with it, except one the player has edited", async () => {
  const empty = Object.fromEntries(["Hero", "Cast", "Life", "Outfit", "World", "Plot"].map(t => [`<${t}>`, ""]));
  const pages = n => [`=== VIE ===\nMétéo : pluie\n=== HÉROS ===\nNom : Maya ${n}\n=== MONDE ===\nLieu : gare ${n}\n=== INTRIGUE ===\naucun\n=== PERSONNAGES ===\nNom : Léa\n  Fiche : f ; 2\n=== FIN ===`, "Manteau | clothes | usé | worn | chest | loose | casual | 3 | 0 | 0 | 0 | 1 | - | 40\nFIN"];
  const app = startSim({ tabs: empty, answers: [...pages(1), ...pages(2)] });
  const undone = () => app.undoBibleReadingBeyond(app.storySoFarEl.value, 0);
  await app.turn("Maya descend du train. Léa attend.");
  assert.equal(app.prompts.length, 2);
  assert.match(app.page("<Cast>"), /^Nom : Léa\n  Traits : \?/);
  assert.equal(J([app.sim().npcs.lea.gender, app.sim().npcs.lea.trust]), J(["f", 58]));
  assert.match(app.page("<World>"), /gare 1/);
  assert.equal(app.page("<Plot>"), "", "nothing to write yet");
  assert.ok(app.sim().started && app.sim().hero.traits.length);
  app.lastBibleReading = app.normalizeBibleReading(JSON.parse(J(app.lastBibleReading)));
  undone();
  for (const t of Object.keys(empty)) assert.equal(app.page(t), "", t);
  assert.equal(app.sim().started, false);
  assert.equal(J(app.currentBibleCursors), "{}");
  app.storySoFarEl.value = "";
  await app.turn("Maya rate son train.");
  assert.match(app.page("<Hero>"), /Maya 2[^]*Traits : /);
  const data = app.getNotebookDataForScope("bible"), world = data.tabs.find(t => t.title === "<World>");
  world.content += "\nLieu : mon phare";
  app.setNotebookDataForScope("bible", data);
  undone();
  assert.equal(app.page("<World>"), "Lieu : gare 2\nLieu : mon phare");
  assert.equal(app.page("<Hero>"), "");
});

test("clock buttons move the hero too, and survive a later cancellation", async () => {
  const app = startSim({ tabs: { ...TABS(), "<Hero>": SIM_HERO + "\n  Besoins : Sang 100%" }, sim: { needs: [{ ...SANG, hours: 10 }] }, answers: [{ time: { minutes: 10 } }] });
  await app.turn("Maya attend.");
  const before = app.sim().mood;
  app.advanceLifeClock(4);
  app.advanceLifeClock(4);
  assert.match(app.page("<Hero>"), /Sang 18%/);
  assert.ok(app.sim().mood < before);
  app.undoLastBibleReading();
  assert.match(app.page("<Hero>"), /Sang 2\d%/);
  app.updateSimMood(app.sim(), app.getNotebookDataForScope("bible"));
  assert.match(app.page("<Life>"), /22:00/);
  assert.ok(app.sim().mood < before, "the time of the buttons stays");
});

test("opening an older story converts its needs and keeps its traits", () => {
  const app = startSim({ tabs: { "<Hero>": HERO, "<Cast>": CAST, "<Life>": LIFE }, story: "x", sim: { on: false, legacy: true, needs: [] } });
  assert.equal(app.getSimPrompt(), "");
  app.convertOldSimStory();
  assert.equal(J(app.sim().needs.map(n => n.name)), J(["Énergie", "Satiété", "Hygiène"]));
  assert.match(app.page("<Hero>"), /Besoins : Énergie 80% ; Satiété 40% ; Hygiène 70%/);
  assert.match(app.page("<Hero>"), /Traits : Courageuse ; \? ; \?/);
  assert.match(app.page("<Hero>"), /couteau/);
  assert.match(app.page("<Cast>"), /Traits : \?/);
  const page = app.page("<Hero>");
  app.convertOldSimStory();
  assert.equal(app.page("<Hero>"), page, "once");
});

test("cards: everything shown is escaped, secrets are hidden until revealed, both languages", async () => {
  for (const language of ["fr", "en"]) {
    const app = startSim({ language, tabs: { ...TABS(), "<Cast>": "Nom : <b>Léa</b>\n  Statut : <i>x</i>" }, answers: [{ time: { minutes: 5 } }], sim: { needs: [{ ...SANG, zero: '"><img>' }], projects: [{ id: "p", name: "<u>Roman</u>", sessions: 3 }] } });
    app.show("<Hero>");
    app.renderSimUi();
    assert.match(app.simCardsEl.innerHTML, /pickSimStart/);
    await app.turn("Rien.");
    const secret = app.simTraitName(app.sim().hero.traits.find(t => t.state === "hidden").id).replace(/[()]/g, "\\$&");
    const cards = () => app.simCardsEl.innerHTML.replace(/<details[^>]*\.gain=[^]*?<\/details>/, ""); // that list names every trait
    for (const t of ["<Hero>", "<Cast>", "<Life>"]) {
      app.show(t);
      app.simUi = { hud: "sang", item: "h0", need: "sang" };
      app.renderSimUi();
      assert.doesNotMatch(app.simCardsEl.innerHTML + app.simHudEl.innerHTML, /<b>Léa|<i>x|<img|<u>|undefined|NaN/, t);
      assert.doesNotMatch(cards(), new RegExp(secret), t);
    }
    app.show("<Hero>");
    app.simRevealed = true;
    app.renderSimUi();
    assert.match(cards(), new RegExp(secret));
    assert.match(app.getSimPrompt(), language === "fr" ? /IGNORE de lui-même/ : /does NOT know/);
  }
});

test("needs form: a name is enough, everything can be changed, another story can copy", () => {
  const app = startSim({ tabs: TABS(), sim: { needs: [] } });
  app.createSimNeed();
  assert.match(app.notices[0], /nom est vide/);
  assert.match(app.renderSimNeedForm("new"), /Plein, il devient bas après 12 h : moral −5[^]*Encore 2 h sans rien faire : moral −12[^]*Chaque fois rend 50 %/);
  app.setSimNeed("new", "name", "Sommeil");
  for (const [k, v] of Object.entries({ hoursN: "2", hoursUnit: "d", refill: "sleep", fullN: "20", bad: "3", worse: "8" })) app.setSimNeed("new", k, v);
  assert.match(app.renderSimNeedForm("new"), /après 2 jours : moral −3[^]*Plein après 20 h de sommeil/);
  app.createSimNeed();
  const need = app.sim().needs[0];
  assert.equal(need.hours, 48);
  assert.equal(need.full, 20);
  assert.match(app.page("<Hero>"), /Besoins : Sommeil 100%/);
  app.setSimNeed(need.id, "name", "Repos");
  app.setSimNeed(need.id, "level", "45");
  assert.match(app.page("<Hero>"), /Besoins : Repos 45%/);
  app.setSimBond(need.id, "comfort", "known");
  assert.equal(app.sim().bonds.length, 1);
  app.currentStoryId = 2;
  app.setCurrentLifeSim(app.normalizeLifeSim({ on: true }));
  app.copySimNeeds("1");
  assert.equal(app.sim().needs[0].name, "Repos");
  app.deleteSimNeed(app.sim().needs[0].id);
  assert.equal(app.sim().needs.length, 0);
});

test("trait names: agree with the hero, old names and both genders are still read", () => {
  const app = startSim({ tabs: TABS(), answers: [] });
  for(const n of ["Prudence", "Prudent", "prudente", "Prudent(e)", "Cautious"]) assert.equal(app.simTraitByName(n)?.id, "prudence", n);
  assert.equal(app.simTraitName("curiosity", "f"), "Curieuse");
  assert.equal(app.simTraitName("curiosity", "m"), "Curieux");
  assert.equal(app.simTraitName("belonging"), "Cherche sa place");
  const names = require("vm").runInContext("SIM_TRAITS", app).flatMap(t => [...new Set(t.names.map(app.normalizeForMatch))]);
  assert.equal(new Set(names).size, names.length, "a name means one trait only");
});

test("mood: 50 plus what is true now, what fades and what is won for ever; capped; the player corrects", () => {
  const app = loadApp(), t = 1e12, H = 3600000;
  const sim = app.normalizeLifeSim({ on: true, started: true, needs: [SANG], dues: [{ name: "Loyer", change: -1000, every: "month", date: t + 9e9 }], aims: [{ id: "wealth", state: "known", goal: { text: "plus de 50 000 €", money: 50000, ok: true } }] });
  const at = (h, env) => app.getSimMoodLines(sim, { t: t + h * H, values: {}, ...env });
  assert.equal(at(0).v, 50);
  assert.equal(at(0, { values: { sang: 24 } }).v, 45);
  assert.equal(at(0, { values: { sang: 10 } }).v, 38);
  assert.equal(at(0, { money: { amount: -20 } }).v, 40);
  assert.equal(at(0, { money: { amount: 4000 } }).v, 55);
  app.simFeel(sim, "rejection", 3, "pas de réponse de ton père", t, "days");
  assert.equal(at(0).v, 40);
  assert.equal(at(36).v, 45);
  assert.match(at(36).lines[0].when, /s'efface dans 1|s'efface dans 36|2 jours.*−10 au départ/);
  assert.equal(at(72).v, 50);
  for (const w of ["un", "deux", "trois", "quatre"]) app.simFeel(sim, "loss", 4, w, t, "weeks");
  assert.equal(at(0).lines.filter(x => x.cat === "events").reduce((n, x) => n + x.d, 0), -20, "never more than 20 for a category");
  sim.effects = [];
  assert.equal(J(app.checkSimMoneyAims(sim, { amount: 60000 })), J(["wealth"]));
  assert.equal(at(0, { money: { amount: 100 } }).v, 60, "kept for ever: +10");
  sim.fixes.debt = 0;
  assert.equal(at(0, { money: { amount: -100 } }).v, 60, "corrected by the player");
  assert.equal(J([19, 20, 39, 40, 64, 65, 84, 85].map(app.getSimMoodDice)), J([-2, -1, -1, 0, 0, 1, 1, 2]));
});

test("mood: traits cancel, reduce or strengthen; a hidden one stays unnamed", () => {
  const app = loadApp(), t = 1e12;
  const run = (id, state, kind) => { const sim = app.normalizeLifeSim({ on: true, hero: { traits: id ? [{ id, state }] : [] } }); app.simFeel(sim, kind, 2, "x", t); return { v: app.getSimMoodLines(sim, { t }).v, w: sim.effects.map(e => e.w).join() }; };
  assert.ok(run("dependence", "known", "rejection").v < run("", "", "rejection").v);
  assert.match(run("dependence", "hidden", "rejection").w, /Quelque chose te pèse/);
  assert.doesNotMatch(run("dependence", "known", "rejection").w, /Quelque chose/);
});

test("mood rules: accepted once, applied the same way each time; never doubled", () => {
  const app = startSim({ tabs: TABS(), sim: { started: true, needs: [] } });
  app.simRuleDraft = { name: "Boire un café", d: "3", h: "3" };
  app.createSimRule();
  app.simRuleDraft = { name: "boire un CAFÉ", d: "10", h: "3" };
  app.createSimRule();
  const sim = app.sim();
  assert.equal(sim.rules.length, 1);
  assert.match(app.getSimMoodReadingPart(sim, 1e12).text, /"rules"[^]*Boire un café/);
  app.applySimRule(sim, sim.rules[0].id, 1e12);
  app.applySimRule(sim, sim.rules[0].id, 1e12);
  assert.equal(app.getSimMoodLines(sim, { t: 1e12 }).v, 53);
});

test("older stories: one gauge, what weighed goes on fading, needs keep their pace", () => {
  const app = loadApp(), t = 1e12;
  const sim = app.normalizeLifeSim({ on: true, started: true, mood: 30, balance: 20, will: 5, needs: [{ ...SANG, mood: 3 }], causes: [{ w: "la moquerie de Léa", d: -6.4, t }, { w: "Sang", d: -5, t }, { w: "mal dormi : Studio", d: -4, t }], hero: { traits: [{ id: "warmth", state: "known" }] }, aims: [{ id: "love", state: "known", real: false, doubt: 1, progress: 20 }] });
  assert.equal(J(sim.effects.map(e => [e.w, e.d])), J([["la moquerie de Léa", -6]]));
  assert.equal(sim.balance, undefined);
  assert.equal(sim.needs[0].bad, 8);
  assert.equal(J(sim.aims), J([{ id: "love", state: "known", clues: [], progress: 20, goal: null, done: false }]));
  assert.equal(sim.hero.traits.length, 1);
});

test("aspiration: the player may change a known one; taking the hidden one gives nothing away", async () => {
  const app = startSim({ tabs: TABS(), answers: [{ time: { minutes: 1 }, sim: {} }] });
  await app.turn("Maya marche.");
  const known = app.sim().aims.find(a => a.state === "known").id, secret = app.sim().aims.find(a => a.state === "hidden").id;
  app.changeSimAim(known, secret);
  const aims = app.sim().aims;
  assert.equal(aims.find(a => a.id === secret).state, "known");
  assert.equal(aims.filter(a => a.state === "hidden").length, 1);
  assert.equal(new Set(aims.map(a => a.id)).size, 2);
});

test("point of view: the chosen person is named with its pronouns", () => {
  const app = startSim({ tabs: TABS(), answers: [] });
  for(const [value, words] of [["first", "je, me, mon"], ["second", "tu, te, ton"], ["third", "il/elle"]]) {
    app.storyPerspectiveSelectEl = { value };
    assert.ok(app.getPerspectiveRule().split(". Jamais")[0].includes(words), value);
  }
});

test("aspirations: one known, one hidden; the criterion waits for the player, then the bonus is permanent", async () => {
  const app = loadApp();
  for(let i = 0; i < 50; i++) {
    const sim = app.normalizeLifeSim({ on: true, aimsPick: ["love", "glory"] });
    app.simDrawHero(sim, false);
    assert.equal(J(sim.aims.map(a => a.state)), J(["known", "hidden"]));
    assert.equal(sim.aims[0].id, "love");
    assert.notEqual(sim.aims[1].id, "love");
  }
  const story = startSim({ tabs: TABS(), sim: { started: true, needs: [], aims: [{ id: "love", state: "known" }, { id: "home", state: "hidden" }] }, answers: [
    a => { assert.match(a, /"goals"[^]*love = [^]*home = /); return { time: { minutes: 5 }, sim: { goals: [{ id: "love", text: "vivre avec Karim" }, { id: "home", text: "acheter une maison" }] } }; },
    a => { assert.doesNotMatch(a, /"goals"/); assert.match(a, /"reached"[^]*love = vivre avec Karim/); return { time: { minutes: 5 }, sim: { reached: [{ id: "love", quote: "Maya emménage" }] } }; }] });
  await story.turn("Maya attend.");
  assert.equal(J(story.sim().aims.map(a => a.goal.ok)), J([false, true]), "what is secret cannot be asked");
  assert.match(story.renderSimAims(story.sim(), null), /critère proposé, à valider[^]*vivre avec Karim[^]*Accepter ce critère/);
  assert.doesNotMatch(story.renderSimAims(story.sim(), null), /acheter une maison/);
  story.setSimGoal("love", "ok", true);
  await story.turn("Maya emménage chez Karim.");
  assert.equal(story.sim().aims[0].done, true);
  assert.match(story.notices.join(), /Aspiration accomplie[^]*\+10/);
  assert.ok(story.updateSimMood(story.sim(), story.getNotebookDataForScope("bible")).lines.some(x => x.d === 10 && /Accompli : vivre avec Karim/.test(x.w)));
});

test("incompatible traits: never together, whatever the way they arrive", async () => {
  const app = loadApp(), clash = app.simTraitsClash;
  const { traits, pairs } = require("vm").runInContext("({traits: SIM_TRAITS, pairs: [...SIM_CLASHES, ...Object.entries(SIM_WAY_OUT)]})", app);
  for (const p of pairs) for (const id of p) assert.ok(app.simTrait(id), id);
  for (const a of traits) for (const b of traits) assert.equal(clash(a.id, b.id), clash(b.id, a.id));
  assert.ok(!traits.some(t => clash(t.id, t.id)) && !clash("warmth", "distrust"));
  const coherent = l => { const ids = l.filter(x => !x.frontOf).map(x => x.id); assert.ok(!ids.some(a => ids.some(b => clash(a, b))), ids.join()); return ids.length; };
  for (let i = 0; i < 400; i++) {
    const sim = app.normalizeLifeSim({ on: true, heroPick: ["prudence", "audacity", "warmth"] });
    assert.equal(J(sim.heroPick), J(["prudence", "warmth"]));
    app.simDrawHero(sim, false);
    assert.equal(coherent(sim.hero.traits), 5);
    assert.equal(coherent(app.simDrawNpc(sim, "Léo", { shown: ["body_shame", "unashamed"] }, 0).traits), 5);
  }

  const known = ids => ids.map(id => ({ id, state: "known" }));
  const page = (t, more) => startSim({ tabs: { ...TABS(), "<Hero>": "Nom : Maya\n  Traits : " + t }, sim: { started: true, ...more } });
  let g = page("Prudente ; Franche ; Impulsive", { hero: { gender: "f", traits: [...known(["prudence", "frankness"]), { id: "composure", state: "hidden" }] } });
  g.syncSimPagesByHand();
  assert.match(g.page("<Hero>"), /Traits : Franche ; Impulsive$/m);
  assert.match(g.notices.join(), /Prudente : retiré, incompatible avec Impulsive/);
  g = page("Prudente ; Audacieuse", { hero: { gender: "f", traits: known(["prudence", "audacity"]) }, struggles: [{ from: "audacity", to: "prudence" }] });
  g.syncSimPagesByHand();
  assert.match(g.page("<Hero>"), /Traits : Prudente$/m, "older story");
  assert.equal(g.sim().struggles.length, 0);
  g.sim().heroPick = ["prudence"];
  assert.equal((g.renderSimSetup(g.sim()).match(/value="audacity"/g) || []).length, 1, "only in the list of the trait itself");

  // An NPC and their front are left alone.
  g = startSim({ tabs: { ...TABS(), "<Cast>": "Léo : ami" }, sim: { started: true, npcs: { leo: { name: "Léo", traits: [{ id: "coldness", state: "found" }, { id: "warmth", state: "found", frontOf: "coldness" }] } } } });
  g.syncSimPagesByHand(); g.syncSimPagesByHand();
  assert.equal(g.sim().npcs.leo.traits.length, 2);
});

test("a struggle that is won: the old trait does not come back from the page", async () => {
  const app = startSim({ tabs: { ...TABS(), "<Hero>": "Nom : Maya\n  Traits : Rancunière" }, sim: { started: true, hero: { gender: "f", traits: [{ id: "grudge", state: "known", stance: "fight" }] }, struggles: [{ from: "grudge", to: "lenience", stage: 0, points: 1 }] },
    answers: [{ time: { minutes: 5 }, sim: { struggles: [{ id: "grudge", dir: 1, quote: "Maya pardonne" }] } }] });
  app.sim().struggles[0].stage = require("vm").runInContext("SIM_FADES.length", app) - 2;
  await app.turn("Maya pardonne à Léo.");
  assert.equal(app.sim().hero.traits.length, 0);
  assert.doesNotMatch(app.page("<Hero>"), /Rancunière|Indulgente/);
  app.syncSimPagesByHand();
  assert.equal(app.sim().hero.traits.length, 0);
});

test("traits in the player's own words: contradictions asked once, applied, corrected by hand", async () => {
  const tabs = { ...TABS(), "<Hero>": "Nom : Maya\n  Traits : Franche ; Téméraire", "<Cast>": "Nom : Léo\n  Traits : Casanier" };
  const app = startSim({ tabs, sim: { started: true, hero: { gender: "f", traits: [{ id: "frankness", state: "known" }, { id: "prudence", state: "hidden" }] } }, answers: [
    a => { assert.match(a, /"opposites".*Téméraire ; Casanier/); return { time: { minutes: 5 }, sim: { opposites: [{ name: "téméraire", against: ["prudence", "nope", "anxiety"] }, { name: "Casanier", against: ["curiosity"] }, { name: "Autre", against: ["pride"] }] } }; },
    a => { assert.doesNotMatch(a, /"opposites"/); return { time: { minutes: 5 } }; }] });
  await app.turn("Maya saute du pont.");
  const ids = () => app.sim().hero.traits.map(t => t.id);
  assert.equal(J(app.sim().own.map(o => [o.key, o.against])), J([["temeraire", ["prudence", "anxiety"]], ["casanier", ["curiosity"]]]));
  assert.ok(!ids().includes("prudence") && ids().length === 2 && app.sim().hero.traits[1].state === "hidden");
  assert.ok(!app.sim().npcs.leo.traits.some(t => t.id === "curiosity"));
  assert.doesNotMatch(app.notices.join(), /Prudent/, "a hidden trait is not given away");
  await app.turn("Maya nage.");
  assert.equal(J(app.normalizeLifeSim(JSON.parse(J(app.sim()))).own), J(app.sim().own));

  app.show("<Hero>"); app.simUi = { hud: "", item: "o0", need: "" }; app.renderSimCards(true);
  assert.match(app.simCardsEl.innerHTML, /setSimOpposite\('temeraire','anxiety',false\)/);
  app.setSimOpposite("temeraire", "anxiety", false);
  app.setSimOpposite("temeraire", "frankness", true);
  assert.equal(J(app.sim().own[0].against), J(["prudence", "frankness"]));
  assert.ok(!ids().includes("frankness"));
  assert.match(app.notices.at(-1), /Franche : retiré, incompatible avec Téméraire/);
  // Written after the word: the new trait wins.
  app.changeBiblePagesByHand((t, text) => t === "<Hero>" ? text.replace("Téméraire", "Téméraire ; Prudente") : text);
  app.syncSimPagesByHand();
  assert.match(app.page("<Hero>"), /Traits : Prudente/);
  assert.match(app.notices.at(-1), /Téméraire : retiré, incompatible avec Prudente/);

  // At the start of a story, nothing contradictory is drawn.
  for (let i = 0; i < 200; i++) {
    const sim = app.normalizeLifeSim({ on: true, heroPick: ["prudence"] });
    app.simDrawHero(sim, true, ["prudence", "pride"]);
    assert.ok(!sim.hero.traits.some(t => ["prudence", "pride"].includes(t.id)) && sim.hero.traits.length === 2);
  }
});

test("someone removed by the player: gone with their sheet, never added again, can be put back", async () => {
  const add = (name, quote) => ({ page: "Cast", text: `Nom : ${name}\n  Statut : actif`, quote });
  const app = startSim({ tabs: { ...TABS(), "<Cast>": "Nom : Léo\n  Statut : actif\nNom : Zoé\n  Statut : actif" }, sim: { started: true }, answers: [
    { time: { minutes: 5 }, adds: [add("Léo Martin", "Léo Martin revient"), add("Ana", "avec Ana")] }] });
  app.syncSimPagesByHand();
  const traits = J(app.sim().npcs.leo.traits), page = app.page("<Cast>");
  app.confirm = () => false; app.removeSimPerson(0);
  assert.equal(app.page("<Cast>"), page);
  app.confirm = () => true; app.removeSimPerson(0);
  assert.doesNotMatch(app.page("<Cast>"), /Léo/);
  assert.equal(J(Object.keys(app.sim().npcs)), J(["zoe"]));
  await app.turn("Léo Martin revient avec Ana.");
  assert.doesNotMatch(app.page("<Cast>"), /Léo/);
  assert.match(app.page("<Cast>"), /Ana/);
  app.undoLastBibleReading();
  assert.doesNotMatch(app.page("<Cast>"), /Léo|Ana/);
  app.currentLifeSim = app.normalizeLifeSim(JSON.parse(J(app.sim())));
  app.show("<Cast>"); app.renderSimCards(true);
  assert.match(app.simCardsEl.innerHTML, /restoreSimPerson\(0\)">↩ Léo/);
  app.restoreSimPerson(0);
  assert.match(app.page("<Cast>"), /Zoé[^]*Léo/);
  assert.equal(J(app.sim().npcs.leo.traits), traits);
  assert.equal(app.sim().removed.length, 0);
  app.removeSimPerson(1); app.removeSimPerson(0);
  assert.equal(app.page("<Cast>").trim(), "");
  assert.match(app.renderSimCastCard(""), /restoreSimPerson\(1\)/);
});
