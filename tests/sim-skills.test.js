// Skills: learning, rust, page line, reading, dice.
const { test } = require("node:test");
const assert = require("node:assert");
const { start } = require("./bible-app.js");
const { loadApp } = require("./load-app.js");
const DAY = 86400000, T = Date.UTC(2026, 5, 3, 12);
const el = () => ({ hidden: false, value: "", style: {}, textContent: "", innerHTML: "", contains: () => false, scrollTop: 0 });

function startSim(hero, answers = [], sim = {}, language = "fr") {
  const life = language === "fr" ? "Horloge : mercredi 3 juin 2026, 14:00" : "Clock: Wed 3 Jun 2026, 14:00";
  const app = start({ tabs: { "<Hero>": hero, "<World>": "Lieu : port", "<Plot>": "En cours : le vol", "<Cast>": "", "<Outfit>": language === "fr" ? "Tenue portée : Inconnu" : "Wearing now: Unknown", "<Life>": life }, story: "", answers, language });
  app.simRng = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  app.currentLifeSim = app.normalizeLifeSim({ on: true, eventAt: 9e15, ...sim }, false);
  app.notices = [];
  app.showStoryDriveNotice = t => app.notices.push(t);
  for (const n of ["whatHappensNextEl", "difficultyModeEl", "fateStatusEl", "diceRollBtn", "generateBtn", "storyWritingLengthEl", "simHudEl", "simCardsEl", "simTextBtn", "notepadEditorCtn"]) app[n] = el();
  app.skill = n => app.findSimSkill(app.getLifeSim(), n);
  return app;
}
// days of practice, one session a day
function train(app, sim, skill, days, minutes, how = "alone", from = T) { for (let d = 0; d < days; d++) app.simPracticeSkill(sim, skill, minutes, 1, how, from + d * DAY); return from + (days - 1) * DAY; }

test("learning: slower and slower, a teacher helps, cramming does not pay", () => {
  const app = loadApp(), sim = app.normalizeLifeSim({ on: true });
  const make = (n, days, min, how) => { const s = app.simAddSkill(sim, n, "body", -1, T, 0); train(app, sim, s, days, min, how); return app.simSkillLevel(s.hours); };
  const month = make("a", 30, 60), two = make("b", 60, 60);
  assert.ok(month > 20 && month < 35, "" + month);
  assert.ok(two - month < month, "slower");
  assert.ok(make("c", 30, 60, "taught") > month);
  assert.ok(make("d", 1, 30 * 60) < month / 2, "thirty hours in one day");
  const many = app.simAddSkill(sim, "e", "body", -1, T, 0), once = app.simAddSkill(sim, "f", "body", -1, T, 0);
  for (let i = 0; i < 12; i++) app.simPracticeSkill(sim, many, 30, 1, "alone", T + i * 1000);
  app.simPracticeSkill(sim, once, 360, 1, "alone", T);
  assert.ok(Math.abs(many.hours - once.hours) < 1e-6, "short turns equal a long one");
});

test("forgetting: form goes first, half is never lost, it comes back fast", () => {
  const app = loadApp(), sim = app.normalizeLifeSim({ on: true });
  const s = app.simAddSkill(sim, "Piano", "art", 3, T, 0);
  const at = d => app.getSimSkillState(s, T + d * DAY);
  assert.equal(at(3).form, 100);
  assert.ok(at(120).form < 40 && at(120).hours > s.hours * 0.8);
  assert.ok(at(20000).hours >= s.best / 2);
  assert.ok(app.simSkillBonus(at(200)) < app.simSkillBonus(at(0)));
  const t = T + 2000 * DAY, before = app.getSimSkillState(s, t);
  train(app, sim, s, 5, 60, "alone", t);
  const after = app.getSimSkillState(s, t + 5 * DAY);
  assert.ok(after.form > 75, "" + after.form);
  assert.ok(after.hours - before.hours > 9, "three times faster");
  assert.equal(app.getSimSkillState(s, 0).form, s.form, "no clock: nothing is forgotten");
});

test("reading: practice creates and moves a skill, a wish does not; cancelled exactly", async () => {
  const app = startSim("Nom : Maya\n  Inventaire : couteau", [
    { time: { minutes: 120, quote: "deux heures" }, sim: { activity: "sport", practice: [
      { skill: "Football", family: "body", minutes: 9999, how: "taught", before: 0, quote: "Maya joue au foot" },
      { skill: "Piano", family: "art", minutes: 60, quote: "jouer du piano" }] } },
    a => { assert.match(a, new RegExp(app.skill("Football").id + " = Football")); return { time: { minutes: 60, quote: "une heure" }, sim: { practice: [{ skill: "football", minutes: 60, quote: "Maya dribble" }, { skill: "Cuisine", before: 3, minutes: 10, quote: "Maya cuisine" }] } }; }]);
  await app.turn("> Je veux jouer du piano\n\nPendant deux heures, Maya joue au foot.");
  assert.equal(app.getLifeSim().skills.length, 1);
  assert.ok(app.skill("Football").today <= 2);
  assert.match(app.page("<Hero>"), /Traits : .*\n {2}Compétences : Football \(découverte\)\n/);
  assert.match(app.notices.join(), /Nouvelle compétence : Football/);
  assert.ok(!app.getBibleTrackers().some(t => t.name === "Compétences"));
  const page = app.page("<Hero>"), skills = JSON.stringify(app.getLifeSim().skills);
  await app.turn("Une heure encore, Maya dribble. Puis Maya cuisine.");
  assert.match(app.page("<Hero>"), /Cuisine \(maîtrise\)/);
  app.undoLastBibleReading();
  assert.equal(app.page("<Hero>"), page);
  assert.equal(JSON.stringify(app.getLifeSim().skills), skills);
});

