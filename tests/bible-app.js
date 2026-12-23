// A story with a scripted AI, shared by the bible tests.
const { loadApp } = require("./load-app.js");

const LIFE = "Horloge : mercredi 3 juin 2026, 14:00\nMétéo : pluie\nAujourd'hui : 18:00 cours\nTâches : Rendre le livre — échéance mercredi 3 juin 2026, 15:00 ; Appeler Léa\nArgent : 50 € ; salaire le 30\nCourses : lait ; pain";
const HERO = "Nom : Maya\n  Traits : Courageuse\n  Inventaire :\n    couteau\n  Besoins : Énergie 80% ; Satiété 40% ; Hygiène 70%\n  Statut : Ivre (jusqu'au mercredi 3 juin 2026, 15:00)";
const CAST = "Nom : Léa\n  Statut : actif\n  Relation / envie : amie";

// answers: one per AI call; an answer may be a function of the prompt.
function start({ tabs, story, answers = [], language = "fr" }) {
  const app = loadApp({ tabs, language });
  const el = () => ({ hidden: false, disabled: false, value: "", style: {} });
  Object.assign(app, {
    generatingBibleSection: {}, currentAutoBibleGeneration: {}, currentBibleCursors: {}, currentStoryId: 1, bibleUpdateEpoch: 0,
    storySoFarEl: { value: story }, storyOverviewEl: { value: "" }, storyBibleAutoUpdateCheckBox: el(), bibleTrackersBodyEl: el(), bibleTrackersModalEl: el(), notepadEditorEl: el(), storyBibleGenerateBtn: el(), storyBibleRegenBtn: el(), storyBibleDeleteBtn: el(), storyBibleStopBtn: el(),
    storyBibleLoader: el(), closeNotepadBtn: el(), notepadTabsSelectEl: el(), prompts: [], alerts: [], prompt: () => "",
    getBibleAutoUpdatePrompt: () => "create", console: { ...console, info() {}, warn() {} },
  });
  app.alert = m => app.alerts.push(m);
  app.ai = async ({ instruction, onChunk }) => {
    app.prompts.push(instruction);
    let a = answers.shift();
    if (typeof a === "function") a = await a(instruction);
    if (a === undefined) throw new Error("unexpected AI call");
    onChunk({ textChunk: typeof a === "string" ? a : JSON.stringify(a) });
    return { stopReason: "end" };
  };
  app.getTrackerSuggestions().asked = true;
  for (const t of Object.keys(tabs)) app.localStorage[app.getBibleAutoKey(t)] = "1";
  app.page = t => app.getNotebookDataForScope("bible").tabs.find(x => x.title === t).content;
  app.show = t => { app.currentStoryNotebookData.activeTabId = t; app.notepadEditorEl.value = app.page(t); };
  app.show(Object.keys(tabs)[0]);
  app.turn = async text => { app.storySoFarEl.value += (app.storySoFarEl.value ? "\n\n" : "") + text; app.readBibleAfterGeneration(); await app.bibleAutoUpdateChain; };
  return app;
}
module.exports = { start, LIFE, HERO, CAST };
