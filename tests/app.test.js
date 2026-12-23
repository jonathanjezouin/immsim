const test = require("node:test"), assert = require("node:assert");
const { loadApp, appScripts, read } = require("./load-app.js");
const { start } = require("./bible-app.js");

test("every function called from an HTML attribute (onclick, onchange...) exists", () => {
  const html = read("index.html"), app = loadApp();
  const known = new Set([...[...html.matchAll(/function\s+([\w$]+)\s*\(/g)].map(m => m[1]), ...[...html.matchAll(/window\.([\w$]+)\s*=/g)].map(m => m[1])]);
  const missing = new Set();
  for (const attr of html.matchAll(/\son\w+="([^"]*)"/g))
    for (const call of attr[1].replace(/'[^']*'/g, "''").matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g))
      if (!known.has(call[1]) && !(call[1] in app) && !(call[1] in globalThis) && !["if", "for", "while", "catch", "function", "confirm", "prompt", "update" /* Perchance built-in */].includes(call[1])) missing.add(call[1]);
  assert.deepEqual([...missing], []);
});
test("every page is followed: read in one call, untouched when not concerned", async () => {
  const world = "Lieux :\n  port : brumeux";
  const app = start({ tabs: { "<World>": world, "<Plot>": "", "<Life>": "Horloge : mercredi 3 juin 2026, 14:00" }, story: "", answers: [{ time: { minutes: 10 } }] });
  await app.turn("Maya attend dix minutes.");
  assert.equal(app.prompts.length, 1);
  assert.match(app.prompts[0], /port : brumeux/);
  assert.equal(app.page("<World>"), world);
  assert.match(app.page("<Life>"), /14:10/);
  assert.equal(app.getNextBiblePassage(["<World>"], app.storySoFarEl.value), null);
});
test("older story: a page that was not ticked only catches up the recent part", () => {
  const story = Array.from({ length: 2000 }, (_, i) => `Jour ${i}.`).join("\n\n"), T = { "<Hero>": "Nom : Maya", "<World>": "Lieux : port" };
  const left = (data, from = 100) => {
    const app = start({ tabs: T, story });
    for (const t of Object.keys(T)) app.setBibleCursorAt(t, from, story);
    app.startReadingOldBiblePages(app.normalizeStoryData({ storySoFar: story, ...data }));
    return Object.keys(T).map(t => story.length - app.getBibleReadOffset(t, story));
  };
  const all = story.length - 100, short = n => n > 8900 && n <= 9000;
  assert.ok(left({}).every(short));
  assert.deepEqual(left({}, story.length - 50), [50, 50]);
  let [hero, world] = left({ storyBibleAuto_World: "1" });
  assert.ok(short(hero) && world === all);
  [hero, world] = left({ lifeSim: { on: true } });
  assert.ok(hero === all && short(world), "Hero was already followed by the simulation");
  assert.ok(left({ lifeSim: { on: true }, bibleEnabled: false }).every(short));
});
test("no error is silently swallowed", () => {
  for (const f of ["main.pjs", "index.html", ...appScripts()])
    assert.deepEqual(read(f).split("\n").filter(l => /catch\s*(\(\w+\))?\s*\{\s*\}/.test(l)), [], f);
});
test("an ignored error is shown once in the console and never thrown", () => {
  const app = loadApp(), seen = [];
  app.console = { warn: (...a) => seen.push(a[0]) };
  app.lifeLineValue = () => { throw new Error("boom"); };
  app.getHeroTabContent = () => "Nom : Maya";
  assert.equal(app.getBecomingPrompt(), "");
  assert.equal(app.getBecomingPrompt(), "");
  assert.deepEqual(seen, ["[getBecomingPrompt] ignored error:"]);
  assert.equal(app.ignoredErrors["getBecomingPrompt: boom"], 2);
});
test("no function is defined twice, and main.pjs holds no code", () => {
  const seen = {};
  for (const f of appScripts()) for (const m of read(f).matchAll(/^(?:async )?function ([\w$]+)/gm)) (seen[m[1]] ||= []).push(f);
  assert.deepEqual(Object.entries(seen).filter(([, files]) => files.length > 1), []);
  assert.doesNotMatch(read("main.pjs"), /^(async )?[\w$]+\(.*\) =>/m);
});
test("every function called by a prompt in main.pjs exists", () => {
  const app = loadApp(), missing = new Set();
  for (const block of read("main.pjs").replace(/^\s*\/\/.*$/gm, "").matchAll(/^\s+\[(\w+)\(/gm)) if (typeof app[block[1]] !== "function") missing.add(block[1]);
  assert.deepEqual([...missing], []);
});
