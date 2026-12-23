const test = require("node:test"), assert = require("node:assert");
const B = require("../src/bible-lang.js");
const { loadApp, read } = require("./load-pjs.js");
const at = (...a) => new Date(...a).getTime();
const ENGLISH_WORDS = /\b(Clock|Weather|Schedule|Today|Duties|Money|Needs|Status|Becoming|Tastes|Pull|Energy|Food|Hygiene|until|due|overdue|none|Not discovered|Wearing|Stored|Done|Open|Name|Look|Where|Now)\b/;

const HERO_FR = "Nom : Maya\n  Besoins : Énergie 50%; Satiété 60%; Hygiène 70%\n  Statut : Ivre (jusqu'au mercredi 3 juin 2026, 16:00); Rhume (reste 10 h)\n  Humeur : calme";
const LIFE_FR = "Horloge : mercredi 3 juin 2026, 14:00\nMétéo : pluie fine\nEmploi du temps : lundi-vendredi 09:00-17:00 boulangerie\nAujourd'hui : 18:00 cours de boxe\nTâches : Rendre le livre — échéance mercredi 3 juin 2026, 15:00; Appeler Léa\nArgent : 40 €";
const HERO_EN = "Name: Maya\n  Needs: Energy 50%; Food 60%; Hygiene 70%\n  Status: Drunk (until Wed 3 Jun 2026, 16:00); Cold (10h left)\n  Now: calm";
const LIFE_EN = "Clock: Wed 3 Jun 2026, 14:00\nWeather: drizzle\nToday: 18:00 boxing\nDuties: Return the book — due Wed 3 Jun 2026, 15:00; Call Lea\nMoney: 40 €";