test("the player's changes survive a cancellation, deletion included", async () => {
  const app = startSim("Nom : Maya\n  Compétences : Cuisine 2 ; Épée 4 ; Piano (bases)", [{ time: { minutes: 5 } }, { time: { minutes: 5 } }]);
  await app.turn("Rien.");
  assert.equal(app.skill("Cuisine").family, "");
  app.applySimPractice(app.getLifeSim(), [{ skill: "Cuisine", family: "hand", minutes: 5, quote: "x" }], { minutes: 5, asleep: 0 }, app.skill("Cuisine").last);
  assert.equal(app.skill("Cuisine").family, "hand");
  assert.match(app.page("<Hero>"), /Compétences : Cuisine \(correct\) ; Épée \(maîtrise\) ; Piano \(bases\)/);
  await app.turn("Encore rien.");
  app.setSimSkill(app.skill("Cuisine").id, "band", "4");
  app.deleteSimSkill(app.skill("Épée").id);
  app.simSkillDraft = { name: "Jardinage", band: "3" };
  app.createSimSkill();
  const want = /Compétences : Cuisine \(maîtrise\) ; Piano \(bases\) ; Jardinage \(solide\)/;
  assert.match(app.page("<Hero>"), want);
  app.advanceLifeClock(4);
  app.undoLastBibleReading();
  app.syncSimPagesByHand();
  assert.match(app.page("<Hero>"), want);
  // By text: a level changed, a skill erased.
  const data = app.getNotebookDataForScope("bible");
  data.tabs[0].content = data.tabs[0].content.replace("Piano (bases) ; Jardinage (solide)", "Piano (excellence)");
  app.dropSimErasedTraits(data);
  app.syncSimPages(data);
  assert.match(data.tabs[0].content, /Compétences : Cuisine \(maîtrise\) ; Piano \(excellence\)/);
});

test("months in one passage; a new level is felt and serves the aspiration", async () => {
  const app = startSim("Nom : Maya", [{ time: { days: 60, minutes: 86400, quote: "Deux mois passent" }, sim: { practice: [{ skill: "Violon", family: "art", minutes: 7200, how: "taught", before: 2, quote: "Maya travaille son violon" }] } }],
    { started: true, aims: [{ id: "mastery", state: "known", real: true }] });
  await app.turn("Deux mois passent. Maya travaille son violon chaque jour.");
  const s = app.skill("Violon");
  assert.ok(s.hours > 380 && s.hours < 600, "" + s.hours);
  const sim = app.getLifeSim();
  s.hours = s.best = 655;
  app.applySimPractice(sim, [{ skill: s.id, minutes: 240, how: "taught", quote: "x" }], { minutes: 240, asleep: 0 }, s.last + DAY);
  assert.ok(sim.aims[0].progress > 0);
  assert.ok(sim.effects.some(c => c.w === "Violon"));
});

test("dice: the judge names the skill, the app counts; paused, nothing is followed", async () => {
  const app = startSim("Nom : Maya", [JSON.stringify({ needsRoll: true, dc: 12, modifier: 0, reasons: [], effort: 0, skill: "k1" })],
    { started: true, skills: [{ id: "k1", name: "Escalade", family: "body", hours: 4000, last: 0 }] });
  const f = await app.evaluateFateForAction("je grimpe");
  assert.match(app.prompts[0], /k1 = Escalade/);
  assert.equal(f.modifier, 5);
  assert.match(f.reasons[0], /Escalade, excellence \(plus facile\)/);
  assert.match(app.getSimPrompt(), /Escalade \(excellence\)/);
  app.currentBibleTrackers = app.normalizeBibleTrackers([{ page: "<Hero>", name: "Compétences", type: "level", on: false }]);
  assert.doesNotMatch(app.getSimPrompt() + app.getSimFateRule() + app.getSimReadingPart(["<Life>"], "x").text, /Escalade|"practice" :/);
});

test("card: escaped, both languages, saved data comes back the same", () => {
  for (const language of ["fr", "en"]) {
    const app = startSim("Nom : Maya", [], { started: true, skills: [{ id: "k1", name: "<img src=x>", hours: 100, last: T }, { id: "k2", name: "Chess", hours: 5 }] }, language);
    app.simUi = { skill: "k1" };
    app.simSkillDraft = { name: '"><img>' };
    app.show("<Hero>");
    app.renderSimUi();
    assert.match(app.simCardsEl.innerHTML, /Chess/);
    assert.doesNotMatch(app.simCardsEl.innerHTML, /<img|undefined|NaN/);
    const saved = app.normalizeLifeSim(app.getLifeSim(), true);
    assert.equal(JSON.stringify(app.normalizeLifeSim(JSON.parse(JSON.stringify(saved)), true)), JSON.stringify(saved));
  }
});
