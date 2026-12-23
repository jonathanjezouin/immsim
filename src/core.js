// Language, error reporting and small shared helpers.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

// v2.8.1: re-run the root→window bridge from index.html (covers the case where
// window.root was not ready when the first script in index.html ran).
try { if(window.__bridgePjsGlobals) window.__bridgePjsGlobals(); } catch(e) { console.error(e); }

// ─── UI language (English default, French optional; see src/i18n.js) ───
// UI chrome is translated, and generated content follows the UI language via
// dedicated prompts. The Story Bible is fully French in French mode: labels,
// dates and keywords are handled by src/bible-lang.js, which reads both
// languages. Internal only, always English: tab ids (<Hero>...), JSON keys,
// stop sequences.
// For errors the app survives (a fallback is used): shows each one once in the
// browser console instead of hiding it. An empty catch must say why in a comment.
function logIgnoredError(error, where) {
  try {
    window.ignoredErrors = window.ignoredErrors || {};
    let key = where + ": " + (error?.message ?? error);
    window.ignoredErrors[key] = (window.ignoredErrors[key] || 0) + 1;
    if(window.ignoredErrors[key] === 1) console.warn("[" + where + "] ignored error:", error);
  } catch(e) { /* logging must never break the app */ }
}

function uiT(key, params) {
  try {
    if(window.__uiT) return window.__uiT(key, params);
  } catch(e) { logIgnoredError(e, "uiT"); }
  return key;
}

function getUiLanguage() {
  try { return localStorage.getItem("uiLanguage") === "fr" ? "fr" : "en"; } catch(e) { /* expected: storage blocked: English */ return "en"; }
}

function isCurrentStoryEmptyForUiLanguage() {
  try {
    if((storyOverviewEl?.value || "").trim()) return false;
    if((window.storySoFarEl?.value || "").trim()) return false;
    if((whatHappensNextEl?.value || "").trim()) return false;
    if((storyArcInstructionEl?.value || "").trim()) return false;
    if(window.currentStoryDrive) return false;
    if((window.currentSharedIntroMessage || "").trim()) return false;
    let data = getNotebookDataForScope("bible");
    let tabs = data?.tabs || [];
    let activeTab = tabs.find(t => t.id === data?.activeTabId);
    let editorVal = null;
    try { if(window.notepadEditorEl && !window.notepadLoadingContent) editorVal = window.notepadEditorEl.value || ""; } catch(e) { logIgnoredError(e, "isCurrentStoryEmptyForUiLanguage"); }
    if(tabs.some(t => (((t === activeTab) && editorVal !== null) ? editorVal : (t.content || "")).trim())) return false;
    return true;
  } catch(e) { logIgnoredError(e, "isCurrentStoryEmptyForUiLanguage"); return false; }
}

