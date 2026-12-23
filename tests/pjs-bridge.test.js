// On Perchance, src/ files do not see the names defined in main.pjs: index.html copies them
// onto window ("bridge"). These tests fail when a name used by src/ is missing from that list.
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const html = read("index.html");
const pjsNames = [...new Set([...read("main.pjs").matchAll(/^([A-Za-z_]\w*)/gm)].map(m => m[1]))];
const bridge = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// Runs the real bridge with a root that has every main.pjs name.
function bridgedNames() {
  const window = { root: Object.fromEntries(pjsNames.map(n => [n, "from " + n])) };
  vm.runInNewContext(bridge, { window });
  return pjsNames.filter(n => window[n] === "from " + n);
}

// Bare uses only: not a comment, a property (x.name), a quoted word or an object key.
function usesBareName(code, name) {
  code = code.replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");
  return [...code.matchAll(new RegExp(`(?<![\\w$."'-]|(?<!\\.\\.)\\.)${name}(?![\\w$"'-])`, "g"))]
    .some(m => !(/^\s*:/.test(code.slice(m.index + name.length)) && /[{,]\s*$/.test(code.slice(0, m.index))));
}

test("every main.pjs name used by src/ is copied onto window", () => {
  const bridged = bridgedNames();
  const missing = [];
  for (const file of [...html.matchAll(/<script src="(src\/[^"]+)"/g)].map(m => m[1]).filter(f => !f.includes("bundle"))) {
    const code = read(file);
    for (const name of pjsNames) if (!bridged.includes(name) && usesBareName(code, name)) missing.push(`${name} (${file})`);
  }
  assert.deepEqual(missing, [], "add these names to __bridgePjsGlobals in index.html");
});

test("the bridge runs before the src/ files and only lists names that exist", () => {
  assert.ok(html.indexOf("window.__bridgePjsGlobals()") < html.indexOf('<script src="src/'), "the bridge must come first");
  const listed = [...bridge.match(/names = \[([\s\S]*?)\]/)[1].matchAll(/"(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(listed.filter(n => !pjsNames.includes(n)), [], "not defined in main.pjs");
});