test("dates are read in both languages, in the forms an AI may write", () => {
  const want = at(2026, 5, 3, 14, 0);
  for (const s of ["Wed 3 Jun 2026, 14:00", "mercredi 3 juin 2026, 14:00", "mer. 3 juin 2026, 14h00", "3 juin 2026 à 14h", "2026-06-03 14:00"])
    assert.equal(B.parseDate(s)?.getTime(), want, s);
  assert.equal(B.parseDate("1er août 2026, 8:05").getTime(), at(2026, 7, 1, 8, 5));
  assert.equal(B.parseDate("31 février 2026, 10:00"), null);
  assert.equal(B.parseDate("20:00", new Date(2026, 5, 3)).getTime(), at(2026, 5, 3, 20));
});
test("every month round-trips in both languages", () => {
  for (let m = 0; m < 12; m++) for (const fr of [true, false]) {
    const d = new Date(2026, m, 1, 9, 30);
    assert.equal(B.parseDate(B.formatDate(d, fr)).getTime(), d.getTime(), B.formatDate(d, fr));
  }
});
test("an empty field does not swallow the next line", () => {
  assert.equal(B.lineValue("Besoins :\nStatut : aucun", "Needs"), "");
});
test("old English-labelled French bible becomes fully French; repeating changes nothing", () => {
  const old = "Name: Maya\n  Age / look: 24 ans, élancée\n  Becoming: curieuse\n  Pull / friction: envie ; honte\n  Inventory:\n  - une clé\n  Needs: Energy 50%; Food 60%; Hygiene 70%\n  Status: Ivre (until Wed 3 Jun 2026, 20:00); Rhume (5h left)\n  Now: none\nClock: Wed 3 Jun 2026, 14:00\nSchedule: Mon-Fri 09:00 boulangerie; Tue/Thu 18:00 cours; Mon frère le Sat 10:00\nDuties: Loyer (overdue); Livre — due Fri 5 Jun 2026, 12:00";
  const fr = B.toFrench(old);
  assert.doesNotMatch(fr, ENGLISH_WORDS);
  assert.match(fr, /Statut : Ivre \(jusqu'au mercredi 3 juin 2026, 20:00\); Rhume \(reste 5 h\)/);
  assert.match(fr, /Emploi du temps : lundi-vendredi 09:00 boulangerie; mardi\/jeudi 18:00 cours; Mon frère le samedi 10:00/);
  assert.match(fr, /Tâches : Loyer \(en retard\); Livre — échéance vendredi 5 juin 2026, 12:00/);
  assert.equal(B.toFrench(fr), fr);
});
test("language detection", () => {
  assert.ok(B.looksFrench("Name: Maya\n Look: grande, une cicatrice sur la joue"));
  assert.ok(!B.looksFrench("Name: Maya\n Look: tall, with a scar on the cheek"));
});

for (const [lang, hero, life, want] of [
  ["fr", HERO_FR, LIFE_FR, { clock: "Horloge : mercredi 3 juin 2026, 18:00", needs: "Énergie 34%; Satiété 36%; Hygiène 62%", status: "Rhume (reste 6 h)", duty: "15:00 (en retard); Appeler Léa" }],
  ["en", HERO_EN, LIFE_EN, { clock: "Clock: Wed 3 Jun 2026, 18:00", needs: "Energy 34%; Food 36%; Hygiene 62%", status: "Cold (6h left)", duty: "15:00 (overdue); Call Lea" }],
]) test(`+4h on the clock updates a bible in "${lang}" and keeps its language`, () => {
  const app = loadApp({ language: lang, tabs: { "<Hero>": hero, "<Life>": life } });
  app.advanceLifeClock(4);
  const h = app.getHeroTabContent(), l = app.getLifeTabContent();
  assert.ok(l.startsWith(want.clock + "\n"), l);
  assert.equal(B.lineValue(h, "Needs"), want.needs);
  assert.equal(B.lineValue(h, "Status"), want.status);
  assert.ok(l.includes(want.duty), l);
  if (lang === "fr") { assert.doesNotMatch(h + l + app.lifeClockNote, ENGLISH_WORDS); }
  app.advanceLifeClock("morning");
  assert.equal(B.lineValue(app.getLifeTabContent(), "Today"), lang === "fr" ? "aucun" : "none");
});

test("French mode: nothing sent to the AI about the bible asks for English", () => {
  const app = loadApp({ tabs: { "<Hero>": HERO_FR + "\n  Évolution : curieuse de boxe", "<Cast>": "Nom : Léa\n  Traits : Courageuse ; têtue", "<Life>": LIFE_FR } });
  const texts = [app.getCombinedStoryBibleText(), app.getLifeRhythmPrompt(), app.getBecomingPrompt(), app.getNpcTraitsPrompt()];
  for (const t of ["<Hero>", "<Cast>", "<Outfit>", "<World>", "<Plot>", "<Life>"]) {
    app.generatingBibleSectionName = t;
    texts.push(app.bibleSectionFormat(t), app.bibleTimeTickInstruction(), app.bibleBecomingInstruction());
  }
  assert.ok(texts.slice(0, 5).every(Boolean));
  for (const t of texts) { assert.doesNotMatch(t, ENGLISH_WORDS); assert.doesNotMatch(t, /<(Hero|Cast|Outfit|World|Plot|Life)>/); }
  assert.match(texts[3], /Léa: Courageuse ; têtue/);
  // Every label of the reference format can be read back by the app.
  const labels = Object.values(B.LABELS_FR);
  app.bibleSectionFormat("<Hero>").split("\n").forEach(l => assert.ok(labels.includes(l.split(" :")[0].trim()), l));
});
test("every [call()] inside the French updater prompt exists", () => {
  const src = read("main.pjs"), app = loadApp();
  const block = src.slice(src.indexOf("bibleAutoUpdatePromptFr //"), src.indexOf("getBibleAutoUpdatePrompt() =>"));
  for (const m of block.matchAll(/\[([\p{L}\d_$]+)\(/gu)) assert.equal(typeof app[m[1]], "function", m[1]);
});
test("opening a story: old French bible is converted, English one is untouched", () => {
  const app = loadApp();
  app.normalizeStoryData = d => d;
  app.updateNotepadForCurrentStory = () => {};
  const open = c => { app.applyNotebookSettingsFromStoryData({ notebook: { tabs: [{ id: "h", title: "<Hero>", content: c }] } }); return app.getHeroTabContent(); };
  assert.equal(open("Name: Maya\n  Look: grande, une cicatrice à la joue"), "Nom : Maya\n  Apparence : grande, une cicatrice à la joue");
  const en = "Name: Maya\n  Look: tall, with a scar on the cheek";
  assert.equal(open(en), en);
});
test("bible text sent to the story AI is never stale after an update", () => {
  const app = loadApp({ tabs: { "<Hero>": "Nom : Maya" } });
  app.getCombinedStoryBibleText();
  app.setNotebookDataForScope("bible", { tabs: [{ id: "h", title: "<Hero>", content: "Nom : Zoé" }] });
  app.getCombinedStoryBibleText(true);
  assert.match(app.getCombinedStoryBibleText(), /Zoé/);
});
test("page names are translated but storage keys are not", () => {
  const app = loadApp({ tabs: { "<Hero>": "x" } });
  assert.equal(app.getBiblePageLabel("<Hero>"), "Héros");
  assert.equal(app.getActiveBibleTitle(), "<Hero>");
});
test("auto-update: an AI answer with English labels is stored in French, and can be reverted", async () => {
  const app = loadApp({ tabs: { "<Life>": LIFE_FR } });
  Object.assign(app, {
    generatingBibleSection: {}, lastBibleGenerationData: {}, currentAutoBibleGeneration: {}, currentBibleCursors: {}, currentStoryId: 1,
    storySoFarEl: { value: "Maya marche deux heures sous la pluie." },
    closeNotepadPanel() {}, getBibleAutoUpdatePrompt: () => "prompt",
    ai: async ({ onChunk }) => { onChunk({ textChunk: "Clock: Wed 3 Jun 2026, 16:00\nWeather: orage\nToday: none" }); return { stopReason: "end" }; },
  });
  await app.autoUpdateBibleSection({ title: "<Life>" });
  assert.equal(app.getLifeTabContent(), "Horloge : mercredi 3 juin 2026, 16:00\nMétéo : orage\nAujourd'hui : aucun");
  assert.equal(app.revertLastAutoBibleUpdates(), 1);
  assert.equal(app.getLifeTabContent(), LIFE_FR);
});
