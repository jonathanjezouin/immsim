// Trait catalogue: screen, own reset, reserve, wording; temperature and fate texts.
const test = require("node:test");
const assert = require("node:assert/strict");
const { start, LIFE, HERO, CAST } = require("./bible-app.js");

function open(sim = {}, language = "fr") {
  const app = start({ tabs: { "<Hero>": HERO, "<Life>": LIFE, "<Cast>": CAST }, story: "Maya marche.", language });
  const el = () => ({ hidden: true, innerHTML: "", style: {}, contains: () => false, querySelectorAll: () => [] });
  const store = { uiLanguage: language };
  app.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  Object.assign(app, { simTraitsModalEl: el(), simTraitsBodyEl: el(), notices: [], showStoryDriveNotice: m => app.notices.push(m), confirm: () => true });
  app.currentLifeSim = app.normalizeLifeSim({ on: true, started: true, eventAt: 9e15, ...sim });
  app.syncSimPagesByHand();
  return app;
}
const BOX = { categories: [{ name: "Boxeurs", about: "les boxeurs" }], traits: [
  { m: "Encaisse", category: "Boxeurs", def: "prend les coups", opposite: "Esquive toujours" }, { m: "Esquive toujours", category: "Boxeurs", def: "recule" }] };
const names = app => [...app.getLifeSim().customTraits].map(t => t.m).join();

