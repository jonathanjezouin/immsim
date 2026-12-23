// Loads the plain functions of main.pjs ("name(args) =>" + indented body) into
// a Node sandbox, so the real app code can be tested without Perchance.
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

function extractFunctions(src) {
  const out = {};
  const re = /^(async )?([A-Za-z_$][\w$]*)\(([^\n]*?)\) =>[^\n]*\n((?:(?:[ \t][^\n]*)?\n)*)/gm;
  for (let m; (m = re.exec(src)); ) out[m[2]] = `${m[1] || ""}function ${m[2]}(${m[3]}) {\n${m[4]}\n}`;
  return out;
}

function loadApp({ language = "fr", tabs = {}, now } = {}) {
  const fns = extractFunctions(read("main.pjs") + "\n");
  const storage = { uiLanguage: language, getItem: k => storage[k] ?? null, setItem: (k, v) => { storage[k] = v; } };
  const sandbox = {
    console, localStorage: storage, codeDebug: false, aiDebug: false, bibleOptionalPrompt: "",
    literal: x => x, icon: () => "", setTimeout, clearTimeout, alert() {},
    document: { addEventListener() {}, querySelectorAll: () => [], getElementById: () => null, documentElement: { setAttribute() {} }, body: { classList: { contains: () => false } } },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("src/i18n.js"), sandbox);
  vm.runInContext(read("src/bible-lang.js"), sandbox);
  for (const [name, code] of Object.entries(fns)) vm.runInContext(code, sandbox, { filename: "main.pjs:" + name });
  sandbox.requestSaveCurrentStory = () => {};
  sandbox.currentStoryNotebookData = { tabs: Object.entries(tabs).map(([title, content]) => ({ id: title, title, content })), activeTabId: "<Hero>" };
  return sandbox;
}
module.exports = { loadApp, extractFunctions, read };
