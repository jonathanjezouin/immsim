// Story Bible panel, tabs, editor and quick bar.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

function isNotepadPanelOpen() {
  try {
    if(document.body.classList.contains("notepadOpen")) return true;
    if(typeof notepadPanel !== "undefined" && notepadPanel && !notepadPanel.hidden) return true;
  } catch(e) { logIgnoredError(e, "isNotepadPanelOpen"); }
  return false;
}

function isBibleTabBeingViewed(tab) {
  try {
    if(!tab || !isNotepadPanelOpen()) return false;
    let data = getNotebookDataForScope("bible");
    let active = (data.tabs || []).find(t => t.id === data.activeTabId);
    return !!active && (active.id === tab.id || active.title === tab.title);
  } catch(e) { logIgnoredError(e, "isBibleTabBeingViewed"); return false; }
}

function applyNotebookSettingsFromStoryData(data) {
  data = normalizeStoryData(data);
  window.currentStoryNotebookData = normalizeNotebookData(data.notebook);
  // Older French stories were saved with English labels: show them in French.
  // Stories written in English are left as they are.
  for(let tab of window.currentStoryNotebookData.tabs) {
    if(!tab.title.startsWith("<") || !window.BibleLang.looksFrench(tab.content)) continue;
    tab.content = localizeBibleText(tab.content);
    tab.unseenLines = tab.unseenLines.map(l => localizeBibleText(l));
  }
  if(typeof updateNotepadForCurrentStory === "function") updateNotepadForCurrentStory();
}

function getNotebookScope() {
  const allowedScopes = ["bible"];
  return allowedScopes.includes(window.notepadScope) ? window.notepadScope : "bible";
}

function getNotebookDataForScope(scope) {
  if (codeDebug) console.log("getNotebookDataForScope")
  const allowedScopes = ["bible"];
  scope = (allowedScopes.includes(scope)) ? scope : "bible";
  let data = (scope === "app") ? window.appNotebookData : window.currentStoryNotebookData;
  return normalizeNotebookData(data);
}

function setNotebookDataForScope(scope, data) {
  scope = (scope === "app") ? "app" : "story";
  let normalized = normalizeNotebookData(data);
  if(scope === "app") window.appNotebookData = normalized;
  else window.currentStoryNotebookData = normalized;
  return normalized;
}

function ensureNotepadEditor() {
  if(window.notepadEditorEl) return window.notepadEditorEl;
  if(typeof notepadEditorCtn === "undefined") return null;
  window.notepadEditorEl = createTextEditor({
    textStyleRules: getStoryTextStyleRules(),
  });
  notepadEditorEl.id = "notepadEditorEl";
  notepadEditorEl.class = "text";
  notepadEditorEl.placeholder = uiT("bible.notesPh");
  notepadEditorEl.style.cssText = "width:100%; height:100%; min-height:0; max-height:none; display:block; resize:none;";
  notepadEditorCtn.innerHTML = "";
  notepadEditorCtn.appendChild(notepadEditorEl);
  notepadEditorEl.addEventListener("input", function() {
    if(window.notepadLoadingContent) return;
    try { clearBibleViewHighlight(); } catch(e) { logIgnoredError(e, "ensureNotepadEditor"); }
    clearTimeout(window.notepadSaveDebounceTimeout);
    window.notepadSaveDebounceTimeout = setTimeout(() => {
      saveNotepadEditorToActiveTab();
    }, 350);
  });
  return notepadEditorEl;
}

function saveNotepadEditorToActiveTab() {
  if (codeDebug) console.log("saveNotepadEditorToActiveTab");
  if(!window.notepadEditorEl) return;
  let scope = getNotebookScope();
  let data = getNotebookDataForScope(scope);
  let active = data.tabs.find(t => t.id === data.activeTabId) || data.tabs[0];
  if(active) {
    // A page written by hand describes the story as it is now: start following from here.
    if(!(active.content || "").trim() && (window.notepadEditorEl.value || "").trim() && !window.currentBibleGeneration) advanceBibleCursorToEnd(active.title, storySoFarEl.value);
    active.content = window.notepadEditorEl.value || "";
    active.lastEditedTime = Date.now();
  }
  setNotebookDataForScope(scope, data);
  if(typeof notepadPanel !== "undefined" && !notepadPanel.hidden) renderNotepadTabs({skipLoad:true});
  if(scope === "app") requestAppNotebookSaveDebounced({debounceMs:400});
  else requestSaveCurrentStory({debounceMs:400});
  try { updateLifeHud(); } catch(e) { logIgnoredError(e, "saveNotepadEditorToActiveTab"); }
  try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "saveNotepadEditorToActiveTab"); }
}

