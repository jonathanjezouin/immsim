// How many times the AI is asked, and what the player sees meanwhile.
const { test } = require("node:test");
const assert = require("node:assert");
const { start, LIFE } = require("./bible-app.js");
const PAGES = { "<Hero>": "Nom : Maya\n  Lieu : port", "<Cast>": "Nom : Karim\n  Statut : actif", "<Outfit>": "Tenue portée : aucun", "<World>": "Lieu : port", "<Plot>": "En cours : la dette", "<Life>": LIFE };
const OLD = Array.from({ length: 60 }, (_, i) => `Maya marche ${i}.`).join("\n\n");
const make = (tabs, answers, { story = OLD, sim = true, offsets = {} } = {}) => {
  const app = start({ tabs: { ...PAGES, ...tabs }, story, answers });
  if (sim) app.currentLifeSim = app.normalizeLifeSim({ on: true, started: true });
  app.showStoryDriveNotice = () => {};
  for (const t of Object.keys(PAGES)) if (offsets[t] !== null) app.setBibleCursorAt(t, offsets[t] ?? story.length, story);
  return app;
};
const OK = { time: { minutes: 5 } };

test("empty World and Plot are filled by the usual reading, without any other call", async () => {
  const app = make({ "<World>": "", "<Plot>": "" }, [OK, a => {
    assert.match(a, /<Monde>[^\n]*\n\(page vide/);
    return { ...OK, adds: [{ page: "World", after: "", text: "Lieu : le phare — désert", quote: "atteint le phare" }, { page: "Plot", after: "", text: "En cours : la lumière éteinte", quote: "la lumière est éteinte" }] };
  }]);
  await app.turn("Maya attend.");
  await app.turn("Maya atteint le phare ; la lumière est éteinte.");
  assert.equal(app.prompts.length, 2);
  assert.equal(app.page("<World>"), "Lieu : le phare — désert");
  assert.equal(app.page("<Plot>"), "En cours : la lumière éteinte");
});
test("World and Plot never written: asked once, together, with what the other pages say", async () => {
  const app = make({ "<World>": "", "<Plot>": "" }, [a => {
    assert.match(a, /=== MONDE ===[^]*=== INTRIGUE ===/);
    assert.doesNotMatch(a, /=== (HÉROS|VIE|PERSONNAGES) ===/);
    assert.match(a, /PAGES DÉJÀ ÉCRITES[^]*Nom : Maya/);
    return "## Monde\nLieu : port — brumeux\n## Intrigue\naucun";
  }, OK], { offsets: { "<World>": null, "<Plot>": null } });
  await app.turn("Maya attend.");
  await app.turn("Maya attend.").catch(() => {});
  assert.match(app.page("<World>"), /^Lieu : port — brumeux/);
  assert.equal(app.prompts.filter(p => /=== MONDE/.test(p)).length, 1);
});
test("a required page forgotten is asked again, alone", async () => {
  const app = make({ "<Hero>": "", "<Life>": "", "<World>": "" }, ["=== MONDE ===\nLieu : port\n=== VIE ===\nHorloge : mercredi 3 juin 2026, 14:00", a => {
    assert.match(a, /=== HÉROS ===/);
    assert.doesNotMatch(a, /=== (MONDE|VIE) ===/);
    return "Nom : Maya\n  Lieu : port";
  }, OK]);
  await app.turn("Maya attend.");
  assert.match(app.page("<Hero>"), /^Nom : Maya\n/);
  assert.match(app.page("<Life>"), /^Horloge : mercredi 3 juin 2026, 14:0/);
});
test("late pages catch up in one call, then everything is read together", async () => {
  const app = make({}, [a => {
    assert.match(a, /<Monde> a déjà lu le début du passage[^\n]*« Maya marche 1\d\./);
    assert.doesNotMatch(a, /<Vie> — /, "its time would count twice");
    return { edits: [{ id: "W1", old: "", new: "déjà lu", quote: "Maya marche 2" }, { id: "P1", old: "", new: "une piste", quote: "Maya marche 2" }, { id: "W1", old: "", new: "du neuf", quote: "Maya marche 50" }] };
  }, a => { for (const p of ["Héros", "Monde", "Intrigue", "Vie"]) assert.match(a, new RegExp(`<${p}> — `)); return OK; }], { offsets: { "<Hero>": 160, "<World>": 160, "<Plot>": 0 } });
  await app.turn("Maya attend.");
  assert.equal(app.prompts.length, 2);
  assert.equal(app.page("<World>"), "Lieu : port; du neuf", "what it had already read is refused");
  assert.equal(app.page("<Plot>"), "En cours : la dette; une piste");
  assert.match(app.page("<Life>"), /14:05/);
  assert.equal(app.getNextBiblePassage(Object.keys(PAGES), app.storySoFarEl.value), null);
});
test("without the Life page, pages at different points need one call", () => {
  const app = make({}, [], { offsets: { "<Hero>": 160, "<World>": 320, "<Plot>": 0 } }), next = app.getNextBiblePassage(["<Hero>", "<World>", "<Plot>"], OLD);
  assert.deepEqual([...next.titles], ["<Hero>", "<World>", "<Plot>"]);
  assert.equal(next.end, OLD.length);
  assert.deepEqual(Object.keys(next.ahead), ["<Hero>", "<World>"]);
});
test("one spinner, on the Bible button; badges appear together at the end", async () => {
  const button = (page, spans) => { const set = new Set(); return { dataset: page ? { biblePage: page } : {}, title: "", disabled: false, getAttribute: () => null, querySelector: s => spans[s] || null, classList: { toggle: (c, on) => on ? set.add(c) : set.delete(c), has: c => set.has(c) } }; };
  const pages = ["Hero", "Cast", "Outfit", "World", "Plot", "Life"].map(p => button(p, { ".bibleQuickIcon": { innerHTML: "own" }, ".bibleQuickDot": {} })), bible = button("", { ".bibleQuickIcon": { innerHTML: "" } });
  const seen = [], look = app => seen.push([bible.classList.has("isGenerating"), pages.filter(b => b.classList.has("hasUnseenUpdate")).map(b => b.dataset.biblePage).join()]);
  const app = make({}, [() => { look(app); return { ...OK, edits: [{ id: "P1", old: "", new: "une piste", quote: "Maya marche 50" }] }; }, () => { look(app); return OK; }], { offsets: { "<Plot>": 160 } });
  app.document.body ??= { classList: { contains: () => false } };
  app.bibleQuickBarEl = { querySelectorAll: () => pages, querySelector: () => bible };
  app.icon = n => n;
  await app.turn("Maya attend.");
  app.updateBibleQuickBar();
  look(app);
  assert.deepEqual(seen, [[true, ""], [true, ""], [false, "Hero,Cast,Plot,Life"]]);
  assert.equal(bible.querySelector(".bibleQuickIcon").innerHTML, "book");
  assert.ok(pages.every(b => b.querySelector(".bibleQuickIcon").innerHTML === "own" && !b.disabled));
});
