const test = require("node:test"), assert = require("node:assert");
const { loadApp, extractFunctions, read } = require("./load-pjs.js");

test("every function called from an HTML attribute (onclick, onchange...) exists", () => {
  const html = read("index.html"), app = loadApp();
  const known = new Set([...Object.keys(extractFunctions(read("main.pjs") + "\n")), ...[...html.matchAll(/function\s+([\w$]+)\s*\(/g)].map(m => m[1]), ...[...html.matchAll(/window\.([\w$]+)\s*=/g)].map(m => m[1])]);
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