function loadNotepadTabContent(tabId) {
  if (codeDebug) console.log("loadNotepadTabContent: " + tabId);
  let scope = getNotebookScope();
  let data = getNotebookDataForScope(scope);
  let tab = data.tabs.find(t => t.id === tabId) || data.tabs[0];
  if(!tab) return;
  data.activeTabId = tab.id;
  // Opening a bible page acknowledges its pending update: its quick-icon
  // notice clears now; the changed lines stay highlighted for this viewing
  // (applied below, once the editor exists) until close / tab switch / edit.
  let pendingHighlightLines = null;
  if(scope === "bible" && isNotepadPanelOpen()) {
    pendingHighlightLines = Array.isArray(tab.unseenLines) ? tab.unseenLines.slice() : [];
    if(pendingHighlightLines.length) { tab.unseenLines = []; tab.unseenAt = 0; }
  }
  setNotebookDataForScope(scope, data);
  ensureNotepadEditor();
  if(window.notepadEditorEl) {
    window.notepadLoadingContent = true;

    let page = getBibleQuickPages().find(p => p.title === tab.title);
    notepadEditorEl.placeholder = uiT(page ? "bible.ph" + page.page : "bible.notesPh");
    window.notepadEditorEl.value = tab.content || "";
    storyBibleAutoUpdateCheckBox.checked = !!localStorage[getBibleAutoKey(tab.title)];
    storyBibleRegenBtn.hidden = (window.notepadEditorEl.value.trim() === "");
    storyBibleDeleteBtn.hidden = (window.notepadEditorEl.value.trim() === "");
    storyBibleGenerateBtn.hidden = (window.notepadEditorEl.value.trim() !== "");
    if(scope === "bible") {
      try {
        if(pendingHighlightLines !== null) setBibleViewHighlight(tab.title, pendingHighlightLines);
        else clearBibleViewHighlight();
      } catch(e) { console.error(e); }
    }
    window.notepadLoadingContent = false;
  }
  renderSimCards(true);
}

