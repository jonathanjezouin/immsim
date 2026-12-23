// Loads the app's real scripts (in index.html order) into a Node sandbox, so they
// can be tested without Perchance.
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

const appScripts = () => [...read("index.html").matchAll(/<script src="(src\/[^"]+)"/g)].map(m => m[1]).filter(f => !f.includes("bundle"));

function loadApp({ language = "fr", tabs = {}, now } = {}) {
  const storage = { uiLanguage: language, getItem: k => storage[k] ?? null, setItem: (k, v) => { storage[k] = v; } };
  const sandbox = {
    console, localStorage: storage, codeDebug: false, aiDebug: false,
    literal: x => x, icon: () => "", setTimeout, clearTimeout, alert() {},
    document: { addEventListener() {}, querySelectorAll: () => [], getElementById: () => null, documentElement: { setAttribute() {} }, body: { classList: { contains: () => false } } },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const f of appScripts()) vm.runInContext(read(f), sandbox, { filename: f });
  sandbox.requestSaveCurrentStory = () => {};
  sandbox.currentStoryNotebookData = { tabs: Object.entries(tabs).map(([title, content]) => ({ id: title, title, content })), activeTabId: "<Hero>" };
  return sandbox;
}
module.exports = { loadApp, appScripts, read };