test("the screen lists every trait and works before the story starts", () => {
  const app = open({ started: false });
  app.openSimTraits();
  assert.equal(app.simTraitsModalEl.hidden, false);
  assert.equal(app.simTraitsBodyEl.innerHTML.match(/traitRow"/g).length, app.getSimTraits().length);
  assert.doesNotMatch(app.simTraitsBodyEl.innerHTML, /undefined|\bnull\b/);
  app.openSimTraitRow("prudence");
  assert.match(app.simTraitsBodyEl.innerHTML, /value="Prudent"[^]*Incompatible avec[^]*Audacieu/);
});

test("by hand: a trait in a new category, no duplicate", () => {
  const app = open();
  app.simTraitDraft = { m: "Superstitieux", f: "Superstitieuse", def: "suit ses rituels", family: "new", category: "Marins", about: "les marins" };
  app.addSimTraitByHand();
  assert.equal(names(app), "Superstitieux");
  assert.equal(app.getLifeSim().customFamilies[0].name, "Marins");
  app.simTraitDraft = { m: "superstitieuse", def: "x", family: "temper" };
  app.addSimTraitByHand();
  assert.equal(names(app), "Superstitieux");
  assert.match(app.notices.at(-1), /existe déjà/);
});

test("reworded: the pages follow, the old name is understood, back to the original", () => {
  const app = open();
  app.giveSimTrait("prudence", "hero");
  assert.match(app.page("<Hero>"), /Prudent/);
  app.setSimTraitWords("prudence", "m", "Circonspect");
  app.setSimTraitWords("prudence", "f", "Circonspecte");
  app.setSimTraitWords("prudence", "def", "ne croit personne");
  assert.match(app.page("<Hero>"), /Circonspect/);
  assert.doesNotMatch(app.page("<Hero>"), /Prudent/);
  assert.equal(app.simTraitByName("Prudente").id, "prudence");
  assert.equal(app.simTraitDef("prudence"), "ne croit personne");
  app.setSimTraitWords("prudence", "m", "Audacieux");
  assert.equal(app.simTrait("prudence").frM, "Circonspect", "name already taken");
  app.resetSimTraitWords("prudence");
  assert.match(app.page("<Hero>"), /Prudent/);
  assert.doesNotMatch(app.page("<Hero>"), /Circonspect/);
  assert.equal(app.getLifeSim().traitEdits.length, 0);
});

test("saved with the story, own reset, reserve for other stories", () => {
  const app = open();
  app.addSimCustomTraits(app.getLifeSim(), BOX);
  app.setSimTraitWords("prudence", "m", "Circonspect");
  const saved = JSON.parse(JSON.stringify(app.getLifeSim()));
  app.setCurrentLifeSim(app.normalizeLifeSim(saved, true));
  assert.equal(names(app), "Encaisse,Esquive toujours");
  assert.equal(app.simTrait("prudence").frM, "Circonspect");
  app.giveSimTrait(app.getLifeSim().customTraits[0].id, "hero");
  app.clearSimCustom();
  assert.equal(names(app), "");
  assert.equal(app.getLifeSim().customFamilies.length + app.getLifeSim().traitEdits.length, 0);
  assert.doesNotMatch(app.page("<Hero>"), /Encaisse/);
  // Another story.
  app.setCurrentLifeSim(app.normalizeLifeSim({ on: true }, false));
  assert.equal(names(app), "");
  assert.equal(app.getSimTraitReserve().length, 2);
  app.takeSimTraits("all");
  const [a, b] = app.getLifeSim().customTraits;
  assert.equal(a.opposite, b.id);
  assert.equal(app.getLifeSim().customFamilies[0].about, "les boxeurs");
  assert.equal(app.getSimTraitReserve().length, 0);
});

test("temperature next to the date", () => {
  const app = open(), t = w => app.getLifeTemperature(w);
  assert.equal(t("pluie fine, 14 °C"), "14 °C");
  assert.equal(t("neige, −3°"), "-3 °C");
  assert.equal(t("clear, 60°F"), "60 °F");
  assert.equal(t("nuageux, 12-14 °C"), "14 °C");
  assert.equal(t("pluie"), "");
  app.getLifeSim().scene = app.normalizeSimScene({ degrees: 21 });
  assert.equal(t("neige, −3°"), "21 °C", "where the hero is");
  assert.equal(app.normalizeSimScene({}).degrees, null);
});

test("no roll: the reason follows the language", () => {
  assert.equal(open().formatFateStatusLine({ reason: "fate.whyNoAction" }), "🎲 Pas de lancer — aucune action risquée");
  assert.match(open({}, "en").formatFateStatusLine({ reason: "fate.whyNoAction" }), /No roll — no risky action/);
});

const hero = (...traits) => ({ hero: { gender: "f", traits: traits.map(([id, state]) => ({ id, state })) } });
test("a trait without opposite can be fought", () => {
  const app = open(hero(["revenge", "known"])), sim = app.getLifeSim();
  app.simSetStance(sim, "revenge", "fight");
  assert.equal(sim.struggles.length, 1);
  assert.match(app.describeSimTrait(sim.hero.traits.find(t => t.id === "revenge"), sim).extra, /1\/5\) : en prend conscience/);
});

test("gaining a hidden trait among those ticked", () => {
  const app = open(hero(["prudence", "known"], ["warmth", "hidden"])), sim = app.getLifeSim(), ids = () => sim.hero.traits.map(t => t.id).join();
  const before = ids(), html = app.renderSimGain(sim);
  assert.match(html, /disabled[^>]*'audacity'/, "opposed to a known trait");
  assert.doesNotMatch(html, /disabled[^>]*'(coldness|warmth)'/, "the hidden one is not betrayed");
  app.tickSimGain("curiosity", true);
  app.drawSimGain();
  assert.equal(ids(), before, "one is not a draw");
  app.tickSimGain("audacity", true);
  app.drawSimGain();
  assert.equal(ids(), before, "an opposed one does not count");
  app.tickSimGain("coldness", true);
  const snap = app.simSnapshot(sim);
  app.drawSimGain();
  const got = sim.hero.traits.find(t => t.id === "curiosity");
  assert.equal(got.state, "hidden");
  assert.doesNotMatch(app.page("<Hero>") + app.notices.join(), /Curieu/);
  app.simRestore(sim, snap);
  assert.ok(sim.hero.traits.some(t => t.id === "curiosity"), "kept when a passage is redone");
  assert.ok(app.normalizeLifeSim(sim, true).hero.traits.find(t => t.id === "curiosity").hand);
});