function renderNotepadTabs(opts) {
  if (codeDebug) console.log("renderNotepadTabs");
  if(!opts) opts = {};
  if(typeof notepadTabsSelectEl === "undefined") return;
  let scope = getNotebookScope();
  let data = setNotebookDataForScope(scope, getNotebookDataForScope(scope));

  let sortedTabs = getSortedBibleTabs(data);
  let options = (scope === "bible") ? [] : [`<option value="__add__">➕ 𝗡𝗲𝘄 𝗽𝗮𝗴𝗲</option>`];
  options = options.concat(sortedTabs.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(getBiblePageLabel(t.title))}</option>`));
  notepadTabsSelectEl.innerHTML = options.join("");
  const isValidTab = sortedTabs.some(tab => tab.id === data.activeTabId);
  notepadTabsSelectEl.value = isValidTab ? data.activeTabId : (sortedTabs[0]?.id || "");
  if(!opts.skipLoad) loadNotepadTabContent(isValidTab ? data.activeTabId : (sortedTabs[0]?.id || ""));
}

function setActiveNotepadTab(tabId) {
  return switchNotepadTab(t => t.id === tabId);
}

function setActiveNotepadTabByName(tabName) {
  return switchNotepadTab(t => t.title === tabName);
}

function switchNotepadTab(isWanted) {
  let scope = getNotebookScope();
  let data = getNotebookDataForScope(scope);
  if(window.notepadEditorEl && !window.notepadLoadingContent) {
    let active = data.tabs.find(t => t.id === data.activeTabId) || data.tabs[0];
    if(active) active.content = window.notepadEditorEl.value || "";
  }
  let nextTab = data.tabs.find(isWanted);
  if(!nextTab) return false;
  let prevTab = data.tabs.find(t => t.id === data.activeTabId);
  if(prevTab && prevTab.id !== nextTab.id) { try { clearBibleViewHighlight(); } catch(e) { logIgnoredError(e, "switchNotepadTab"); } }
  data.activeTabId = nextTab.id;
  setNotebookDataForScope(scope, data);
  if(typeof notepadTabsSelectEl !== "undefined") {
    notepadTabsSelectEl.value = nextTab.id;
  }
  loadNotepadTabContent(nextTab.id);
  if(scope === "app") requestAppNotebookSaveDebounced({debounceMs:400});
  else requestSaveCurrentStory({debounceMs:400});
  try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "switchNotepadTab"); }
  return true;
}

function onNotepadTabsSelectChange(value) {
  if(value === "__add__") {
    addNotepadTab();
    return;
  }
  setActiveNotepadTab(value);
}

function updateNotepadHeaderMode() {
  try {
    let scope = getNotebookScope();
    let isBible = (scope === "bible");
    if(typeof notepadTabsMenuBtn !== "undefined") notepadTabsMenuBtn.hidden = isBible;
    if(typeof notepadBibleCtn !== "undefined") notepadBibleCtn.hidden = !isBible;
    if(isBible && typeof storyBibleSendToAiCheckBox !== "undefined") {
      try { storyBibleSendToAiCheckBox.checked = window.bibleEnabled !== false; } catch(e) { logIgnoredError(e, "updateNotepadHeaderMode"); }
    }
  } catch(e) { console.error(e); }
}

function openNotepadPanelCore() {
  if(typeof notepadPanel === "undefined") return;
  notepadPanel.hidden = false;
  requestAnimationFrame(() => {
    document.body.classList.add("notepadOpen");
    updateNotepadOverlayMode();
    try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "openNotepadPanelCore"); }
  });
  updateNotepadHeaderMode();
  ensureNotepadEditor();
  renderNotepadTabs();
  try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "openNotepadPanelCore"); }
  setupNotepadResizer();
}

function openBiblePanel() {
  try { saveNotepadEditorToActiveTab(); } catch(e) { logIgnoredError(e, "openBiblePanel"); }
  window.notepadScope = "bible";
  openNotepadPanelCore();
}

function toggleBiblePanel() {
  if(document.body.classList.contains("notepadOpen") && getNotebookScope() === "bible") closeNotepadPanel();
  else openBiblePanel();
}

function getBiblePageTitle(name) {
  let n = (name || "").toString().trim();
  if(!n) return "";
  return (n.startsWith("<") && n.endsWith(">")) ? n : "<" + n + ">";
}

function getBiblePageLabel(title) {
  let page = getBibleQuickPages().find(p => p.title === title);
  return page ? uiT("bible.page." + page.page.toLowerCase()) : (title || "Page");
}

function getActiveBibleTitle() {
  let data = getNotebookDataForScope("bible");
  return (data.tabs || []).find(t => t.id === data.activeTabId)?.title || "";
}

// With the French interface, labels/dates/keywords left in English are rewritten
// in French (see src/bible-lang.js). Unchanged text in English.
function localizeBibleText(text) {
  let t = (text ?? "").toString();
  return getUiLanguage() === "fr" ? window.BibleLang.toFrench(t) : t;
}

function getBibleQuickPages() {
  return [
    {page:"Hero", title:"<Hero>", faIcon:"user"},
    {page:"Cast", title:"<Cast>", faIcon:"users"},
    {page:"Outfit", title:"<Outfit>", faIcon:"shirt"},
    {page:"World", title:"<World>", faIcon:"globe"},
    {page:"Plot", title:"<Plot>", faIcon:"scroll"},
    {page:"Life", title:"<Life>", faIcon:"clock"},
  ];
}

function openBibleTab(name) {
  try {
    let title = getBiblePageTitle(name);
    if(!title) return;
    if(document.body.classList.contains("notepadOpen") && getNotebookScope() === "bible") {
      let data = getNotebookDataForScope("bible");
      let active = (data.tabs || []).find(t => t.id === data.activeTabId);
      if(active && active.title === title) { closeNotepadPanel(); return; }
    }
    openBiblePanel();
    setActiveNotepadTabByName(title);
  } catch(e) { console.error(e); }
}

function updateBibleQuickBar() {
  try {
    if(typeof bibleQuickBarEl === "undefined" || !bibleQuickBarEl) return;
    let data = getNotebookDataForScope("bible");
    let tabs = data?.tabs || [];
    let panelOpen = document.body.classList.contains("notepadOpen") && getNotebookScope() === "bible";
    let activeTab = panelOpen ? tabs.find(t => t.id === data.activeTabId) : null;
    let pages = getBibleQuickPages();
    let anyUnseen = false;
    bibleQuickBarEl.querySelectorAll(".bibleQuickBtn").forEach(btn => {
      if(!btn.dataset.biblePage) return; // e.g. the Story Drive button is not a bible page
      let title = getBiblePageTitle(btn.dataset.biblePage);
      let page = pages.find(p => p.title === title);
      let tab = tabs.find(t => t.title === title);
      let hasContent = !!((tab?.content || "").toString().trim());
      btn.classList.toggle("hasContent", hasContent);
      btn.classList.toggle("isActivePage", !!activeTab && activeTab.title === title);
      // Unseen update notice (v2.1.0): pulsing count badge on the icon,
      // cleared when this page is opened (see loadNotepadTabContent).
      let unseenCount = Array.isArray(tab?.unseenLines) ? tab.unseenLines.filter(l => (l || "").toString().trim()).length : 0;
      if(unseenCount > 0) anyUnseen = true;
      btn.classList.toggle("hasUnseenUpdate", unseenCount > 0);
      if(unseenCount > 0) btn.dataset.unseenCount = String(unseenCount); else delete btn.dataset.unseenCount;
      try {
        let titleKey = btn.getAttribute("data-i18n-title");
        let baseTitle = titleKey ? uiT(titleKey) : (btn.dataset.baseTitle || btn.title || "");
        btn.dataset.baseTitle = baseTitle;
        btn.title = baseTitle + (unseenCount > 0 ? " • " + uiT("bible.updatedSuffix") : "");
      } catch(e) { logIgnoredError(e, "updateBibleQuickBar"); }
      let dot = btn.querySelector(".bibleQuickDot");
      if(dot) { dot.hidden = !hasContent && !unseenCount; dot.textContent = unseenCount > 0 ? (unseenCount > 9 ? "9+" : String(unseenCount)) : ""; }
      let generating = !!(window.generatingBibleSection && window.generatingBibleSection[title]);
      btn.classList.toggle("isGenerating", generating);
      btn.disabled = generating;
      let iconEl = btn.querySelector(".bibleQuickIcon");
      if(iconEl) {
        let state = generating ? "generating" : "idle";
        if(btn.dataset.iconState !== state) {
          btn.dataset.iconState = state;
          try { iconEl.innerHTML = generating ? icon("spinner spin-pulse", "font-size:1.05rem") : icon(page?.faIcon || "book", "font-size:1.05rem"); } catch(e) { logIgnoredError(e, "updateBibleQuickBar"); }
        }
      }
    });
    try {
      let labelBtn = bibleQuickBarEl.querySelector(".bibleQuickLabelBtn");
      if(labelBtn) labelBtn.classList.toggle("hasUnseenUpdate", anyUnseen);
    } catch(e) { logIgnoredError(e, "updateBibleQuickBar"); }
  } catch(e) { console.error(e); }
}

function closeNotepadPanel() {
  if(typeof notepadPanel === "undefined") return;
  saveNotepadEditorToActiveTab();
  try { clearBibleViewHighlight(); } catch(e) { logIgnoredError(e, "closeNotepadPanel"); }
  document.body.classList.remove("notepadOpen");
  document.body.classList.remove("notepadOverlayMode");
  try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "closeNotepadPanel"); }
  if(typeof notepadTabMenu !== "undefined") notepadTabMenu.hidden = true;
  if(typeof notepadOverlay !== "undefined") notepadOverlay.hidden = true;
  setTimeout(() => {
    if(!document.body.classList.contains("notepadOpen")) notepadPanel.hidden = true;
  }, 160);
}

function addNotepadTab(name) {
  saveNotepadEditorToActiveTab();
  let scope = getNotebookScope();
  let data = getNotebookDataForScope(scope);
  let id = `tab_${Date.now()}_${Math.random().toString(36).slice(2,6)}`;
  let title = name || `Page ${data.tabs.length + 1}`;
  data.tabs.push({id, title, content:"", lastEditedTime:Date.now(), unseenLines:[], unseenAt:0});
  data.activeTabId = id;
  setNotebookDataForScope(scope, data);
  renderNotepadTabs();
  if(scope === "app") requestAppNotebookSaveDebounced({debounceMs:400});
  else requestSaveCurrentStory({debounceMs:400});
}

function renameActiveNotepadTab() {
  if (codeDebug) console.log("renameActiveNotepadTab");
  saveNotepadEditorToActiveTab();
  let scope = getNotebookScope();
  let data = getNotebookDataForScope(scope);
  let active = data.tabs.find(t => t.id === data.activeTabId) || data.tabs[0];
  if(!active) return;
  let name = prompt(uiT("misc.renamePrompt"), active.title || "");
  if(typeof notepadTabMenu !== "undefined") notepadTabMenu.hidden = true;
  if (codeDebug) console.log("Name: " + name);
  if(name === null) return;
  if(name.startsWith("<")) {
    alert(uiT("misc.renameFailed"));
    return;
  }
  name = name.trim();
  if (codeDebug) console.log("Name.trim: " + name);
  if(!name) return;
  active.title = name;
  if (codeDebug) console.log(name);
  setNotebookDataForScope(scope, data);
  renderNotepadTabs();
  if(scope === "app") requestAppNotebookSaveDebounced({debounceMs:400});
  else requestSaveCurrentStory({debounceMs:400});
}

function deleteActiveNotepadTab() {
  saveNotepadEditorToActiveTab();
  let scope = getNotebookScope();
  let data = getNotebookDataForScope(scope);
  let active = data.tabs.find(t => t.id === data.activeTabId) || data.tabs[0];
  if(!active) return;
  if(!confirm(uiT("misc.deleteTabConfirm"))) return;
  data.tabs = data.tabs.filter(t => t.id !== active.id);
  if(typeof notepadTabMenu !== "undefined") notepadTabMenu.hidden = true;
  if(data.tabs.length <= 6) {
    let id = `tab_${Date.now()}_${Math.random().toString(36).slice(2,6)}`;
    data.tabs = [{id, title:"Page 1", content:"", lastEditedTime:Date.now()}];
    data.activeTabId = id;
  } else {
    data.activeTabId = data.tabs[0].id;
  }
  setNotebookDataForScope(scope, data);
  renderNotepadTabs();
  if(scope === "app") requestAppNotebookSaveDebounced({debounceMs:400});
  else requestSaveCurrentStory({debounceMs:400});
}

function toggleNotepadTabMenu() {
  if(typeof notepadTabMenu === "undefined") return;
  notepadTabMenu.hidden = !notepadTabMenu.hidden;
}

function updateNotepadForCurrentStory() {
  updateNotepadHeaderMode();
  if(typeof notepadPanel !== "undefined" && !notepadPanel.hidden) {
    renderNotepadTabs();
  }
  try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "updateNotepadForCurrentStory"); }
}

function updateNotepadOverlayMode() {
  let overlayMode = window.innerWidth < 650;
  window.notepadOverlayMode = overlayMode;
  document.body.classList.toggle("notepadOverlayMode", overlayMode);
  if(typeof notepadOverlay !== "undefined") {
    let isOpen = document.body.classList.contains("notepadOpen");
    notepadOverlay.hidden = !overlayMode || !isOpen;
  }
}

function setupNotepadResizer() {
  if(window.notepadResizerSetup) return;
  if(typeof notepadResizeHandle === "undefined" || typeof notepadPanel === "undefined") return;
  window.notepadResizerSetup = true;
  notepadResizeHandle.addEventListener("pointerdown", e => {
    e.preventDefault();
    let startX = e.clientX;
    let startWidth = notepadPanel.getBoundingClientRect().width;
    notepadResizeHandle.setPointerCapture(e.pointerId);
    function onMove(ev) {
      let delta = startX - ev.clientX;
      let nextWidth = Math.max(310, startWidth + delta);
      nextWidth = Math.min(nextWidth, Math.max(310, window.innerWidth - 160));
      document.documentElement.style.setProperty("--notepad-width", `${Math.round(nextWidth)}px`);
    }
    function onUp(ev) {
      notepadResizeHandle.releasePointerCapture(ev.pointerId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      let width = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--notepad-width")) || notepadPanel.getBoundingClientRect().width;
      localStorage.notepadWidth = Math.round(width);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });
}
