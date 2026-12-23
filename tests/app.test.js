const test = require("node:test"), assert = require("node:assert");
const { loadApp, appScripts, read } = require("./load-app.js");

test("every function called from an HTML attribute (onclick, onchange...) exists", () => {
  const html = read("index.html"), app = loadApp();
  const known = new Set([...[...html.matchAll(/function\s+([\w$]+)\s*\(/g)].map(m => m[1]), ...[...html.matchAll(/window\.([\w$]+)\s*=/g)].map(m => m[1])]);
  const missing = new Set();
  for (const attr of html.matchAll(/\son\w+="([^"]*)"/g))
    for (const call of attr[1].replace(/'[^']*'/g, "''").matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g))
      if (!known.has(call[1]) && !(call[1] in app) && !(call[1] in globalThis) && !["if", "for", "while", "catch", "function", "confirm", "prompt", "update" /* Perchance built-in */].includes(call[1])) missing.add(call[1]);
  assert.deepEqual([...missing], []);
});
test("the auto-update checkboxes are saved with the story", () => {
  const app = loadApp();
  app.localStorage.storyBibleAutoCheckbox_Life = "1";
  const saved = app.getBibleAutoFields(t => app.localStorage[app.getBibleAutoKey(t)]);
  assert.equal(saved.storyBibleAuto_Life, "1");
  assert.deepEqual(Object.keys(saved), ["Hero", "Cast", "Outfit", "World", "Plot", "Life"].map(n => "storyBibleAuto_" + n));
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