function refreshUiLanguageDynamicTexts() {
  try {
    if(typeof generateBtn !== "undefined" && generateBtn && !window.currentlyGenerating) {
      generateBtn.textContent = (window.storySoFarEl?.value || "").trim() ? uiT("gen.continueStory") : uiT("gen.newStory");
    }
  } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { updateOverviewToggleText(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { if(typeof storySoFarEl !== "undefined" && storySoFarEl) storySoFarEl.placeholder = uiT("story.placeholder"); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { if((window.storySoFarEl?.value || "").length > 1000) whatHappensNextEl.placeholder = uiT("whn.placeholderLong"); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { if(storyArcInstructionEl) storyArcInstructionEl.placeholder = (window.innerWidth < 450 ? uiT("arc.placeholderShort") : uiT("arc.placeholder")); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { updateLifeHud(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { updateStoryDriveUI(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { renderStoryDriveModal(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { renderTrackersModal(""); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { renderNotepadTabs(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { renderMediaSelectOptions(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { updateFateUI(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { updateCurrentStoryTitleDisplay(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
  try { if(typeof window.updateUiLanguageGate === "function") window.updateUiLanguageGate(); } catch(e) { logIgnoredError(e, "refreshUiLanguageDynamicTexts"); }
}

async function clearAllCurrentStory() {
  let ok = false;
  try { ok = await confirmAsync(uiT("clearAll.confirm"), {}); } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); ok = false; }
  if(!ok) return;
  // Preserve the current story settings; only the story content is erased.
  let blank = getBlankStoryData();
  let sim = getLifeSim();
  try {
    blank.lifeSim = normalizeLifeSim({on: sim.on, level: sim.level, pool: sim.pool, needs: sim.needs}, false);
    blank.storyPerspective = storyPerspectiveSelectEl.value;
    blank.difficultyMode = difficultyModeEl.value;
    blank.storyWritingStyle = storyWritingStyleSelectEl.value;
    blank.storyWritingStyleResponseInput = storyWritingStyleResponseInputEl.value;
    blank.storyWritingStyleCustomInput = storyWritingStyleCustomInputEl.value;
    blank.storyWritingLength = storyWritingLengthEl.value;
    blank.welcomeComplete = localStorage.welcomeComplete || "";
    Object.assign(blank, getBibleAutoFields(t => localStorage[getBibleAutoKey(t)]));
  } catch(e) { console.error(e); }
  loadChatDataIntoInputAreas(blank);
  try { if(typeof storyBeginBtn !== "undefined" && storyBeginBtn) { storyBeginBtn.hidden = false; storyBeginBtn.disabled = false; storyBeginBtn.textContent = uiT("story.begin"); } } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { if(typeof storyGenerationAreaEl !== "undefined") storyGenerationAreaEl.hidden = true; } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { if(typeof storyBeginOptionsCtn !== "undefined") storyBeginOptionsCtn.hidden = false; } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { window.currentStoryDrive = null; window.storyDriveRevealed = false; window.lastStoryDriveJudgedKey = ""; window.storyDriveSeedDraft = ""; window.currentBibleCursors = {}; window.lastBibleReading = null; window.bibleCursorsBeforeParagraphDelete = null; } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { window.generatingBibleSection = {}; } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { localStorage.dieRoll = ""; localStorage.storyArcInstruction = ""; } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { clearFateStatus(""); } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { if(typeof fateStatusEl !== "undefined" && fateStatusEl) fateStatusEl.hidden = true; } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { if(typeof whatHappensNextSuggestionsCtn !== "undefined" && whatHappensNextSuggestionsCtn) whatHappensNextSuggestionsCtn.style.display = "none"; } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try {
    ensureStoryManager();
    let entry = getMetaEntryById(window.storyManager?.currentId);
    if(entry) { entry.title = "Untitled story"; entry.autoNameAttempted = false; entry.lastEditTime = Date.now(); requestMetaSaveDebounced({debounceMs:200}); }
  } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { updateCurrentStoryTitleDisplay(); } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { updateStoryDriveUI(); } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  requestSaveCurrentStory({immediate:true});
  try { if(typeof window.updateUiLanguageGate === "function") window.updateUiLanguageGate(); } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
  try { if(typeof storyDriveNoticeEl !== "undefined" && storyDriveNoticeEl) showStoryDriveNotice(uiT("clearAll.done")); } catch(e) { logIgnoredError(e, "clearAllCurrentStory"); }
}

//////////////////////////////////////////////////////////////
// These are the instructions to the AI. You can edit them  //
// and save your own copy of this generator. Just make sure //
// to keep the 'indent' levels the same (i.e. number of     //
// spaces before the start of each line).                   //
//////////////////////////////////////////////////////////////

// Note that any line with double slash before it is ignored. You can use them for notes (like the one you're reading right now), or for temporarily removing some lines when testing stuff (like you see with some lines below).

function escapeHtml(text) {
  if(text === null || text === undefined) return "";
  return String(text).replace(/[<>&"]/g, m => ({"<":"&lt;","&":"&amp;",">":"&gt;",'"':"&quot;"}[m]));
}

async function confirmAsync(message, opts) {
  if(!opts) opts = {};
  if(!message) message = uiT("common.confirmDefault")
  return new Promise(resolve => {
    const overlay = Object.assign(document.createElement("div"), { tabIndex: 0 });
    overlay.style.cssText = `position:fixed;inset:0;z-index:99999999;display:grid;place-items:center;background-color:rgba(0,0,0,.65);font:16px/1.4 system-ui`;
    overlay.innerHTML = `<div style="text-align:left !important;max-width:min(97vw, 450px);padding:15px;border-radius:8px;background-color:light-dark(#fff,#222);color:light-dark(#000,#fff);box-shadow:0 2px 8px rgba(0,0,0,.2);">
      <p style="margin:0 0 20px;white-space:pre-wrap;">${message.replace(/[<>&]/g, m => ({"<":"&lt;","&":"&amp;",">":"&gt;"}[m]))}</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button ${opts.hideCancel ? "hidden" : ""} style="padding:6px 16px;border:1px solid light-dark(#ccc,#555);border-radius:6px;background-color:light-dark(#f6f6f6,#333);color:inherit;cursor:pointer;">${uiT("common.cancel")}</button>
        <button autofocus style="padding:6px 16px;border:none;border-radius:6px;background-color:light-dark(#1677ff,#2b87ff);color:#fff;cursor:pointer;">${uiT("common.okay")}</button>
      </div>
    </div>`;
    const [cancelBtn, okBtn] = overlay.querySelectorAll("button");
    const finish = val => { overlay.remove(); resolve(val); };
    cancelBtn.onclick = () => finish(false);
    okBtn.onclick = () => finish(true);
    overlay.onkeydown = e => {
      if (e.key === "Escape") finish(false);
      else if (e.key === "Enter") finish(true);
    };
    document.body.append(overlay);
    overlay.focus({ preventScroll: true }); // enables Esc handling immediately
  });
}
